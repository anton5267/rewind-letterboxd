param([switch]$CheckTaggedLists)

$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$migrationDir = Join-Path $repoRoot 'supabase/migrations'
$runId = [Guid]::NewGuid().ToString('N').Substring(0, 8)
$networkName = "rewind-review-test-$runId"
$postgresName = "rewind-review-postgres-$runId"
$authMockName = "rewind-review-auth-$runId"
$functionName = "rewind-review-edge-$runId"
$authMockPath = Join-Path ([IO.Path]::GetTempPath()) "rewind-review-auth-$runId.ts"
$postgresImage = 'postgres:17-alpine'
$denoImage = 'denoland/deno:alpine'
$denoCacheBase = if ($env:LOCALAPPDATA) {
    $env:LOCALAPPDATA
} elseif ($env:XDG_CACHE_HOME) {
    $env:XDG_CACHE_HOME
} elseif ($env:HOME) {
    Join-Path $env:HOME '.cache'
} else {
    throw 'Could not locate the host cache directory for Deno.'
}
$denoCachePath = Join-Path $denoCacheBase 'deno'
$denoCacheMount = @()
if (Test-Path -LiteralPath $denoCachePath) {
    # Reuse the host's verified Deno/JSR cache so the isolated Edge container can
    # start even when Docker has no direct access to jsr.io.
    $denoCacheMount = @('--mount', "type=bind,source=$denoCachePath,target=/root/.cache/deno,readonly", '-e', 'DENO_DIR=/root/.cache/deno')
}
$pagesOrigin = 'https://anton5267.github.io'
$createdNetwork = $false
$startedPostgres = $false
$startedAuthMock = $false
$startedFunction = $false

function Assert-DockerSuccess([string]$step) {
    if ($LASTEXITCODE -ne 0) { throw "Docker failed during $step (exit code $LASTEXITCODE)." }
}

function Invoke-Postgres([string]$sql, [string]$step) {
    $output = docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -At -c $sql
    Assert-DockerSuccess $step
    return ($output -join "`n").Trim()
}

function Invoke-Edge([string]$method, [string]$path, [string]$token, [object]$body = $null) {
    $headers = @{ Origin = $pagesOrigin }
    if ($token) { $headers.Authorization = "Bearer $token" }
    $parameters = @{
        Uri = "$script:edgeUrl$path"
        Method = $method
        Headers = $headers
        SkipHttpErrorCheck = $true
        TimeoutSec = 15
    }
    if ($null -ne $body) {
        $parameters.ContentType = 'application/json'
        $parameters.Body = if ($body -is [string]) { $body } else { $body | ConvertTo-Json -Depth 10 -Compress }
    }
    return Invoke-WebRequest @parameters
}

try {
    docker network create $networkName | Out-Null
    Assert-DockerSuccess 'network creation'
    $createdNetwork = $true

    docker run -d --rm --name $postgresName --network $networkName `
        --tmpfs /var/lib/postgresql/data:rw,size=1g `
        -e POSTGRES_DB=rewind_test -e POSTGRES_PASSWORD=local_review_test_only `
        -e POSTGRES_HOST_AUTH_METHOD=trust $postgresImage | Out-Null
    Assert-DockerSuccess 'temporary PostgreSQL start'
    $startedPostgres = $true

    $ready = $false
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        try { docker exec $postgresName psql -U postgres -d rewind_test -At -c 'SELECT 1' *>&1 | Out-Null } catch { }
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw 'Temporary PostgreSQL did not become ready.' }

    $migrationNames = @(
        '20261104021259_revoke_public_execution_from_rls_event_trigger.sql',
        '20261104182022_rewind_public_movie_catalog.sql',
        '20261104182045_rewind_public_movie_catalog_seed.sql',
        '20261104190525_public_movie_metadata.sql',
        '20261104190729_public_movie_metadata_seed.sql',
        '20261104192953_rls_public_catalog_edge_reader.sql',
        '20261104203146_index_movie_directors_director_id.sql'
    )
    foreach ($name in $migrationNames) {
        $source = Join-Path $migrationDir $name
        $target = "/tmp/$name"
        docker cp $source "${postgresName}:$target" | Out-Null
        Assert-DockerSuccess "$name copy"
        docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f $target | Out-Null
        Assert-DockerSuccess "$name apply"
    }

    Invoke-Postgres @'
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222'),
 ('33333333-3333-4333-8333-333333333333');
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  public BOOLEAN NOT NULL DEFAULT FALSE,
  file_size_limit BIGINT,
  allowed_mime_types TEXT[]
);
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
'@ 'Supabase local role fixture' | Out-Null

    $externalServiceMigrations = @(
        '20261111211408_schedule_tmdb_catalog_refresh.sql',
        '20261113052117_pg_net_extension_registration_schema.sql'
    )
    $alreadyAppliedMigrations = @(
        '20261104021259_revoke_public_execution_from_rls_event_trigger.sql',
        '20261104182022_rewind_public_movie_catalog.sql',
        '20261104182045_rewind_public_movie_catalog_seed.sql',
        '20261104190525_public_movie_metadata.sql',
        '20261104190729_public_movie_metadata_seed.sql',
        '20261104192953_rls_public_catalog_edge_reader.sql',
        '20261104203146_index_movie_directors_director_id.sql',
        '20261104221452_auth_user_private_data.sql',
        '20261104221625_auth_user_private_indexes.sql'
    )
    $remainingMigrations = Get-ChildItem -Path $migrationDir -Filter '*.sql' |
        Where-Object { $_.Name -notin ($alreadyAppliedMigrations + $externalServiceMigrations) } |
        Sort-Object Name
    $migrationFiles = @(
        (Get-Item (Join-Path $migrationDir '20261104221452_auth_user_private_data.sql')),
        (Get-Item (Join-Path $migrationDir '20261104221625_auth_user_private_indexes.sql'))
    ) + @($remainingMigrations)
    foreach ($migration in $migrationFiles) {
        $name = $migration.Name
        $source = $migration.FullName
        $target = "/tmp/$name"
        docker cp $source "${postgresName}:$target" | Out-Null
        Assert-DockerSuccess "$name copy"
        docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f $target | Out-Null
        Assert-DockerSuccess "$name apply"
    }

    foreach ($verifierName in @('verify-rls-initplan.sql', 'verify-rls-policy-consolidation.sql')) {
        $source = Join-Path $repoRoot "scripts/$verifierName"
        $target = "/tmp/$verifierName"
        docker cp $source "${postgresName}:$target" | Out-Null
        Assert-DockerSuccess "$verifierName copy"
        docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f $target | Out-Null
        Assert-DockerSuccess "$verifierName run"
    }

    Invoke-Postgres 'CREATE ROLE rewind_edge_test LOGIN; GRANT rewind_edge_reader, rewind_edge_app TO rewind_edge_test;' 'test role setup' | Out-Null

    $seedOwners = @'
BEGIN;
SET LOCAL ROLE rewind_edge_app;
SELECT set_config('rewind.supabase_user_id','11111111-1111-4111-8111-111111111111',true);
INSERT INTO rewind.users(username,email,password_hash,supabase_user_id)
VALUES ('review-owner','owner@example.invalid','!supabase-managed!','11111111-1111-4111-8111-111111111111');
SELECT set_config('rewind.user_id','1',true);
INSERT INTO rewind.reviews(user_id,movie_id,content,rating) VALUES
 (1,1,'owner review',5),(1,2,'second review',4),(1,3,'third review',3);
INSERT INTO rewind.ratings(user_id,movie_id,rating) VALUES (1,1,5),(1,2,4),(1,3,3)
ON CONFLICT (user_id,movie_id) DO UPDATE SET rating=EXCLUDED.rating;
INSERT INTO rewind.comments(review_id,user_id,content) VALUES (1,1,'owner comment');
INSERT INTO rewind.user_activities(user_id,activity_type,movie_id,review_id) VALUES (1,'REVIEW',1,1);
SELECT set_config('rewind.supabase_user_id','22222222-2222-4222-8222-222222222222',true);
SELECT set_config('rewind.user_id','',true);
INSERT INTO rewind.users(username,email,password_hash,supabase_user_id)
VALUES ('review-actor','actor@example.invalid','!supabase-managed!','22222222-2222-4222-8222-222222222222');
SELECT set_config('rewind.user_id','2',true);
INSERT INTO rewind.review_likes(review_id,user_id) VALUES (1,2)
ON CONFLICT (review_id,user_id) DO NOTHING;
INSERT INTO rewind.notifications(recipient_id,actor_id,notification_type,review_id)
VALUES (1,2,'REVIEW_LIKED',1);
COMMIT;
'@
    Invoke-Postgres $seedOwners 'owner, comment, rating, activity, like, and notification inserts' | Out-Null
    Invoke-Postgres "INSERT INTO rewind.users(username,email,password_hash,supabase_user_id) VALUES ('review-admin','admin@example.invalid','!supabase-managed!','33333333-3333-4333-8333-333333333333'); UPDATE rewind.users SET role='ADMIN' WHERE id=3;" 'dedicated admin fixture' | Out-Null

    Invoke-Postgres @'
INSERT INTO rewind.journal_articles(slug,language,category,title,excerpt,content,is_published,published_at) VALUES
 ('uk-only','uk','Essays','Українська стаття','Коротко','Текст українською',TRUE,'2025-03-12T10:00:00Z'),
 ('translated','uk','Essays','Переклад','Українською','Український текст',TRUE,'2025-03-15T10:00:00Z'),
 ('translated','en','Essays','Translated','In English','English text',TRUE,'2025-03-16T10:00:00Z'),
 ('draft','uk','Essays','Чернетка',NULL,'Не має бути публічною',FALSE,'2025-03-17T10:00:00Z'),
 ('other-month','uk','News','Березнева новина',NULL,'Новина',TRUE,'2024-11-02T10:00:00Z');
'@ 'published journal fixture rows' | Out-Null

    Invoke-Postgres @'
INSERT INTO rewind.lists(user_id,name,list_type,is_public) VALUES
 (1,'Owner Watchlist','WATCHLIST',FALSE),(1,'Owner Watched','WATCHED',FALSE),
 (1,'Owner Favorites','FAVORITES',FALSE),(1,'Public picks','CUSTOM',TRUE);
INSERT INTO rewind.list_items(list_id,movie_id,position) VALUES (1,1,1),(2,2,1),(3,3,1),(4,1,1);
INSERT INTO rewind.user_activities(user_id,activity_type,movie_id) VALUES (1,'WATCHED',2);
INSERT INTO rewind.user_activities(user_id,activity_type,list_id) VALUES (1,'LIST',4);
'@ 'social profile and feed fixtures' | Out-Null

    Invoke-Postgres @'
INSERT INTO rewind.lists(user_id,name,list_type,is_public) VALUES (2,'Admin delete fixture','CUSTOM',FALSE);
INSERT INTO rewind.list_items(list_id,movie_id,position) VALUES (5,4,1);
'@ 'admin custom list delete fixture' | Out-Null

    Invoke-Postgres @'
INSERT INTO rewind.notification_preferences(user_id,review_likes_enabled) VALUES (1,FALSE);
UPDATE rewind.reviews SET is_hidden=TRUE WHERE id=2;
INSERT INTO rewind.comments(review_id,user_id,content,is_hidden) VALUES (2,1,'hidden comment',TRUE);
INSERT INTO rewind.reviews(user_id,movie_id,content,rating,publication_pending)
VALUES (1,4,'pending review',4,TRUE);
INSERT INTO rewind.comments(review_id,user_id,content,publication_pending)
VALUES (1,1,'pending comment',TRUE);
INSERT INTO rewind.lists(id,user_id,name,list_type,is_public,publication_pending)
VALUES (99,1,'Pending public list','CUSTOM',TRUE,TRUE);
INSERT INTO rewind.list_items(list_id,movie_id,position) VALUES (99,4,1);
'@ 'moderation fixtures' | Out-Null

    $actorCheck = Invoke-Postgres @'
BEGIN;
SET LOCAL ROLE rewind_edge_app;
SELECT set_config('rewind.supabase_user_id','22222222-2222-4222-8222-222222222222',true);
SELECT set_config('rewind.user_id','2',true);
WITH hidden_review AS (SELECT COUNT(*) AS n FROM rewind.reviews WHERE id=2),
     hidden_comment AS (SELECT COUNT(*) AS n FROM rewind.comments WHERE id=2),
     pending_review AS (SELECT COUNT(*) AS n FROM rewind.reviews WHERE id=4),
     pending_comment AS (SELECT COUNT(*) AS n FROM rewind.comments WHERE id=3),
     pending_list AS (SELECT COUNT(*) AS n FROM rewind.lists WHERE id=99),
     pending_list_item AS (SELECT COUNT(*) AS n FROM rewind.list_items WHERE list_id=99),
     foreign_update AS (UPDATE rewind.comments SET content='tampered' WHERE id=1 RETURNING id),
     foreign_delete AS (DELETE FROM rewind.comments WHERE id=1 RETURNING id)
SELECT (SELECT n FROM hidden_review)||'|'||(SELECT n FROM hidden_comment)||'|'
    ||(SELECT n FROM pending_review)||'|'||(SELECT n FROM pending_comment)||'|'
    ||(SELECT n FROM pending_list)||'|'||(SELECT n FROM pending_list_item)||'|'
    ||(SELECT COUNT(*) FROM foreign_update)||'|'||(SELECT COUNT(*) FROM foreign_delete);
COMMIT;
'@ 'owner isolation RLS check'
    if ($actorCheck -notmatch '(^|\r?\n)0\|0\|0\|0\|0\|0\|0\|0($|\r?\n)') {
        throw "Hidden/pending rows or another user's comment escaped RLS: $actorCheck"
    }

    $pendingOwnerCheck = Invoke-Postgres @'
BEGIN;
SET LOCAL ROLE rewind_edge_app;
SELECT set_config('rewind.supabase_user_id','11111111-1111-4111-8111-111111111111',true);
SELECT set_config('rewind.user_id','1',true);
SELECT (SELECT COUNT(*) FROM rewind.reviews WHERE id=4)||'|'
    ||(SELECT COUNT(*) FROM rewind.comments WHERE id=3)||'|'
    ||(SELECT COUNT(*) FROM rewind.lists WHERE id=99)||'|'
    ||(SELECT COUNT(*) FROM rewind.list_items WHERE list_id=99);
ROLLBACK;
'@ 'pending owner visibility check'
    if ($pendingOwnerCheck -notmatch '(^|\r?\n)1\|1\|1\|1($|\r?\n)') {
        throw "Authors could not read their own pending content: $pendingOwnerCheck"
    }

    $preferenceCheck = Invoke-Postgres @'
BEGIN;
SET LOCAL ROLE rewind_edge_app;
SELECT set_config('rewind.supabase_user_id','22222222-2222-4222-8222-222222222222',true);
SELECT set_config('rewind.user_id','2',true);
INSERT INTO rewind.review_likes(review_id,user_id) VALUES (3,2)
ON CONFLICT (review_id,user_id) DO NOTHING;
SELECT COALESCE((SELECT review_likes_enabled FROM rewind.notification_preferences WHERE user_id=1),TRUE);
COMMIT;
'@ 'notification preference owner scope'
    if ($preferenceCheck -notmatch '(^|\r?\n)(false|f)($|\r?\n)') {
        throw "The Edge role could not read the liked review owner's preference: $preferenceCheck"
    }

    $notificationCount = Invoke-Postgres 'SELECT COUNT(*) FROM rewind.notifications;' 'notification preference check'
    if ($notificationCount -ne '1') { throw "A disabled review-like preference was ignored: $notificationCount notification(s)." }

    $adminCheck = Invoke-Postgres @'
BEGIN;
SET LOCAL ROLE rewind_edge_app;
SELECT set_config('rewind.supabase_user_id','33333333-3333-4333-8333-333333333333',true);
SELECT set_config('rewind.user_id','3',true);
WITH seen AS (SELECT COUNT(*) AS n FROM rewind.comments WHERE id=2),
     seen_review AS (SELECT COUNT(*) AS n FROM rewind.reviews WHERE id=2)
SELECT (SELECT n FROM seen_review)||'|'||(SELECT n FROM seen);
COMMIT;
'@ 'admin hidden-comment moderation check'
    if ($adminCheck -notmatch '(^|\r?\n)1\|1($|\r?\n)') {
        throw "Admin moderation access did not match the policy: $adminCheck"
    }

    Set-Content -LiteralPath $authMockPath -Encoding utf8 -Value @'
Deno.serve({ port: 8001 }, (request) => {
  const users: Record<string, { id: string; email: string; username: string; password?: string }> = {
    "Bearer owner-token": { id: "11111111-1111-4111-8111-111111111111", email: "owner@example.invalid", username: "review-owner" },
    "Bearer actor-token": { id: "22222222-2222-4222-8222-222222222222", email: "actor@example.invalid", username: "review-actor" },
    "Bearer admin-token": { id: "33333333-3333-4333-8333-333333333333", email: "admin@example.invalid", username: "review-admin" },
    "Bearer delete-token": { id: "44444444-4444-4444-8444-444444444444", email: "delete@example.invalid", username: "review-delete", password: "delete-current-password" },
  };
  const url = new URL(request.url);
  if (request.method === "POST" && url.pathname === "/auth/v1/token") {
    return request.json().then((body) => {
      const identity = Object.values(users).find((candidate) => candidate.email === body.email && candidate.password === body.password);
      if (!identity) return Response.json({ message: "invalid credentials" }, { status: 400 });
      return Response.json({ access_token: "fresh-delete-token", user: { id: identity.id } });
    });
  }
  const deleteIdentityMatch = url.pathname.match(/^\/auth\/v1\/admin\/users\/([0-9a-f-]+)$/i);
  if (request.method === "DELETE" && deleteIdentityMatch) {
    if (request.headers.get("apikey") !== "local-delete-secret"
      || request.headers.get("Authorization") !== "Bearer local-delete-secret") {
      return Response.json({ message: "forbidden" }, { status: 403 });
    }
    return new Response(null, { status: 204 });
  }
  const movieMatch = url.pathname.match(/^\/3\/movie\/(\d+)$/);
  if (request.method === "GET" && movieMatch) {
    const id = Number(movieMatch[1]);
    if (id === 990001) return Response.json({ status_message: "Missing fixture movie" }, { status: 404 });
    return Response.json({
      id, title: `TMDB Fixture ${id}`, release_date: "2024-03-04", runtime: 111,
      overview: "Fixture overview", poster_path: "/fixture-poster.jpg", backdrop_path: "/fixture-backdrop.jpg",
      vote_average: 7.6, vote_count: 123, external_ids: { imdb_id: `tt99${id}` },
      genres: [{ id: 880001, name: "TMDB Fixture Genre" }],
      credits: {
        cast: [{ id: 880011, name: "Fixture Actor", profile_path: "/actor.jpg", character: "Lead", order: 0 }],
        crew: [{ id: 880012, name: "Fixture Director", job: "Director", profile_path: "/director.jpg" },
          { id: 880013, name: "Fixture Producer", job: "Producer", profile_path: "/producer.jpg" }],
      },
      videos: { results: [{ site: "YouTube", type: "Trailer", key: "fixtureTrailer", official: true }] },
      similar: { results: [{ id: 900001 }, { id }] },
    });
  }
  if (request.method === "GET" && url.pathname === "/3/discover/movie") {
    return Response.json({ page: 1, total_pages: 1, total_results: 1, results: [{ id: 900003 }] });
  }
  const token = request.headers.get("Authorization");
  const user = token ? users[token] : undefined;
  if (!user) return Response.json({ message: "unauthorized" }, { status: 401 });
  return Response.json({ ...user, email_confirmed_at: "2026-11-09T00:00:00Z", user_metadata: { username: user.username } });
});
'@
    docker run -d --rm --name $authMockName --network $networkName `
        --mount "type=bind,source=$authMockPath,target=/app/auth_mock.ts,readonly" `
        $denoImage deno run --allow-net=0.0.0.0:8001 /app/auth_mock.ts | Out-Null
    Assert-DockerSuccess 'local Auth mock start'
    $startedAuthMock = $true

    $supabaseUrlForTest = "SUPABASE_URL=http://${authMockName}:8001"
    docker run -d --name $functionName --network $networkName `
        --publish '127.0.0.1::8000/tcp' `
        --mount "type=bind,source=$(Join-Path $repoRoot 'supabase/functions/rewind-api'),target=/app" -w /app `
        -e "SUPABASE_DB_URL=postgres://rewind_edge_test@${postgresName}:5432/rewind_test" `
        -e $supabaseUrlForTest `
        -e 'SUPABASE_ANON_KEY=local-review-test-key' `
        -e 'SUPABASE_SERVICE_ROLE_KEY=local-delete-secret' `
        -e 'PUBLIC_BASE_URL=http://localhost:5173/' `
        -e 'TMDB_API_KEY=local-review-tmdb-fixture' `
        -e "TMDB_API_BASE_URL=http://${authMockName}:8001/3" `
        -e "REWIND_ALLOWED_ORIGINS=$pagesOrigin,http://127.0.0.1:5176" `
        @denoCacheMount `
        $denoImage deno run --frozen-lockfile --allow-net --allow-env=SUPABASE_DB_URL,SUPABASE_URL,SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,PUBLIC_BASE_URL,REWIND_ALLOWED_ORIGINS,TMDB_API_KEY,TMDB_API_BASE_URL index.ts | Out-Null
    Assert-DockerSuccess 'local Edge Function start'
    $startedFunction = $true
    $portMapping = docker port $functionName 8000/tcp
    Assert-DockerSuccess 'Edge Function port lookup'
    if ($portMapping -notmatch '127\.0\.0\.1:(\d+)') { throw 'Could not determine the temporary Edge Function port.' }
    $script:edgeUrl = "http://127.0.0.1:$($Matches[1])/functions/v1/rewind-api"

    $edgeReady = $false
    $edgeProbeFailure = 'No response received.'
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        try {
            $probe = Invoke-Edge 'GET' '/api/movies/1/reviews' ''
            if ($probe.StatusCode -eq 200) { $edgeReady = $true; break }
            $edgeProbeFailure = "HTTP $($probe.StatusCode): $($probe.Content)"
        } catch { $edgeProbeFailure = $_.Exception.Message }
        Start-Sleep -Seconds 1
    }
    if (-not $edgeReady) {
        $edgeStartupLog = @()
        try { $edgeStartupLog = @(docker logs $functionName 2>&1 | ForEach-Object { "$($_)" }) } catch { $edgeStartupLog += $_.Exception.Message }
        throw "Temporary Edge API did not become ready. Last probe: $edgeProbeFailure`n$($edgeStartupLog -join "`n")"
    }

    Invoke-Postgres "INSERT INTO rewind.movies (title, tmdb_id, is_published) VALUES ('TMDB fallback fixture', 990001, TRUE);" 'create published TMDB fallback fixture' | Out-Null
    $fallbackMovieId = [long](Invoke-Postgres 'SELECT id FROM rewind.movies WHERE tmdb_id=990001;' 'read TMDB fallback film ID')
    $publishedPreview = Invoke-Edge 'GET' '/api/tmdb/movies/990001?language=uk' ''
    if ($publishedPreview.StatusCode -ne 404 -or ($publishedPreview.Content | ConvertFrom-Json).rewindMovieId -ne $fallbackMovieId) {
        throw "Missing TMDB detail did not include its published REWIND film: $($publishedPreview.Content)"
    }
    Invoke-Postgres 'UPDATE rewind.movies SET is_published=FALSE WHERE tmdb_id=990001;' 'unpublish TMDB fallback fixture' | Out-Null
    $hiddenPreview = Invoke-Edge 'GET' '/api/tmdb/movies/990001?language=uk' ''
    if ($hiddenPreview.StatusCode -ne 404 -or ($hiddenPreview.Content | ConvertFrom-Json).rewindMovieId) {
        throw "Missing TMDB detail exposed an unpublished REWIND film: $($hiddenPreview.Content)"
    }
    Invoke-Postgres 'DELETE FROM rewind.movies WHERE tmdb_id=990001;' 'clean TMDB fallback fixture' | Out-Null
    Write-Output 'TMDB detail fallback: published movie linked, unpublished movie hidden.'

    $newTmdbImport = Invoke-Edge 'POST' '/api/tmdb/movies/import' 'owner-token' @{ tmdbId = 900005; addToWatchlist = $true }
    $newTmdbMovie = $newTmdbImport.Content | ConvertFrom-Json
    if ($newTmdbImport.StatusCode -ne 200 -or $newTmdbMovie.title -ne 'TMDB Fixture 900005') {
        throw "New TMDB-to-Watchlist import failed: HTTP $($newTmdbImport.StatusCode) $($newTmdbImport.Content)"
    }
    $newTmdbState = Invoke-Postgres @'
SELECT (SELECT COUNT(*) FROM rewind.movies WHERE tmdb_id=900005)::text
  || '|' || (SELECT COUNT(*) FROM rewind.tmdb_user_imports WHERE user_id=1 AND tmdb_id=900005)::text
  || '|' || (SELECT COUNT(*) FROM rewind.list_items i JOIN rewind.lists l ON l.id=i.list_id WHERE l.user_id=1 AND l.list_type='WATCHLIST' AND i.movie_id=(SELECT id FROM rewind.movies WHERE tmdb_id=900005))::text
  || '|' || (SELECT COUNT(*) FROM rewind.movie_genres mg JOIN rewind.movies m ON m.id=mg.movie_id WHERE m.tmdb_id=900005)::text
  || '|' || (SELECT COUNT(*) FROM rewind.movie_actors ma JOIN rewind.movies m ON m.id=ma.movie_id WHERE m.tmdb_id=900005)::text;
'@ 'new TMDB movie, quota, Watchlist, genre, and cast state'
    if ($newTmdbState -ne '1|1|1|1|1') { throw "TMDB import did not persist the complete catalog/Watchlist transaction: $newTmdbState" }

    $repeatTmdbImport = Invoke-Edge 'POST' '/api/tmdb/movies/import' 'owner-token' @{ tmdbId = 900005; addToWatchlist = $true }
    $repeatTmdbMovie = $repeatTmdbImport.Content | ConvertFrom-Json
    $repeatTmdbState = Invoke-Postgres @'
SELECT (SELECT COUNT(*) FROM rewind.movies WHERE tmdb_id=900005)::text
  || '|' || (SELECT COUNT(*) FROM rewind.tmdb_user_imports WHERE user_id=1 AND tmdb_id=900005)::text
  || '|' || (SELECT COUNT(*) FROM rewind.list_items i JOIN rewind.lists l ON l.id=i.list_id WHERE l.user_id=1 AND l.list_type='WATCHLIST' AND i.movie_id=(SELECT id FROM rewind.movies WHERE tmdb_id=900005))::text;
'@ 'TMDB import and Watchlist idempotency'
    if ($repeatTmdbImport.StatusCode -ne 200 -or $repeatTmdbMovie.movieId -ne $newTmdbMovie.movieId -or $repeatTmdbState -ne '1|1|1') {
        throw "Repeated TMDB add was not idempotent: HTTP $($repeatTmdbImport.StatusCode), state=$repeatTmdbState"
    }

    $existingTmdbPair = Invoke-Postgres 'SELECT id::text||''|''||tmdb_id::text FROM rewind.movies WHERE tmdb_id IS NOT NULL ORDER BY id LIMIT 1;' 'select existing TMDB-linked movie fixture'
    $existingTmdbParts = $existingTmdbPair -split '\|', 2
    $existingTmdbMovieId = [int]$existingTmdbParts[0]
    $existingTmdbId = [int]$existingTmdbParts[1]
    $existingTmdbWasInWatchlist = Invoke-Postgres "SELECT COUNT(*) FROM rewind.list_items WHERE list_id=1 AND movie_id=$existingTmdbMovieId;" 'existing movie Watchlist baseline'
    $existingTmdbImport = Invoke-Edge 'POST' '/api/tmdb/movies/import' 'owner-token' @{ tmdbId = $existingTmdbId; addToWatchlist = $true }
    $existingTmdbState = Invoke-Postgres "SELECT COUNT(*) FROM rewind.tmdb_user_imports WHERE user_id=1 AND tmdb_id=900005; SELECT COUNT(*) FROM rewind.list_items WHERE list_id=1 AND movie_id=$existingTmdbMovieId;" 'existing movie Watchlist inclusion and quota behavior'
    if ($existingTmdbImport.StatusCode -ne 200 -or $existingTmdbState -notmatch '(?s)1\s+1') {
        throw "Existing catalog movie was not added without another import quota row: HTTP $($existingTmdbImport.StatusCode), state=$existingTmdbState"
    }
    if ($existingTmdbWasInWatchlist -eq '0') {
        Invoke-Postgres "DELETE FROM rewind.list_items WHERE list_id=1 AND movie_id=$existingTmdbMovieId;" 'restore existing movie Watchlist fixture' | Out-Null
    }

    $missingWatchlistImport = Invoke-Edge 'POST' '/api/tmdb/movies/import' 'admin-token' @{ tmdbId = 900006; addToWatchlist = $true }
    $missingWatchlistState = Invoke-Postgres "SELECT (SELECT COUNT(*) FROM rewind.movies WHERE tmdb_id=900006)::text||'|'||(SELECT COUNT(*) FROM rewind.tmdb_user_imports WHERE user_id=3 AND tmdb_id=900006)::text" 'missing Watchlist rollback state'
    if ($missingWatchlistImport.StatusCode -lt 400 -or $missingWatchlistState -ne '0|0') {
        throw "TMDB import was not rolled back when the account has no Watchlist: HTTP $($missingWatchlistImport.StatusCode), state=$missingWatchlistState"
    }
    Invoke-Postgres "DELETE FROM rewind.movies WHERE tmdb_id=900005;" 'clean new TMDB import fixture' | Out-Null
    Write-Output 'TMDB user import transaction passed: new catalog row + Watchlist, idempotent retry, existing-catalog inclusion without quota, and rollback when Watchlist is missing.'

    $globalSearchResponse = Invoke-Edge 'GET' '/api/search/global?q=owner&language=en&size=6' ''
    $globalSearch = $globalSearchResponse.Content | ConvertFrom-Json
    if ($globalSearchResponse.StatusCode -ne 200 -or $globalSearch.users.totalElements -lt 1 -or
        -not ($globalSearch.users.content | Where-Object { $_.username -eq 'review-owner' }) -or
        $globalSearch.lists.totalElements -lt 1 -or
        -not ($globalSearch.lists.content | Where-Object { $_.name -eq 'Public picks' }) -or
        $globalSearch.reviews.totalElements -lt 1 -or
        -not ($globalSearch.reviews.content | Where-Object { $_.content -eq 'owner review' }) -or
        $null -eq $globalSearch.films -or $null -eq $globalSearch.lists -or $null -eq $globalSearch.tags -or
        $null -eq $globalSearch.people -or $null -eq $globalSearch.journal) {
        throw "Global search failed to return its public result groups or seeded visible matches: $($globalSearchResponse.Content)"
    }

    $wideSearch = Invoke-Edge 'GET' '/api/search/global?q=&language=en&size=6' ''
    $narrowSearch = Invoke-Edge 'GET' '/api/search/global?q=&language=en&size=1' ''
    $emptySearch = Invoke-Edge 'GET' '/api/search/global?q=rewind_no_match_fixture_7241&language=en&size=1' ''
    if ($wideSearch.StatusCode -ne 200 -or $narrowSearch.StatusCode -ne 200 -or $emptySearch.StatusCode -ne 200) {
        throw 'Global search page-size or empty-result request failed.'
    }
    $wide = $wideSearch.Content | ConvertFrom-Json
    $narrow = $narrowSearch.Content | ConvertFrom-Json
    $empty = $emptySearch.Content | ConvertFrom-Json
    if ($wide.films.totalElements -le 1 -or $wide.users.totalElements -le 1) {
        throw 'Global search fixtures must include more than one visible film and user.'
    }
    foreach ($group in 'films', 'users', 'lists', 'reviews', 'journal') {
        if ($wide.$group.totalElements -ne $narrow.$group.totalElements -or $narrow.$group.content.Count -gt 1 -or
            ($wide.$group.content.Count -gt 0 -and $wide.$group.content[0].id -ne $narrow.$group.content[0].id) -or
            $empty.$group.totalElements -ne 0 -or $empty.$group.content.Count -ne 0) {
            throw "Global search pagination changed total, first result, or empty state for $group."
        }
    }

    $genresResponse = Invoke-Edge 'GET' '/api/genres' ''
    $genres = $genresResponse.Content | ConvertFrom-Json
    $watchedFilmsResponse = Invoke-Edge 'GET' '/api/stats/watched-films' ''
    $watchedFilms = $watchedFilmsResponse.Content | ConvertFrom-Json
    if ($genresResponse.StatusCode -ne 200 -or $genres.Count -lt 1 -or
        $watchedFilmsResponse.StatusCode -ne 200 -or $watchedFilms.count -ne 1) {
        throw "Catalog-reader role leaked into public watched-film aggregate: genres=$($genresResponse.StatusCode)/$($genres.Count); stats=$($watchedFilmsResponse.StatusCode)/$($watchedFilmsResponse.Content)"
    }
    Write-Output 'Public watched-film aggregate succeeds immediately after catalog read on the shared single-connection pool.'

    $reviewPageResponse = Invoke-Edge 'GET' '/api/movies/1/reviews?page=0&size=5' ''
    $reviewPage = $reviewPageResponse.Content | ConvertFrom-Json
    if ($reviewPageResponse.StatusCode -ne 200 -or $reviewPage.totalElements -lt 1 -or $reviewPage.content[0].id -ne 1) {
        throw "Movie review HTTP query returned an unexpected page: $($reviewPageResponse.Content)"
    }

    $publicProfileResponse = Invoke-Edge 'GET' '/api/users/1/profile' ''
    $publicProfile = $publicProfileResponse.Content | ConvertFrom-Json
    if ($publicProfileResponse.StatusCode -ne 200 -or $publicProfile.id -ne 1 -or $publicProfile.stats.reviews -ne 2 -or
        $publicProfile.stats.watched -ne 1 -or $publicProfile.recentReviews.Count -ne 2) {
        throw "Public profile HTTP query returned an unexpected response: $($publicProfileResponse.Content)"
    }
    $collectionResponse = Invoke-Edge 'GET' '/api/users/1/collections/watched?page=0&size=10' ''
    $collection = $collectionResponse.Content | ConvertFrom-Json
    if ($collectionResponse.StatusCode -ne 200 -or $collection.totalElements -ne 1 -or $collection.content[0].id -ne 2) {
        throw "Public watched collection returned an unexpected page: $($collectionResponse.Content)"
    }
    $profileListsResponse = Invoke-Edge 'GET' '/api/users/1/lists?page=0&size=10' ''
    $profileLists = $profileListsResponse.Content | ConvertFrom-Json
    if ($profileListsResponse.StatusCode -ne 200 -or $profileLists.totalElements -ne 1 -or $profileLists.content[0].previewMovies[0].id -ne 1) {
        throw "Public profile lists returned an unexpected page: $($profileListsResponse.Content)"
    }
    $publicListId = Invoke-Postgres "SELECT id FROM rewind.lists WHERE user_id=1 AND name='Public picks' AND list_type='CUSTOM';" 'select publication timestamp fixture'
    $publicListResponse = Invoke-Edge 'GET' "/api/lists/public/$publicListId" ''
    $publicList = $publicListResponse.Content | ConvertFrom-Json -DateKind String
    $initialPublicationTime = Invoke-Postgres @"
SELECT to_char(published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
FROM rewind.lists WHERE id=$publicListId;
"@ 'read initial publication timestamp'
    if ($publicListResponse.StatusCode -ne 200 -or $publicList.publishedAt -notmatch '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$' -or
        $publicList.publishedAt -ne $initialPublicationTime) {
        throw "Public list details did not return the stored publication timestamp: HTTP $($publicListResponse.StatusCode); body=$($publicListResponse.Content); db=$initialPublicationTime"
    }
    $unpublishList = Invoke-Edge 'PATCH' "/api/lists/$publicListId" 'owner-token' @{ isPublic = $false }
    $unpublishedTimestamp = Invoke-Postgres "SELECT COALESCE(published_at::text,'NULL') FROM rewind.lists WHERE id=$publicListId;" 'clear publication timestamp'
    $hiddenPublicList = Invoke-Edge 'GET' "/api/lists/public/$publicListId" ''
    $republishList = Invoke-Edge 'PATCH' "/api/lists/$publicListId" 'owner-token' @{ isPublic = $true }
    $republishedList = Invoke-Edge 'GET' "/api/lists/public/$publicListId" ''
    if ($unpublishList.StatusCode -ne 200 -or $unpublishedTimestamp -ne 'NULL' -or $hiddenPublicList.StatusCode -ne 404 -or
        $republishList.StatusCode -ne 200 -or $republishedList.StatusCode -ne 200 -or
        -not ($republishedList.Content | ConvertFrom-Json).publishedAt) {
        throw "Public list publish/unpublish lifecycle failed: unpublish=$($unpublishList.StatusCode); timestamp=$unpublishedTimestamp; hidden=$($hiddenPublicList.StatusCode); republish=$($republishList.StatusCode); public=$($republishedList.Content)"
    }
    Write-Output 'Public list publication timestamp API and publish/unpublish lifecycle passed.'
    $expectedAdminListCount = 6
    if ($CheckTaggedLists) {
        # Only disposable Edge identities are used here.
        $tag = "tag$runId".PadRight(50, 'x')
        $fixtureIds = @()
        foreach ($list in @(
            @{ name = 'Tagged film picks'; isPublic = $true; tags = @($tag) }
            @{ name = 'Unrelated film picks'; isPublic = $true; tags = @() }
            @{ name = 'Private film picks'; isPublic = $false; tags = @($tag) }
        )) {
            $list.movieIds = @(5)
            if (-not $list.isPublic) {
                $list.movieIds = @(5, 1, 2)
                $list.isRanked = $true
            }
            $created = Invoke-Edge 'POST' '/api/lists' 'owner-token' $list
            if ($created.StatusCode -ne 200) { throw "Tagged list setup failed: $($created.StatusCode) $($created.Content)" }
            $saved = $created.Content | ConvertFrom-Json
            if (-not $saved.id -or $saved.isPublic -ne $list.isPublic -or
                ($list.tags.Count -gt 0 -and $saved.tags -notcontains $tag)) {
                throw "Unexpected tagged list fixture: $($created.Content)"
            }
            $fixtureIds += $saved.id
            $guest = Invoke-Edge 'GET' "/api/lists/public/$($saved.id)" ''
            $expectedStatus = if ($list.isPublic) { 200 } else { 404 }
            if ($guest.StatusCode -ne $expectedStatus) { throw "Guest list visibility failed for $($saved.id): $($guest.StatusCode)" }
        }
        Push-Location (Join-Path $repoRoot 'frontend')
        try {
            $env:E2E_EDGE_LIST_TAG = $tag
            $env:E2E_BASE_URL = 'http://127.0.0.1:5176'
            $env:E2E_EDGE_PRIVATE_LIST_ID = [string]$fixtureIds[2]
            $env:VITE_SUPABASE_AUTH_ENABLED = 'true'
            $env:VITE_SUPABASE_URL = $env:E2E_BASE_URL
            $env:VITE_SUPABASE_PUBLISHABLE_KEY = 'ci-local-fixture-key'
            $env:VITE_API_BASE_URL = '/api'
            $env:VITE_API_PROXY_TARGET = $script:edgeUrl
            foreach ($browser in 'chrome', 'webkit') {
                $env:E2E_BROWSER = $browser
                node node_modules/@playwright/test/cli.js test list-discovery-controls.spec.ts edge-guest-reading.spec.ts edge-list-visibility.spec.ts admin-movie-search.spec.ts --grep 'isolated Edge' --reporter=line --retries=0
                if ($LASTEXITCODE -ne 0) { throw "Edge browser test failed in $browser." }
            }
        } finally {
            Pop-Location
        }
        foreach ($fixtureId in $fixtureIds) {
            $deleted = Invoke-Edge 'DELETE' "/api/lists/$fixtureId" 'owner-token'
            if ($deleted.StatusCode -ne 204) { throw "Tagged list cleanup failed for $fixtureId." }
        }
        # Loading the reader's account creates the three default lists on first use.
        # Opening the app as the reader and the catalog admin initializes their private lists.
        foreach ($browserUserId in 2, 3) {
            $systemLists = Invoke-Postgres "SELECT string_agg(list_type::text, ',' ORDER BY list_type::text) FROM rewind.lists WHERE user_id=$browserUserId AND list_type <> 'CUSTOM' AND NOT is_public;" 'Check private system lists'
            if ($systemLists -ne 'FAVORITES,WATCHED,WATCHLIST') { throw "Unexpected system lists for user ${browserUserId}: $systemLists" }
            $expectedAdminListCount += 3
        }
    }
    $likedReviewsResponse = Invoke-Edge 'GET' '/api/users/2/liked-reviews?page=0&size=10' ''
    $likedReviews = $likedReviewsResponse.Content | ConvertFrom-Json
    if ($likedReviewsResponse.StatusCode -ne 200 -or $likedReviews.totalElements -ne 2 -or $likedReviews.content.Count -ne 2) {
        throw "Liked review profile page returned an unexpected response: $($likedReviewsResponse.Content)"
    }
    $profileActivityResponse = Invoke-Edge 'GET' '/api/users/1/activity?page=0&size=10' ''
    $profileActivity = $profileActivityResponse.Content | ConvertFrom-Json
    if ($profileActivityResponse.StatusCode -ne 200 -or $profileActivity.totalElements -lt 3 -or
        -not ($profileActivity.content | Where-Object type -eq 'WATCHED')) {
        throw "Public activity page returned an unexpected response: $($profileActivityResponse.Content)"
    }
    $recentWatchedResponse = Invoke-Edge 'GET' '/api/activity/recent-watched?size=6' ''
    $recentWatched = $recentWatchedResponse.Content | ConvertFrom-Json
    if ($recentWatchedResponse.StatusCode -ne 200 -or $recentWatched.content[0].actor.id -ne 1 -or $recentWatched.content[0].movie.id -ne 2) {
        throw "Recent watched feed returned an unexpected response: $($recentWatchedResponse.Content)"
    }
    $popularReviewersResponse = Invoke-Edge 'GET' '/api/users/popular-reviewers?size=6' ''
    $popularReviewers = $popularReviewersResponse.Content | ConvertFrom-Json
    if ($popularReviewersResponse.StatusCode -ne 200 -or $popularReviewers[0].id -ne 1 -or $popularReviewers[0].likes -ne 2 -or
        $popularReviewers[0].reviewCount -ne 2 -or $popularReviewers[0].watchedCount -ne 0 -or $popularReviewers[0].listCount -ne 1) {
        throw "Popular reviewers query returned an unexpected response: $($popularReviewersResponse.Content)"
    }
    $directoryResponse = Invoke-Edge 'GET' '/api/users/directory?q=owner&page=0&size=12' ''
    $directory = $directoryResponse.Content | ConvertFrom-Json
    if ($directoryResponse.StatusCode -ne 200 -or $directory.totalElements -ne 1 -or $directory.content[0].id -ne 1) {
        throw "Community directory query returned an unexpected response: $($directoryResponse.Content)"
    }
    $hqResponse = Invoke-Edge 'GET' '/api/users/hq?page=0&size=12' ''
    if ($hqResponse.StatusCode -ne 200 -or ($hqResponse.Content | ConvertFrom-Json).totalElements -ne 0) {
        throw "HQ users endpoint returned an unexpected response: $($hqResponse.Content)"
    }
    $socialLinksSave = Invoke-Edge 'PUT' '/api/profile/me/social-links' 'actor-token' '[{"platform":" Website ","url":"https://example.test/actor"}]'
    $socialLinksGet = Invoke-Edge 'GET' '/api/profile/me/social-links' 'actor-token'
    $actorPublicProfile = (Invoke-Edge 'GET' '/api/users/2/profile' '').Content | ConvertFrom-Json
    if ($socialLinksSave.StatusCode -ne 200 -or ($socialLinksSave.Content | ConvertFrom-Json)[0].platform -ne 'website' -or
        $socialLinksGet.StatusCode -ne 200 -or ($socialLinksGet.Content | ConvertFrom-Json)[0].url -ne 'https://example.test/actor' -or
        $actorPublicProfile.socialLinks[0].platform -ne 'website') {
        throw "Profile social links failed: save=$($socialLinksSave.StatusCode) $($socialLinksSave.Content); get=$($socialLinksGet.StatusCode) $($socialLinksGet.Content); public=$($actorPublicProfile | ConvertTo-Json -Depth 4 -Compress)"
    }
    $actorProfile = (Invoke-Edge 'GET' '/api/profile/me' 'actor-token').Content | ConvertFrom-Json
    $profileWebsiteSave = Invoke-Edge 'PATCH' '/api/profile/me' 'actor-token' @{ website = ' https://example.test/updated-actor ' }
    $profileWebsite = (Invoke-Edge 'GET' '/api/profile/me' 'actor-token').Content | ConvertFrom-Json
    $profileWebsitePublic = (Invoke-Edge 'GET' '/api/users/2/profile' '').Content | ConvertFrom-Json
    $profileWebsiteRow = Invoke-Postgres "SELECT user_id||'|'||url FROM rewind.user_social_links WHERE platform='website';" 'profile Website owner row'
    if ($actorProfile.website -ne 'https://example.test/actor' -or $profileWebsiteSave.StatusCode -ne 200 -or
        $profileWebsite.website -ne 'https://example.test/updated-actor' -or
        $profileWebsitePublic.socialLinks[0].url -ne 'https://example.test/updated-actor' -or
        $profileWebsiteRow -ne '2|https://example.test/updated-actor') {
        throw "Profile Website round-trip/owner scope failed: initial=$($actorProfile.website); save=$($profileWebsiteSave.StatusCode)/$($profileWebsiteSave.Content); own=$($profileWebsite.website); public=$($profileWebsitePublic.socialLinks | ConvertTo-Json -Compress); row=$profileWebsiteRow"
    }
    $profileWebsiteClear = Invoke-Edge 'PATCH' '/api/profile/me' 'actor-token' @{ website = '' }
    $profileWebsiteAfterClear = (Invoke-Edge 'GET' '/api/profile/me' 'actor-token').Content | ConvertFrom-Json
    $profileWebsiteRowsAfterClear = Invoke-Postgres "SELECT COUNT(*) FROM rewind.user_social_links WHERE user_id=2 AND platform='website';" 'clear profile Website row'
    if ($profileWebsiteClear.StatusCode -ne 200 -or $profileWebsiteAfterClear.website -ne $null -or $profileWebsiteRowsAfterClear -ne '0') {
        throw "Profile Website clear failed: save=$($profileWebsiteClear.StatusCode)/$($profileWebsiteClear.Content); own=$($profileWebsiteAfterClear.website); rows=$profileWebsiteRowsAfterClear"
    }
    $invalidProfileWebsite = Invoke-Edge 'PATCH' '/api/profile/me' 'actor-token' @{ website = 'javascript:alert(1)' }
    if ($invalidProfileWebsite.StatusCode -ne 400) { throw 'Profile Website accepted an unsafe URL.' }
    Write-Output 'Profile Website owner-scoped read/write, public profile reflection, explicit clearing, and unsafe URL rejection passed against disposable PostgreSQL.'
    $invalidSocialLink = Invoke-Edge 'PUT' '/api/profile/me/social-links' 'actor-token' '[{"platform":"website","url":"javascript:alert(1)"}]'
    if ($invalidSocialLink.StatusCode -ne 400) { throw 'An unsafe social link was accepted.' }
    $followResponse = Invoke-Edge 'POST' '/api/users/1/follow' 'actor-token'
    $duplicateFollow = Invoke-Edge 'POST' '/api/users/1/follow' 'actor-token'
    $followStatusResponse = Invoke-Edge 'GET' '/api/users/1/follow-status' 'actor-token'
    $followStatus = $followStatusResponse.Content | ConvertFrom-Json
    $followersResponse = Invoke-Edge 'GET' '/api/users/1/followers?page=0&size=8' ''
    $followingResponse = Invoke-Edge 'GET' '/api/users/2/following?page=0&size=8' ''
    $followingActivityResponse = Invoke-Edge 'GET' '/api/activity/following?page=0&size=10' 'actor-token'
    $followingActivity = $followingActivityResponse.Content | ConvertFrom-Json
    $selfFollow = Invoke-Edge 'POST' '/api/users/2/follow' 'actor-token'
    if ($followResponse.StatusCode -ne 204 -or $duplicateFollow.StatusCode -ne 204 -or
        $followStatusResponse.StatusCode -ne 200 -or -not $followStatus.following -or $followStatus.followers -ne 1 -or
        $followersResponse.StatusCode -ne 200 -or ($followersResponse.Content | ConvertFrom-Json).content[0].id -ne 2 -or
        $followingResponse.StatusCode -ne 200 -or ($followingResponse.Content | ConvertFrom-Json).content[0].id -ne 1 -or
        $followingActivityResponse.StatusCode -ne 200 -or $followingActivity.totalElements -lt 3 -or
        $selfFollow.StatusCode -ne 400) {
        throw 'Follow, relationship status, following activity, or self-follow guards failed.'
    }
    $followSideEffects = Invoke-Postgres "SELECT (SELECT COUNT(*) FROM rewind.follows WHERE follower_id=2 AND following_id=1)||'|'||(SELECT COUNT(*) FROM rewind.user_activities WHERE user_id=2 AND related_user_id=1 AND activity_type='FOLLOW')||'|'||(SELECT COUNT(*) FROM rewind.notifications WHERE recipient_id=1 AND actor_id=2 AND notification_type='FOLLOW');" 'follow side effects'
    if ($followSideEffects -ne '1|1|1') { throw "Idempotent follow side effects are wrong: $followSideEffects" }

    $matchedFollowers = Invoke-Edge 'GET' '/api/users/1/followers?size=1&q=%20ACTOR%20' ''
    $matchedFollowing = Invoke-Edge 'GET' '/api/users/2/following?size=1&q=OWNER' ''
    $literalWildcard = Invoke-Edge 'GET' '/api/users/1/followers?size=1&q=review%25actor' ''
    $filteredFollowers = $matchedFollowers.Content | ConvertFrom-Json
    $filteredFollowing = $matchedFollowing.Content | ConvertFrom-Json
    if ($matchedFollowers.StatusCode -ne 200 -or $filteredFollowers.totalElements -ne 1 -or $filteredFollowers.content[0].id -ne 2 -or
        $matchedFollowing.StatusCode -ne 200 -or $filteredFollowing.totalElements -ne 1 -or $filteredFollowing.content[0].id -ne 1 -or
        $literalWildcard.StatusCode -ne 200 -or ($literalWildcard.Content | ConvertFrom-Json).totalElements -ne 0) {
        throw 'Network search failed to match active relationships or treated a literal wildcard as a pattern.'
    }
    Write-Output 'Followers and following search filtered members and counts before pagination.'

    $ownerNotifications = Invoke-Edge 'GET' '/api/notifications?page=0&size=10' 'owner-token'
    $ownerNotificationsPage = $ownerNotifications.Content | ConvertFrom-Json
    $ownerUnreadBefore = Invoke-Edge 'GET' '/api/notifications/unread-count' 'owner-token'
    $ownerUnreadBeforeCount = ($ownerUnreadBefore.Content | ConvertFrom-Json).count
    $ownerPreferences = Invoke-Edge 'GET' '/api/notifications/preferences' 'owner-token'
    $ownerPreferencesValue = $ownerPreferences.Content | ConvertFrom-Json
    $preferenceSave = Invoke-Edge 'PUT' '/api/notifications/preferences' 'owner-token' @{ followsEnabled = $false; reviewLikesEnabled = $false }
    $actorPreferences = Invoke-Edge 'GET' '/api/notifications/preferences' 'actor-token'
    $actorPreferencesValue = $actorPreferences.Content | ConvertFrom-Json
    $ownerFollowNotification = $ownerNotificationsPage.content | Where-Object type -eq 'FOLLOW' | Select-Object -First 1
    if ($ownerNotifications.StatusCode -ne 200 -or $ownerNotificationsPage.totalElements -ne 2 -or
        -not $ownerFollowNotification -or $ownerFollowNotification.actor.id -ne 2 -or
        $ownerUnreadBefore.StatusCode -ne 200 -or $ownerUnreadBeforeCount -ne 2 -or
        $ownerPreferences.StatusCode -ne 200 -or $ownerPreferencesValue.followsEnabled -ne $true -or $ownerPreferencesValue.reviewLikesEnabled -ne $false -or
        $preferenceSave.StatusCode -ne 200 -or ($preferenceSave.Content | ConvertFrom-Json).followsEnabled -ne $false -or
        $actorPreferences.StatusCode -ne 200 -or $actorPreferencesValue.followsEnabled -ne $true -or
        $actorPreferencesValue.reviewLikesEnabled -ne $true) {
        throw "Notification reads/preferences did not preserve recipient settings: page=$($ownerNotifications.Content); unread=$($ownerUnreadBefore.Content); prefs=$($ownerPreferences.Content); save=$($preferenceSave.Content); actor=$($actorPreferences.Content)"
    }
    $foreignNotificationRead = Invoke-Edge 'POST' "/api/notifications/$($ownerFollowNotification.id)/read" 'actor-token'
    $ownerNotificationRead = Invoke-Edge 'POST' "/api/notifications/$($ownerFollowNotification.id)/read" 'owner-token'
    $ownerReadAll = Invoke-Edge 'POST' '/api/notifications/read-all' 'owner-token'
    $ownerUnreadAfter = Invoke-Edge 'GET' '/api/notifications/unread-count' 'owner-token'
    if ($foreignNotificationRead.StatusCode -ne 404 -or $ownerNotificationRead.StatusCode -ne 204 -or
        $ownerReadAll.StatusCode -ne 204 -or ($ownerUnreadAfter.Content | ConvertFrom-Json).count -ne 0) {
        throw "Notification ownership/read-all flow failed: foreign=$($foreignNotificationRead.StatusCode); own=$($ownerNotificationRead.StatusCode); all=$($ownerReadAll.StatusCode); unread=$($ownerUnreadAfter.Content)"
    }

    $journalPageResponse = Invoke-Edge 'GET' '/api/journal/articles?language=en&category=Essays&year=2025&month=3&page=0&size=20' ''
    $journalPage = $journalPageResponse.Content | ConvertFrom-Json
    $journalArchiveResponse = Invoke-Edge 'GET' '/api/journal/articles/archive?language=en' ''
    $journalArchive = $journalArchiveResponse.Content | ConvertFrom-Json
    $journalDetailResponse = Invoke-Edge 'GET' '/api/journal/articles/uk-only?language=en' ''
    $journalDetail = $journalDetailResponse.Content | ConvertFrom-Json
    $draftResponse = Invoke-Edge 'GET' '/api/journal/articles/draft?language=uk' ''
    if ($journalPageResponse.StatusCode -ne 200 -or $journalPage.totalElements -ne 2 -or
        -not ($journalPage.content | Where-Object { $_.slug -eq 'translated' -and $_.language -eq 'en' }) -or
        -not ($journalPage.content | Where-Object { $_.slug -eq 'uk-only' -and $_.language -eq 'uk' }) -or
        $journalArchiveResponse.StatusCode -ne 200 -or $journalArchive.Count -ne 2 -or
        $journalDetailResponse.StatusCode -ne 200 -or $journalDetail.language -ne 'uk' -or
        $draftResponse.StatusCode -ne 404) {
        throw "Public journal language fallback/archive/visibility failed: page=$($journalPageResponse.Content); archive=$($journalArchiveResponse.Content); detail=$($journalDetailResponse.Content); draft=$($draftResponse.StatusCode)"
    }
    $unauthenticatedAdminList = Invoke-Edge 'GET' '/api/admin/journal/articles' ''
    $regularAdminList = Invoke-Edge 'GET' '/api/admin/journal/articles' 'owner-token'
    $adminListResponse = Invoke-Edge 'GET' '/api/admin/journal/articles?page=0&size=50' 'admin-token'
    $adminList = $adminListResponse.Content | ConvertFrom-Json
    $adminCreateResponse = Invoke-Edge 'POST' '/api/admin/journal/articles' 'admin-token' @{
        slug = 'admin-created'; language = 'en'; category = 'Films'; title = 'Admin created article'; excerpt = 'Reviewable draft'; creditLine = '  Directed by Bohdan Sulyma  ';
        content = 'Managed article body'; coverUrl = $null; audioUrl = 'https://example.invalid/audio.mp3'; published = $true; authorId = 1; role = 'USER'; contributorIds = @(1, 2, 3)
    }
    $adminCreatedArticle = $adminCreateResponse.Content | ConvertFrom-Json
    if ($adminCreateResponse.StatusCode -ne 200) {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin article creation failed before row checks: $($adminCreateResponse.StatusCode) $($adminCreateResponse.Content)`n$($edgeFailureLog -join "`n")"
    }
    $adminAuthor = Invoke-Postgres "SELECT author_id::text FROM rewind.journal_articles WHERE id=$($adminCreatedArticle.id);" 'journal admin author assignment'
    $adminContributorPositions = Invoke-Postgres "SELECT string_agg(user_id::text || ':' || position::text, ',' ORDER BY position) FROM rewind.journal_article_contributors WHERE article_id=$($adminCreatedArticle.id);" 'journal contributor ordering'
    $publicContributorArticle = Invoke-Edge 'GET' '/api/journal/articles/admin-created?language=en' ''
    $publicContributorData = $publicContributorArticle.Content | ConvertFrom-Json
    $adminAuditAfterCreate = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action='JOURNAL_ARTICLE_CREATED' AND target_id=$($adminCreatedArticle.id);" 'journal create audit event'
    $adminUpdateResponse = Invoke-Edge 'PUT' "/api/admin/journal/articles/$($adminCreatedArticle.id)" 'admin-token' @{
        slug = 'admin-created'; language = 'en'; category = 'Films'; title = 'Admin updated article'; excerpt = 'Updated';
        content = 'Updated body'; coverUrl = $null; audioUrl = $null; published = $false; contributorIds = @(2, 1)
    }
    $adminUpdatedArticle = $adminUpdateResponse.Content | ConvertFrom-Json
    $adminClearResponse = Invoke-Edge 'PUT' "/api/admin/journal/articles/$($adminCreatedArticle.id)" 'admin-token' @{
        slug = 'admin-created'; language = 'en'; category = 'Films'; title = 'Admin updated article'; excerpt = 'Updated'; creditLine = $null;
        content = 'Updated body'; coverUrl = $null; audioUrl = $null; published = $false; contributorIds = @(2, 1)
    }
    $adminClearedArticle = $adminClearResponse.Content | ConvertFrom-Json
    $adminUnpublishedDetail = Invoke-Edge 'GET' '/api/journal/articles/admin-created?language=en' ''
    $adminAuditAfterUpdate = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND target_id=$($adminCreatedArticle.id) AND action IN ('JOURNAL_ARTICLE_CREATED','JOURNAL_ARTICLE_UPDATED');" 'journal update audit events'
    $regularAdminCreate = Invoke-Edge 'POST' '/api/admin/journal/articles' 'owner-token' @{
        slug = 'forbidden-admin-article'; language = 'uk'; category = 'Films'; title = 'Must be forbidden'; content = 'No'; published = $true
    }
    if ($unauthenticatedAdminList.StatusCode -ne 401 -or $regularAdminList.StatusCode -ne 403 -or
        $adminListResponse.StatusCode -ne 200 -or $adminList.totalElements -ne 5 -or
        $adminCreateResponse.StatusCode -ne 200 -or $adminCreatedArticle.publishedAt -eq $null -or $adminCreatedArticle.creditLine -ne 'Directed by Bohdan Sulyma' -or $adminAuthor -ne '3' -or $adminAuditAfterCreate -ne '1' -or
        $adminContributorPositions -ne '1:0,2:1,3:2' -or $adminCreatedArticle.contributors.Count -ne 3 -or
        $publicContributorArticle.StatusCode -ne 200 -or $publicContributorData.contributors.Count -ne 3 -or
        ($publicContributorData.contributors[0].PSObject.Properties.Name -contains 'email') -or
        $adminUpdateResponse.StatusCode -ne 200 -or $adminUpdatedArticle.title -ne 'Admin updated article' -or $adminUpdatedArticle.publishedAt -ne $null -or $adminUpdatedArticle.creditLine -ne 'Directed by Bohdan Sulyma' -or
        $adminClearResponse.StatusCode -ne 200 -or $null -ne $adminClearedArticle.creditLine -or
        $adminUpdatedArticle.contributors.Count -ne 2 -or $adminUpdatedArticle.contributors[0].id -ne 2 -or
        $adminUnpublishedDetail.StatusCode -ne 404 -or $adminAuditAfterUpdate -ne '3' -or $regularAdminCreate.StatusCode -ne 403) {
        throw "Admin journal authorization/CRUD/audit flow failed: unauth=$($unauthenticatedAdminList.StatusCode); regular=$($regularAdminList.StatusCode); list=$($adminListResponse.Content); create=$($adminCreateResponse.Content); author=$adminAuthor; auditCreate=$adminAuditAfterCreate; update=$($adminUpdateResponse.Content); clear=$($adminClearResponse.Content); hidden=$($adminUnpublishedDetail.StatusCode); auditUpdate=$adminAuditAfterUpdate; regularCreate=$($regularAdminCreate.StatusCode)"
    }
    $initialNewsletter = Invoke-Edge 'GET' '/api/newsletter/subscription' 'owner-token'
    $newsletterState = $initialNewsletter.Content | ConvertFrom-Json
    $actorInitialNewsletter = Invoke-Edge 'GET' '/api/newsletter/subscription' 'actor-token'
    $actorNewsletterState = $actorInitialNewsletter.Content | ConvertFrom-Json
    $newsletterSubscribed = Invoke-Edge 'PUT' '/api/newsletter/subscription' 'owner-token' @{ subscribed = $true; userId = 2 }
    $newsletterOnState = Invoke-Edge 'GET' '/api/newsletter/subscription' 'owner-token'
    $newsletterUnsubscribed = Invoke-Edge 'PUT' '/api/newsletter/subscription' 'owner-token' @{ subscribed = $false }
    $newsletterOffState = Invoke-Edge 'GET' '/api/newsletter/subscription' 'owner-token'
    $newsletterTimestamp = Invoke-Postgres 'SELECT (subscribed_at IS NULL)::text FROM rewind.newsletter_subscriptions WHERE user_id=1;' 'newsletter unsubscribe timestamp reset'
    if ($initialNewsletter.StatusCode -ne 200 -or $newsletterState.subscribed -ne $false -or
        $actorInitialNewsletter.StatusCode -ne 200 -or $actorNewsletterState.subscribed -ne $false -or
        $newsletterSubscribed.StatusCode -ne 200 -or ($newsletterOnState.Content | ConvertFrom-Json).subscribed -ne $true -or
        $newsletterUnsubscribed.StatusCode -ne 200 -or ($newsletterOffState.Content | ConvertFrom-Json).subscribed -ne $false -or
        $newsletterTimestamp -ne 'true') {
        throw "Newsletter subscription owner/persistence flow failed: initial=$($initialNewsletter.Content); actor=$($actorInitialNewsletter.Content); on=$($newsletterOnState.Content); off=$($newsletterOffState.Content); timestamp=$newsletterTimestamp"
    }
    $actorSubscribedForDelivery = Invoke-Edge 'PUT' '/api/newsletter/subscription' 'actor-token' @{ subscribed = $true }
    $adminNewsletterArticleResponse = Invoke-Edge 'POST' '/api/admin/journal/articles' 'admin-token' @{
        slug = 'newsletter-delivery-test'; language = 'en'; category = 'Newsletter'; title = 'Delivery rehearsal'; excerpt = $null;
        content = 'Queue only, no email transport'; coverUrl = $null; audioUrl = $null; published = $true
    }
    $adminNewsletterArticle = $adminNewsletterArticleResponse.Content | ConvertFrom-Json
    $invalidNewsletterQueue = Invoke-Edge 'POST' '/api/admin/journal/articles/4/newsletter' 'admin-token'
    $newsletterQueue = Invoke-Edge 'POST' "/api/admin/journal/articles/$($adminNewsletterArticle.id)/newsletter" 'admin-token'
    $newsletterQueueAgain = Invoke-Edge 'POST' "/api/admin/journal/articles/$($adminNewsletterArticle.id)/newsletter" 'admin-token'
    $newsletterStatus = Invoke-Edge 'GET' "/api/admin/journal/articles/$($adminNewsletterArticle.id)/newsletter" 'admin-token'
    $newsletterRegularAdmin = Invoke-Edge 'POST' "/api/admin/journal/articles/$($adminNewsletterArticle.id)/newsletter" 'owner-token'
    $newsletterQueueAudit = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action='JOURNAL_NEWSLETTER_QUEUED' AND target_id=$($adminNewsletterArticle.id);" 'newsletter queue audit events'
    $newsletterDeliveryRows = Invoke-Postgres "SELECT COUNT(*)::text||'|'||COUNT(DISTINCT user_id)::text FROM rewind.newsletter_deliveries WHERE article_id=$($adminNewsletterArticle.id);" 'newsletter queued recipient rows'
    if ($actorSubscribedForDelivery.StatusCode -ne 200 -or $adminNewsletterArticleResponse.StatusCode -ne 200 -or
        $invalidNewsletterQueue.StatusCode -ne 400 -or $newsletterQueue.StatusCode -ne 200 -or ($newsletterQueue.Content | ConvertFrom-Json).recipients -ne 1 -or
        $newsletterQueueAgain.StatusCode -ne 200 -or ($newsletterQueueAgain.Content | ConvertFrom-Json).recipients -ne 0 -or
        $newsletterStatus.StatusCode -ne 200 -or ($newsletterStatus.Content | ConvertFrom-Json).pending -ne 1 -or
        $newsletterRegularAdmin.StatusCode -ne 403 -or $newsletterQueueAudit -ne '2' -or $newsletterDeliveryRows -ne '1|1') {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Newsletter queue/status flow failed: subscribe=$($actorSubscribedForDelivery.StatusCode); article=$($adminNewsletterArticleResponse.Content); invalid=$($invalidNewsletterQueue.StatusCode); queue=$($newsletterQueue.Content); repeat=$($newsletterQueueAgain.Content); status=$($newsletterStatus.Content); regular=$($newsletterRegularAdmin.StatusCode); audit=$newsletterQueueAudit; rows=$newsletterDeliveryRows`n$($edgeFailureLog -join "`n")"
    }

    $startedConversation = Invoke-Edge 'POST' '/api/conversations' 'actor-token' @{ userId = 1 }
    $conversation = $startedConversation.Content | ConvertFrom-Json
    $sameConversation = Invoke-Edge 'POST' '/api/conversations' 'owner-token' @{ userId = 2 }
    $sameConversationValue = $sameConversation.Content | ConvertFrom-Json
    $invalidSelfMessage = Invoke-Edge 'POST' '/api/conversations' 'owner-token' @{ userId = 1 }
    $invalidBlankMessage = Invoke-Edge 'POST' "/api/conversations/$($conversation.id)/messages" 'actor-token' @{ body = '  '; senderId = 1 }
    $sentMessage = Invoke-Edge 'POST' "/api/conversations/$($conversation.id)/messages" 'actor-token' @{ body = '  hello from actor  '; senderId = 1 }
    $sentMessageValue = $sentMessage.Content | ConvertFrom-Json
    $ownerConversationList = Invoke-Edge 'GET' '/api/conversations?page=0&size=10' 'owner-token'
    $ownerConversationPage = $ownerConversationList.Content | ConvertFrom-Json
    $ownerMessageUnread = Invoke-Edge 'GET' '/api/conversations/unread-count' 'owner-token'
    $ownerMessagePage = Invoke-Edge 'GET' "/api/conversations/$($conversation.id)/messages?page=0&size=10" 'owner-token'
    $ownerMessages = $ownerMessagePage.Content | ConvertFrom-Json
    $ownerMessageRead = Invoke-Edge 'POST' "/api/conversations/$($conversation.id)/read" 'owner-token'
    $ownerMessageUnreadAfter = Invoke-Edge 'GET' '/api/conversations/unread-count' 'owner-token'
    $messageReadAt = Invoke-Postgres "SELECT (read_at IS NOT NULL)::text FROM rewind.messages WHERE id=$($sentMessageValue.id);" 'message read receipt'
    if ($startedConversation.StatusCode -ne 200 -or $conversation.otherUser.id -ne 1 -or
        $sameConversation.StatusCode -ne 200 -or $sameConversationValue.id -ne $conversation.id -or
        $invalidSelfMessage.StatusCode -ne 400 -or $invalidBlankMessage.StatusCode -ne 400 -or
        $sentMessage.StatusCode -ne 200 -or $sentMessageValue.body -ne 'hello from actor' -or $sentMessageValue.senderId -ne 2 -or
        $ownerConversationList.StatusCode -ne 200 -or $ownerConversationPage.content[0].lastMessage.body -ne 'hello from actor' -or
        ($ownerMessageUnread.Content | ConvertFrom-Json).count -ne 1 -or $ownerMessagePage.StatusCode -ne 200 -or
        $ownerMessages.content[0].senderId -ne 2 -or $ownerMessageRead.StatusCode -ne 204 -or
        ($ownerMessageUnreadAfter.Content | ConvertFrom-Json).count -ne 0 -or $messageReadAt -ne 'true') {
        throw "Conversation/message ownership and read flow failed: start=$($startedConversation.Content); repeat=$($sameConversation.Content); self=$($invalidSelfMessage.StatusCode); blank=$($invalidBlankMessage.StatusCode); send=$($sentMessage.Content); list=$($ownerConversationList.Content); unread=$($ownerMessageUnread.Content); messages=$($ownerMessagePage.Content); read=$($ownerMessageRead.StatusCode); remaining=$($ownerMessageUnreadAfter.Content); readAt=$messageReadAt"
    }

    $reverseFollow = Invoke-Edge 'POST' '/api/users/2/follow' 'owner-token'
    $blockResponse = Invoke-Edge 'POST' '/api/users/1/block' 'actor-token'
    $block = $blockResponse.Content | ConvertFrom-Json
    $blockStatusResponse = Invoke-Edge 'GET' '/api/users/1/block-status' 'actor-token'
    $blockStatus = $blockStatusResponse.Content | ConvertFrom-Json
    $incomingBlockStatus = Invoke-Edge 'GET' '/api/users/2/block-status' 'owner-token'
    $incomingBlock = $incomingBlockStatus.Content | ConvertFrom-Json
    $followWhileBlocked = Invoke-Edge 'POST' '/api/users/1/follow' 'actor-token'
    $blockedFollows = Invoke-Postgres "SELECT COUNT(*) FROM rewind.follows WHERE (follower_id=1 AND following_id=2) OR (follower_id=2 AND following_id=1);" 'block removes both follow directions'
    if ($reverseFollow.StatusCode -ne 204 -or $blockResponse.StatusCode -ne 200 -or -not $block.blocked -or -not $block.blockedByViewer -or
        $blockStatusResponse.StatusCode -ne 200 -or -not $blockStatus.blocked -or -not $blockStatus.blockedByViewer -or
        $incomingBlockStatus.StatusCode -ne 200 -or $incomingBlock.blocked -ne $true -or $incomingBlock.blockedByViewer -ne $false -or
        $followWhileBlocked.StatusCode -ne 403 -or $blockedFollows -ne '0') {
        throw "Block flow failed: reverse=$($reverseFollow.StatusCode); block=$($blockResponse.StatusCode) $($blockResponse.Content); status=$($blockStatusResponse.StatusCode) $($blockStatusResponse.Content); following=$($followWhileBlocked.StatusCode) $($followWhileBlocked.Content); remaining=$blockedFollows"
    }
    $blockedMessageRead = Invoke-Edge 'GET' "/api/conversations/$($conversation.id)/messages" 'owner-token'
    $blockedMessageSend = Invoke-Edge 'POST' "/api/conversations/$($conversation.id)/messages" 'owner-token' @{ body = 'should be blocked' }
    if ($blockedMessageRead.StatusCode -ne 403 -or $blockedMessageSend.StatusCode -ne 403) {
        throw "Blocked users exchanged messages: read=$($blockedMessageRead.StatusCode) $($blockedMessageRead.Content); send=$($blockedMessageSend.StatusCode) $($blockedMessageSend.Content)"
    }
    $mutualBlockResponse = Invoke-Edge 'POST' '/api/users/2/block' 'owner-token'
    $mutualBlock = $mutualBlockResponse.Content | ConvertFrom-Json
    $removeViewerBlockResponse = Invoke-Edge 'DELETE' '/api/users/2/block' 'owner-token'
    $remainingBlock = $removeViewerBlockResponse.Content | ConvertFrom-Json
    if ($mutualBlockResponse.StatusCode -ne 200 -or $mutualBlock.blocked -ne $true -or $mutualBlock.blockedByViewer -ne $true -or
        $removeViewerBlockResponse.StatusCode -ne 200 -or $remainingBlock.blocked -ne $true -or $remainingBlock.blockedByViewer -ne $false) {
        throw "Removing one of two blocks should preserve the other block: $($remainingBlock | ConvertTo-Json -Compress)"
    }
    $unblockResponse = Invoke-Edge 'DELETE' '/api/users/1/block' 'actor-token'
    $unblocked = $unblockResponse.Content | ConvertFrom-Json
    if ($unblockResponse.StatusCode -ne 200 -or $unblocked.blocked) { throw 'Unblock did not clear the relationship.' }
    $followAgain = Invoke-Edge 'POST' '/api/users/1/follow' 'actor-token'
    if ($followAgain.StatusCode -ne 204) { throw 'Following after unblock should succeed.' }
    $suppressedFollowNotificationCount = Invoke-Postgres "SELECT COUNT(*) FROM rewind.notifications WHERE recipient_id=1 AND actor_id=2 AND notification_type='FOLLOW';" 'disabled follow notification preference'
    if ($suppressedFollowNotificationCount -ne '1') { throw "Disabled follow notifications were not respected: $suppressedFollowNotificationCount notification(s)." }
    $unfollow = Invoke-Edge 'DELETE' '/api/users/1/follow' 'actor-token'
    if ($unfollow.StatusCode -ne 204) { throw "Unfollow should return 204, got $($unfollow.StatusCode)." }
    $detailsResponse = Invoke-Edge 'GET' '/api/reviews/1' ''
    $details = $detailsResponse.Content | ConvertFrom-Json
    if ($detailsResponse.StatusCode -ne 200 -or $details.id -ne 1 -or $details.author.id -ne 1 -or $details.movie.id -ne 1) {
        throw "Review details HTTP query returned an unexpected response: $($detailsResponse.Content)"
    }
    $actorReviewResponse = Invoke-Edge 'GET' '/api/movies/1/reviews/me' 'actor-token'
    if ($actorReviewResponse.StatusCode -ne 204) { throw "Missing personal review should return 204, got $($actorReviewResponse.StatusCode)." }

    $likesResponse = Invoke-Edge 'GET' '/api/reviews/1/like-status' 'actor-token'
    $likes = $likesResponse.Content | ConvertFrom-Json
    if ($likesResponse.StatusCode -ne 200 -or -not $likes.liked -or $likes.likes -ne 1) {
        throw "Review like status returned an unexpected response: $($likesResponse.Content)"
    }
    $commentsResponse = Invoke-Edge 'GET' '/api/reviews/1/comments?page=0&size=20' ''
    $comments = $commentsResponse.Content | ConvertFrom-Json
    if ($commentsResponse.StatusCode -ne 200 -or $comments.totalElements -ne 1 -or $comments.content[0].text -ne 'owner comment') {
        throw "Review comments HTTP query returned an unexpected page: $($commentsResponse.Content)"
    }

    $createdCommentResponse = Invoke-Edge 'POST' '/api/reviews/1/comments' 'actor-token' @{ text = '  new comment  '; userId = 1 }
    $createdComment = $createdCommentResponse.Content | ConvertFrom-Json
    if ($createdCommentResponse.StatusCode -ne 200 -or $createdComment.text -ne 'new comment' -or $createdComment.userId -ne 2) {
        throw "Comment creation HTTP response mismatch: $($createdCommentResponse.Content)"
    }
    $updatedCommentResponse = Invoke-Edge 'PATCH' "/api/comments/$($createdComment.id)" 'actor-token' @{ text = 'updated comment' }
    $updatedComment = $updatedCommentResponse.Content | ConvertFrom-Json
    if ($updatedCommentResponse.StatusCode -ne 200 -or $updatedComment.text -ne 'updated comment') {
        throw "Comment update HTTP response mismatch: $($updatedCommentResponse.Content)"
    }
    $foreignEdit = Invoke-Edge 'PATCH' "/api/comments/$($createdComment.id)" 'owner-token' @{ text = 'should fail' }
    $foreignDelete = Invoke-Edge 'DELETE' "/api/comments/$($createdComment.id)" 'owner-token'
    if ($foreignEdit.StatusCode -ne 403 -or $foreignDelete.StatusCode -ne 403) {
        throw 'A different user edited or deleted the comment.'
    }
    $ownerCommentDelete = Invoke-Edge 'DELETE' "/api/comments/$($createdComment.id)" 'actor-token'
    if ($ownerCommentDelete.StatusCode -ne 204) { throw "Comment owner delete should return 204, got $($ownerCommentDelete.StatusCode)." }

    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='5' WHERE setting_key='content_character_limit';" 'set isolated content limit policy' | Out-Null
    $oversizedReviewComment = Invoke-Edge 'POST' '/api/reviews/1/comments' 'actor-token' @{ text = '123456' }
    if ($oversizedReviewComment.StatusCode -ne 400) { throw "Over-limit comment was not rejected: $($oversizedReviewComment.StatusCode) $($oversizedReviewComment.Content)" }
    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='999' WHERE setting_key='content_character_limit';" 'restore content limit policy after comment check' | Out-Null

    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='1' WHERE setting_key='monthly_review_limit';" 'set isolated review quota' | Out-Null
    $createdReviewResponse = Invoke-Edge 'POST' '/api/movies/4/reviews' 'actor-token' @{ content = "new review`nsecond line"; rating = 4; userId = 1; role = 'ADMIN' }
    $createdReview = $createdReviewResponse.Content | ConvertFrom-Json
    if ($createdReviewResponse.StatusCode -ne 200 -or $createdReview.userId -ne 2 -or $createdReview.rating -ne 4) {
        throw "Review create HTTP response mismatch: $($createdReviewResponse.Content)"
    }
    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='1' WHERE setting_key='monthly_list_limit';" 'set isolated list cap for usage response' | Out-Null
    $actorUsageResponse = Invoke-Edge 'GET' '/api/profile/me/usage' 'actor-token'
    $actorUsage = $actorUsageResponse.Content | ConvertFrom-Json
    $anonymousUsageResponse = Invoke-Edge 'GET' '/api/profile/me/usage' ''
    if ($actorUsageResponse.StatusCode -ne 200 -or $actorUsage.monthlyReviewLimit -ne 1 -or $actorUsage.reviewsUsed -ne 1 -or $actorUsage.reviewsRemaining -ne 0 -or
        $actorUsage.monthlyListLimit -ne 1 -or $actorUsage.listsUsed -ne 1 -or $actorUsage.listsRemaining -ne 0 -or
        $actorUsageResponse.Headers['Cache-Control'] -notmatch 'no-store' -or $anonymousUsageResponse.StatusCode -ne 401) {
        throw "Authenticated usage response must expose only the actor's current UTC-month counts and never be cached: $($actorUsageResponse.Content); anonymous=$($anonymousUsageResponse.StatusCode)"
    }
    $reviewQuotaDenied = Invoke-Edge 'POST' '/api/movies/5/reviews' 'actor-token' @{ content = 'quota denied'; rating = 4 }
    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='5' WHERE setting_key='content_character_limit';" 'set review edit character policy' | Out-Null
    $reviewEditTooLong = Invoke-Edge 'PATCH' "/api/reviews/$($createdReview.id)" 'actor-token' @{ content = '123456' }
    $reviewRatingEdit = Invoke-Edge 'PATCH' "/api/reviews/$($createdReview.id)" 'actor-token' @{ rating = 5 }
    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='999' WHERE setting_key='content_character_limit'; UPDATE rewind.site_settings SET setting_value='999' WHERE setting_key='monthly_review_limit';" 'restore review policy after quota checks' | Out-Null
    if ($reviewQuotaDenied.StatusCode -ne 429 -or $reviewQuotaDenied.Content -notmatch 'monthly_review_limit_reached' -or
        $reviewEditTooLong.StatusCode -ne 400 -or $reviewEditTooLong.Content -notmatch 'content_character_limit_exceeded' -or
        $reviewRatingEdit.StatusCode -ne 200 -or $reviewRatingEdit.Content -notmatch '"rating":5') {
        throw "Review quota/character policy mismatch: quota=$($reviewQuotaDenied.StatusCode) $($reviewQuotaDenied.Content); long-edit=$($reviewEditTooLong.StatusCode) $($reviewEditTooLong.Content); rating-edit=$($reviewRatingEdit.StatusCode) $($reviewRatingEdit.Content)"
    }
    $activityCount = Invoke-Postgres "SELECT COUNT(*) FROM rewind.user_activities WHERE user_id=2 AND review_id=$($createdReview.id) AND activity_type='REVIEW';" 'review activity side effect'
    $ratingCount = Invoke-Postgres "SELECT COUNT(*) FROM rewind.ratings WHERE user_id=2 AND movie_id=4 AND rating=5;" 'review rating side effect after allowed rating-only edit'
    if ($activityCount -ne '1' -or $ratingCount -ne '1') { throw 'Review create did not persist its rating/activity side effects.' }

    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='1' WHERE setting_key='monthly_list_limit'; UPDATE rewind.site_settings SET setting_value='5' WHERE setting_key='content_character_limit';" 'set isolated list/content policy' | Out-Null
    $listQuotaDenied = Invoke-Edge 'POST' '/api/lists' 'actor-token' @{ name = 'Quota denied'; description = 'short'; isPublic = $false; movieIds = @(6) }
    $listDescriptionTooLong = Invoke-Edge 'PATCH' '/api/lists/5' 'actor-token' @{ description = '123456' }
    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='999' WHERE setting_key='monthly_list_limit'; UPDATE rewind.site_settings SET setting_value='999' WHERE setting_key='content_character_limit';" 'restore list/content policy after quota checks' | Out-Null
    if ($listQuotaDenied.StatusCode -ne 429 -or $listQuotaDenied.Content -notmatch 'monthly_list_limit_reached' -or
        $listDescriptionTooLong.StatusCode -ne 400 -or $listDescriptionTooLong.Content -notmatch 'content_character_limit_exceeded') {
        throw "List quota/description policy mismatch: quota=$($listQuotaDenied.StatusCode) $($listQuotaDenied.Content); long-description=$($listDescriptionTooLong.StatusCode) $($listDescriptionTooLong.Content)"
    }

    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='manual' WHERE setting_key='publication_policy';" 'enable isolated manual publication policy' | Out-Null
    $pendingReviewResponse = Invoke-Edge 'POST' '/api/movies/5/reviews' 'owner-token' @{ content = 'Review awaiting approval'; rating = 4 }
    $pendingReview = $pendingReviewResponse.Content | ConvertFrom-Json
    $ownerPendingReviewResponse = Invoke-Edge 'GET' '/api/movies/5/reviews/me' 'owner-token'
    $ownerPendingReview = $ownerPendingReviewResponse.Content | ConvertFrom-Json
    $publicPendingReviewResponse = Invoke-Edge 'GET' "/api/reviews/$($pendingReview.id)" ''
    $adminPendingReviewsResponse = Invoke-Edge 'GET' '/api/admin/reviews?pending=true&page=0&size=50' 'admin-token'
    $adminPendingReviews = $adminPendingReviewsResponse.Content | ConvertFrom-Json
    $reviewIsQueued = @($adminPendingReviews.content | Where-Object { $_.id -eq $pendingReview.id }).Count -eq 1
    $publishPendingReview = Invoke-Edge 'POST' "/api/admin/reviews/$($pendingReview.id)/publish" 'admin-token'
    $publishedReviewResponse = Invoke-Edge 'GET' "/api/reviews/$($pendingReview.id)" ''

    $pendingCommentResponse = Invoke-Edge 'POST' '/api/reviews/1/comments' 'actor-token' @{ text = 'Comment awaiting approval' }
    $pendingComment = $pendingCommentResponse.Content | ConvertFrom-Json
    $publicPendingCommentsResponse = Invoke-Edge 'GET' '/api/reviews/1/comments?page=0&size=20' ''
    $publicPendingComments = $publicPendingCommentsResponse.Content | ConvertFrom-Json
    $ownerPendingCommentsResponse = Invoke-Edge 'GET' '/api/reviews/1/comments?page=0&size=20' 'actor-token'
    $ownerPendingComments = $ownerPendingCommentsResponse.Content | ConvertFrom-Json
    $otherUserPendingCommentsResponse = Invoke-Edge 'GET' '/api/reviews/1/comments?page=0&size=20' 'owner-token'
    $otherUserPendingComments = $otherUserPendingCommentsResponse.Content | ConvertFrom-Json
    $adminPendingCommentsResponse = Invoke-Edge 'GET' '/api/admin/comments?pending=true&page=0&size=50' 'admin-token'
    $adminPendingComments = $adminPendingCommentsResponse.Content | ConvertFrom-Json
    $commentIsQueued = @($adminPendingComments.content | Where-Object { $_.id -eq $pendingComment.id }).Count -eq 1
    $publishPendingComment = Invoke-Edge 'POST' "/api/admin/comments/$($pendingComment.id)/publish" 'admin-token'
    $publishedCommentsResponse = Invoke-Edge 'GET' '/api/reviews/1/comments?page=0&size=20' ''
    $publishedComments = $publishedCommentsResponse.Content | ConvertFrom-Json

    $pendingListResponse = Invoke-Edge 'POST' '/api/lists' 'owner-token' @{ name = 'List awaiting approval'; description = 'A public list'; isPublic = $true; movieIds = @(5) }
    $pendingList = $pendingListResponse.Content | ConvertFrom-Json
    $ownerPendingListsResponse = Invoke-Edge 'GET' '/api/lists/my' 'owner-token'
    $ownerPendingLists = $ownerPendingListsResponse.Content | ConvertFrom-Json
    $ownerPendingList = @($ownerPendingLists | Where-Object { $_.id -eq $pendingList.id }) | Select-Object -First 1
    $publicPendingListResponse = Invoke-Edge 'GET' "/api/lists/public/$($pendingList.id)" ''
    $adminPendingListsResponse = Invoke-Edge 'GET' '/api/admin/lists?pending=true&page=0&size=50' 'admin-token'
    $adminPendingLists = $adminPendingListsResponse.Content | ConvertFrom-Json
    $listIsQueued = @($adminPendingLists.content | Where-Object { $_.id -eq $pendingList.id }).Count -eq 1
    $publishPendingList = Invoke-Edge 'POST' "/api/admin/lists/$($pendingList.id)/publish" 'admin-token'
    $publishedListResponse = Invoke-Edge 'GET' "/api/lists/public/$($pendingList.id)" ''
    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='automatic' WHERE setting_key='publication_policy';" 'restore automatic publication policy' | Out-Null
    if ($pendingReviewResponse.StatusCode -ne 200 -or -not $pendingReview.publicationPending -or
        $ownerPendingReviewResponse.StatusCode -ne 200 -or -not $ownerPendingReview.publicationPending -or
        $publicPendingReviewResponse.StatusCode -ne 404 -or -not $reviewIsQueued -or
        $publishPendingReview.StatusCode -ne 200 -or ($publishPendingReview.Content | ConvertFrom-Json).publicationPending -ne $false -or
        $publishedReviewResponse.StatusCode -ne 200 -or
        $pendingCommentResponse.StatusCode -ne 200 -or -not $pendingComment.publicationPending -or
        $publicPendingCommentsResponse.StatusCode -ne 200 -or $publicPendingComments.totalElements -ne 1 -or -not $commentIsQueued -or
        $ownerPendingCommentsResponse.StatusCode -ne 200 -or $ownerPendingComments.totalElements -ne 2 -or
        -not (@($ownerPendingComments.content | Where-Object { $_.id -eq $pendingComment.id -and $_.publicationPending }).Count -eq 1) -or
        (@($ownerPendingComments.content | Where-Object { $_.text -eq 'pending comment' }).Count -ne 0) -or
        $otherUserPendingCommentsResponse.StatusCode -ne 200 -or $otherUserPendingComments.totalElements -ne 2 -or
        (@($otherUserPendingComments.content | Where-Object { $_.id -eq $pendingComment.id }).Count -ne 0) -or
        (@($otherUserPendingComments.content | Where-Object { $_.text -eq 'pending comment' -and $_.publicationPending }).Count -ne 1) -or
        $publishPendingComment.StatusCode -ne 200 -or ($publishPendingComment.Content | ConvertFrom-Json).publicationPending -ne $false -or
        $publishedCommentsResponse.StatusCode -ne 200 -or $publishedComments.totalElements -ne 2 -or
        $pendingListResponse.StatusCode -ne 200 -or -not $pendingList.publicationPending -or -not $pendingList.isPublic -or
        $ownerPendingList -eq $null -or -not $ownerPendingList.publicationPending -or -not $ownerPendingList.isPublic -or
        $publicPendingListResponse.StatusCode -ne 404 -or -not $listIsQueued -or
        $publishPendingList.StatusCode -ne 200 -or ($publishPendingList.Content | ConvertFrom-Json).publicationPending -ne $false -or
        $publishedListResponse.StatusCode -ne 200) {
        throw "Manual publication flow failed: review=$($pendingReviewResponse.StatusCode)/$($ownerPendingReviewResponse.StatusCode)/$($publicPendingReviewResponse.StatusCode)/$($publishPendingReview.StatusCode)/$($publishedReviewResponse.StatusCode); comment=$($pendingCommentResponse.StatusCode)/$($publicPendingComments.totalElements)/owner:$($ownerPendingCommentsResponse.StatusCode):$($ownerPendingComments.totalElements)/other:$($otherUserPendingCommentsResponse.StatusCode):$($otherUserPendingComments.totalElements)/$($publishPendingComment.StatusCode)/$($publishedComments.totalElements); list=$($pendingListResponse.StatusCode)/$($ownerPendingList | ConvertTo-Json -Compress)/$($publicPendingListResponse.StatusCode)/$($publishPendingList.StatusCode)/$($publishedListResponse.StatusCode)"
    }
    $cleanupPublishedReview = Invoke-Edge 'DELETE' "/api/reviews/$($pendingReview.id)" 'owner-token'
    $cleanupPublishedComment = Invoke-Edge 'DELETE' "/api/comments/$($pendingComment.id)" 'actor-token'
    $cleanupPublishedList = Invoke-Edge 'DELETE' "/api/lists/$($pendingList.id)" 'owner-token'
    if ($cleanupPublishedReview.StatusCode -ne 204 -or $cleanupPublishedComment.StatusCode -ne 204 -or $cleanupPublishedList.StatusCode -ne 204) {
        throw "Manual publication fixture cleanup failed: review=$($cleanupPublishedReview.StatusCode); comment=$($cleanupPublishedComment.StatusCode); list=$($cleanupPublishedList.StatusCode)"
    }

    $adminReviewsUnauthenticated = Invoke-Edge 'GET' '/api/admin/reviews' ''
    $adminReviewsForbidden = Invoke-Edge 'GET' '/api/admin/reviews' 'owner-token'
    $adminReviewsHiddenResponse = Invoke-Edge 'GET' '/api/admin/reviews?hidden=true&page=0&size=50' 'admin-token'
    $adminReviewsHidden = $adminReviewsHiddenResponse.Content | ConvertFrom-Json
    $adminReviewHide = Invoke-Edge 'POST' '/api/admin/reviews/1/hide' 'admin-token' @{ reason = 'Needs review'; role = 'USER' }
    $adminReviewUnhide = Invoke-Edge 'POST' '/api/admin/reviews/1/unhide' 'admin-token' @{ reason = 'Ignored while unhiding' }
    $adminCommentsHiddenResponse = Invoke-Edge 'GET' '/api/admin/comments?hidden=true&page=0&size=50' 'admin-token'
    $adminCommentsHidden = $adminCommentsHiddenResponse.Content | ConvertFrom-Json
    $adminCommentHide = Invoke-Edge 'POST' '/api/admin/comments/1/hide' 'admin-token' @{ reason = 'Spam comment' }
    $adminCommentUnhide = Invoke-Edge 'POST' '/api/admin/comments/1/unhide' 'admin-token' @{ reason = 'Ignored while unhiding' }
    $adminQueueResponse = Invoke-Edge 'GET' '/api/admin/moderation/queue?type=REVIEW&query=third&page=0&size=50' 'admin-token'
    $adminQueue = $adminQueueResponse.Content | ConvertFrom-Json
    $adminQueueHide = Invoke-Edge 'POST' '/api/admin/moderation/REVIEW/3/hide' 'admin-token' @{ reason = 'Queue review' }
    $adminBulkHide = Invoke-Edge 'POST' '/api/admin/moderation/bulk-hide' 'admin-token' @{
        items = @(@{ type = 'COMMENT'; id = 2 }, @{ type = 'REVIEW'; id = $createdReview.id }); reason = 'Bulk moderation'
    }
    $adminBulkResult = $adminBulkHide.Content | ConvertFrom-Json
    $moderatedRows = Invoke-Postgres "
SELECT (SELECT COUNT(*) FROM rewind.reviews WHERE id=1 AND is_hidden=false AND moderated_by=3 AND moderated_reason IS NULL)
  || '|' || (SELECT COUNT(*) FROM rewind.reviews WHERE id=3 AND is_hidden=true AND moderated_by=3 AND moderated_reason='Queue review')
  || '|' || (SELECT COUNT(*) FROM rewind.comments WHERE id=1 AND is_hidden=false AND moderated_by=3 AND moderated_reason IS NULL)
  || '|' || (SELECT COUNT(*) FROM rewind.comments WHERE id=2 AND is_hidden=true AND moderated_by=3 AND moderated_reason='Bulk moderation')
  || '|' || (SELECT COUNT(*) FROM rewind.reviews WHERE id=$($createdReview.id) AND is_hidden=true AND moderated_by=3 AND moderated_reason='Bulk moderation');
" 'admin moderation field persistence'
    $adminCommentDelete = Invoke-Edge 'DELETE' '/api/admin/comments/2' 'admin-token'
    $adminReviewDelete = Invoke-Edge 'DELETE' "/api/admin/reviews/$($createdReview.id)" 'admin-token'
    $adminAuditEvents = Invoke-Postgres @'
SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action IN
 ('REVIEW_HIDDEN','REVIEW_UNHIDDEN','REVIEW_DELETED','COMMENT_HIDDEN','COMMENT_UNHIDDEN','COMMENT_DELETED');
'@ 'admin moderation audit events'
    if ($adminReviewsUnauthenticated.StatusCode -ne 401 -or $adminReviewsForbidden.StatusCode -ne 403 -or
        $adminReviewsHiddenResponse.StatusCode -ne 200 -or $adminReviewsHidden.totalElements -ne 1 -or $adminReviewsHidden.content[0].id -ne 2 -or
        $adminReviewHide.StatusCode -ne 200 -or ($adminReviewHide.Content | ConvertFrom-Json).moderatedReason -ne 'Needs review' -or
        $adminReviewUnhide.StatusCode -ne 200 -or ($adminReviewUnhide.Content | ConvertFrom-Json).isHidden -ne $false -or
        $adminCommentsHiddenResponse.StatusCode -ne 200 -or $adminCommentsHidden.totalElements -ne 1 -or $adminCommentsHidden.content[0].id -ne 2 -or
        $adminCommentHide.StatusCode -ne 200 -or ($adminCommentHide.Content | ConvertFrom-Json).moderatedReason -ne 'Spam comment' -or
        $adminCommentUnhide.StatusCode -ne 200 -or ($adminCommentUnhide.Content | ConvertFrom-Json).isHidden -ne $false -or
        $adminQueueResponse.StatusCode -ne 200 -or $adminQueue.totalElements -ne 1 -or $adminQueue.content[0].id -ne 3 -or
        $adminQueueHide.StatusCode -ne 200 -or $adminBulkHide.StatusCode -ne 200 -or $adminBulkResult.hidden -ne 2 -or
        $moderatedRows -ne '1|1|1|1|1' -or $adminCommentDelete.StatusCode -ne 204 -or $adminReviewDelete.StatusCode -ne 204 -or $adminAuditEvents -ne '9') {
        $reviewModerationDiagnostic = Invoke-Postgres @'
BEGIN;
SET LOCAL ROLE rewind_edge_app;
SELECT set_config('rewind.supabase_user_id','33333333-3333-4333-8333-333333333333',TRUE);
SELECT set_config('rewind.user_id','3',TRUE);
CREATE TEMP TABLE moderation_debug(step TEXT, outcome TEXT);
DO $$ DECLARE n BIGINT; BEGIN
  UPDATE rewind.reviews SET is_hidden=TRUE,moderated_reason='probe',moderated_at=CURRENT_TIMESTAMP,moderated_by=3 WHERE id=1;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO moderation_debug VALUES('review update',n::text);
EXCEPTION WHEN OTHERS THEN INSERT INTO moderation_debug VALUES('review update',SQLSTATE||':'||SQLERRM); END $$;
DO $$ DECLARE n BIGINT; BEGIN
  UPDATE rewind.review_reports SET status='ACTION_TAKEN',reviewed_at=CURRENT_TIMESTAMP,reviewed_by=3 WHERE review_id=1 AND status='OPEN';
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO moderation_debug VALUES('report update',n::text);
EXCEPTION WHEN OTHERS THEN INSERT INTO moderation_debug VALUES('report update',SQLSTATE||':'||SQLERRM); END $$;
DO $$ DECLARE n BIGINT; BEGIN
  INSERT INTO rewind.admin_audit_logs(admin_id,action,target_type,target_id,metadata) VALUES(3,'REVIEW_HIDDEN','REVIEW',1,'probe');
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO moderation_debug VALUES('audit insert',n::text);
EXCEPTION WHEN OTHERS THEN INSERT INTO moderation_debug VALUES('audit insert',SQLSTATE||':'||SQLERRM); END $$;
SELECT step||'='||outcome FROM moderation_debug ORDER BY step;
ROLLBACK;
'@ 'review moderation SQL diagnostic'
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin review/comment moderation flow failed: unauth=$($adminReviewsUnauthenticated.StatusCode); regular=$($adminReviewsForbidden.StatusCode); reviews=$($adminReviewsHiddenResponse.Content); reviewHide=$($adminReviewHide.Content); reviewUnhide=$($adminReviewUnhide.Content); comments=$($adminCommentsHiddenResponse.Content); commentHide=$($adminCommentHide.Content); commentUnhide=$($adminCommentUnhide.Content); queue=$($adminQueueResponse.Content); queueHide=$($adminQueueHide.StatusCode); bulk=$($adminBulkHide.Content); rows=$moderatedRows; deletes=$($adminCommentDelete.StatusCode)/$($adminReviewDelete.StatusCode); audit=$adminAuditEvents; SQL probe=$reviewModerationDiagnostic`n$($edgeFailureLog -join "`n")"
    }

    $adminNotificationUnauthenticated = Invoke-Edge 'GET' '/api/admin/notifications' ''
    $adminNotificationForbidden = Invoke-Edge 'GET' '/api/admin/notifications' 'owner-token'
    $adminNotificationFilteredResponse = Invoke-Edge 'GET' '/api/admin/notifications?type=REVIEW_LIKED&read=true&recipientId=1&page=0&size=50' 'admin-token'
    $adminNotificationFiltered = $adminNotificationFilteredResponse.Content | ConvertFrom-Json
    $adminNotificationCreate = Invoke-Edge 'POST' '/api/admin/notifications' 'admin-token' @{ recipientId = 3; actorId = 2; type = 'FOLLOW'; relatedUserId = 2 }
    $adminCreatedNotification = $adminNotificationCreate.Content | ConvertFrom-Json
    $adminNotificationRead = Invoke-Edge 'PATCH' "/api/admin/notifications/$($adminCreatedNotification.id)/read" 'admin-token'
    $adminNotificationUnread = Invoke-Edge 'PATCH' "/api/admin/notifications/$($adminCreatedNotification.id)/unread" 'admin-token'
    $adminNotificationReadAll = Invoke-Edge 'PATCH' '/api/admin/notifications/read-all?type=FOLLOW&recipientId=3' 'admin-token'
    $adminReadAllResult = $adminNotificationReadAll.Content | ConvertFrom-Json
    $adminNotificationReadAt = Invoke-Postgres "SELECT (read_at IS NOT NULL)::text FROM rewind.notifications WHERE id=$($adminCreatedNotification.id);" 'admin notification read persistence'
    $adminNotificationBulkDelete = Invoke-Edge 'DELETE' '/api/admin/notifications?type=FOLLOW&read=true&recipientId=3' 'admin-token'
    $adminBulkDeleteResult = $adminNotificationBulkDelete.Content | ConvertFrom-Json
    $adminNotificationCreateForDelete = Invoke-Edge 'POST' '/api/admin/notifications' 'admin-token' @{ recipientId = 1; actorId = 2; type = 'REVIEW_LIKED'; reviewId = 1 }
    $adminCreatedNotificationForDelete = $adminNotificationCreateForDelete.Content | ConvertFrom-Json
    $adminNotificationDelete = Invoke-Edge 'DELETE' "/api/admin/notifications/$($adminCreatedNotificationForDelete.id)" 'admin-token'
    $adminNotificationRows = Invoke-Postgres "SELECT (SELECT COUNT(*) FROM rewind.notifications WHERE id=$($adminCreatedNotification.id))||'|'||(SELECT COUNT(*) FROM rewind.notifications WHERE id=$($adminCreatedNotificationForDelete.id));" 'admin notification delete persistence'

    $adminConversation = Invoke-Edge 'POST' '/api/conversations' 'actor-token' @{ userId = 1 }
    $adminConversationValue = $adminConversation.Content | ConvertFrom-Json
    $adminConversationMessage = Invoke-Edge 'POST' "/api/conversations/$($adminConversationValue.id)/messages" 'actor-token' @{ body = 'admin aggregate fixture' }
    $adminConversationExpectedMessages = Invoke-Postgres "SELECT COUNT(*) FROM rewind.messages WHERE conversation_id=$($adminConversationValue.id);" 'admin conversation aggregate expected count'
    $adminConversationExpectedLastMessageAt = Invoke-Postgres "SELECT MAX(created_at)::text FROM rewind.messages WHERE conversation_id=$($adminConversationValue.id);" 'admin conversation aggregate expected timestamp'
    $adminConversationsUnauthenticated = Invoke-Edge 'GET' '/api/admin/conversations' ''
    $adminConversationsForbidden = Invoke-Edge 'GET' '/api/admin/conversations' 'owner-token'
    $adminConversationListResponse = Invoke-Edge 'GET' '/api/admin/conversations?page=0&size=100' 'admin-token'
    $adminConversationPage = $adminConversationListResponse.Content | ConvertFrom-Json
    $adminConversationItem = $adminConversationPage.content | Where-Object id -eq $adminConversationValue.id | Select-Object -First 1
    $adminConversationDelete = Invoke-Edge 'DELETE' "/api/admin/conversations/$($adminConversationValue.id)" 'admin-token'
    $adminConversationRowCount = Invoke-Postgres "SELECT (SELECT COUNT(*) FROM rewind.conversations WHERE id=$($adminConversationValue.id))||'|'||(SELECT COUNT(*) FROM rewind.messages WHERE conversation_id=$($adminConversationValue.id));" 'admin conversation cascade delete'
    $adminCommunicationAudit = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action IN ('NOTIFICATION_CREATED','NOTIFICATION_MARKED_READ','NOTIFICATION_MARKED_UNREAD','NOTIFICATIONS_MARKED_READ','NOTIFICATIONS_BULK_DELETED','NOTIFICATION_DELETED','CONVERSATION_DELETED');" 'admin communication audit events'
    $adminCommunicationBulkAudit = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action='NOTIFICATIONS_BULK_DELETED' AND target_id IS NULL AND metadata='count=1;type=FOLLOW;read=true;recipientId=3';" 'admin bulk notification audit detail'
    if ($adminNotificationUnauthenticated.StatusCode -ne 401 -or $adminNotificationForbidden.StatusCode -ne 403 -or
        $adminNotificationFilteredResponse.StatusCode -ne 200 -or $adminNotificationFiltered.totalElements -ne 1 -or $adminNotificationFiltered.content[0].type -ne 'REVIEW_LIKED' -or
        $adminNotificationCreate.StatusCode -ne 200 -or $adminCreatedNotification.recipientId -ne 3 -or $adminCreatedNotification.actorId -ne 2 -or
        $adminNotificationRead.StatusCode -ne 200 -or -not ($adminNotificationRead.Content | ConvertFrom-Json).readAt -or
        $adminNotificationUnread.StatusCode -ne 200 -or ($adminNotificationUnread.Content | ConvertFrom-Json).readAt -ne $null -or
        $adminNotificationReadAll.StatusCode -ne 200 -or $adminReadAllResult.updated -ne 1 -or
        $adminNotificationBulkDelete.StatusCode -ne 200 -or $adminBulkDeleteResult.deleted -ne 1 -or
        $adminNotificationCreateForDelete.StatusCode -ne 200 -or $adminNotificationDelete.StatusCode -ne 200 -or
        $adminNotificationReadAt -ne 'true' -or $adminNotificationRows -ne '0|0' -or
        $adminConversation.StatusCode -ne 200 -or $adminConversationMessage.StatusCode -ne 200 -or
        $adminConversationsUnauthenticated.StatusCode -ne 401 -or $adminConversationsForbidden.StatusCode -ne 403 -or
        $adminConversationListResponse.StatusCode -ne 200 -or $adminConversationItem.messageCount -ne [int]$adminConversationExpectedMessages -or
        ([DateTimeOffset]$adminConversationItem.lastMessageAt).ToUniversalTime().ToString('o') -ne ([DateTimeOffset]$adminConversationExpectedLastMessageAt).ToUniversalTime().ToString('o') -or
        $adminConversationDelete.StatusCode -ne 200 -or $adminConversationRowCount -ne '0|0' -or
        $adminCommunicationAudit -ne '8' -or $adminCommunicationBulkAudit -ne '1') {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin communication flow failed: notificationFilter=$($adminNotificationFilteredResponse.Content); create=$($adminNotificationCreate.Content); read=$($adminNotificationRead.Content); unread=$($adminNotificationUnread.Content); readAll=$($adminNotificationReadAll.Content); bulkDelete=$($adminNotificationBulkDelete.Content); directDelete=$($adminNotificationDelete.StatusCode); notificationRows=$adminNotificationRows; conversation=$($adminConversation.Content); message=$($adminConversationMessage.Content); conversations=$($adminConversationListResponse.Content); conversationDelete=$($adminConversationDelete.StatusCode); cascade=$adminConversationRowCount; audit=$adminCommunicationAudit/$adminCommunicationBulkAudit`n$($edgeFailureLog -join "`n")"
    }

    $adminUsersUnauthenticated = Invoke-Edge 'GET' '/api/admin/users' ''
    $adminUsersForbidden = Invoke-Edge 'GET' '/api/admin/users' 'owner-token'
    $adminUserListResponse = Invoke-Edge 'GET' '/api/admin/users?q=REVIEW&page=0&size=2' 'admin-token'
    $adminUserList = $adminUserListResponse.Content | ConvertFrom-Json
    $adminUserDetail = Invoke-Edge 'GET' '/api/admin/users/1' 'admin-token'
    $adminUserOverviewResponse = Invoke-Edge 'GET' '/api/admin/users/1/overview' 'admin-token'
    $adminUserOverview = $adminUserOverviewResponse.Content | ConvertFrom-Json
    $adminUserExpectedStats = Invoke-Postgres @'
SELECT
 (SELECT COUNT(*) FROM rewind.list_items li JOIN rewind.lists l ON l.id=li.list_id WHERE l.user_id=1 AND l.list_type='WATCHED')
 || '|' || (SELECT COUNT(*) FROM rewind.reviews r WHERE r.user_id=1 AND r.is_hidden=FALSE)
 || '|' || (SELECT COUNT(*) FROM rewind.ratings r WHERE r.user_id=1)
 || '|' || (SELECT COUNT(*) FROM rewind.list_items li JOIN rewind.lists l ON l.id=li.list_id WHERE l.user_id=1 AND l.list_type='WATCHLIST')
 || '|' || (SELECT COUNT(*) FROM rewind.list_items li JOIN rewind.lists l ON l.id=li.list_id WHERE l.user_id=1 AND l.list_type='FAVORITES')
 || '|' || (SELECT COUNT(*) FROM rewind.comments c WHERE c.user_id=1)
 || '|' || (SELECT COUNT(*) FROM rewind.review_likes rl JOIN rewind.reviews r ON r.id=rl.review_id JOIN rewind.users liker ON liker.id=rl.user_id AND liker.is_active WHERE r.user_id=1 AND r.is_hidden=FALSE)
 || '|' || (SELECT COUNT(*) FROM rewind.lists l WHERE l.user_id=1 AND l.list_type='CUSTOM');
'@ 'admin user overview expected stats'
    $adminUserUpdate = Invoke-Edge 'PATCH' '/api/admin/users/1' 'admin-token' @{ displayName = 'Edited Owner'; avatarUrl = 'https://example.invalid/admin-user.png'; role = 'USER' }
    $adminUserInvalidRole = Invoke-Edge 'PATCH' '/api/admin/users/1' 'admin-token' @{ role = 'SUPERUSER' }
    $adminSelfDemotion = Invoke-Edge 'PATCH' '/api/admin/users/3' 'admin-token' @{ role = 'USER' }
    $adminUserDeactivate = Invoke-Edge 'POST' '/api/admin/users/1/deactivate' 'admin-token'
    $adminUserActivate = Invoke-Edge 'POST' '/api/admin/users/1/activate' 'admin-token'
    $adminUserHq = Invoke-Edge 'PUT' '/api/admin/users/1/hq' 'admin-token' @{ hq = $true }
    $adminUserMissing = Invoke-Edge 'GET' '/api/admin/users/999' 'admin-token'
    $adminUserPersistence = Invoke-Postgres "SELECT username||'|'||COALESCE(display_name,'NULL')||'|'||email||'|'||role||'|'||is_active::text||'|'||is_hq::text FROM rewind.users WHERE id=1;" 'admin user field persistence'
    $adminUserAudit = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND target_type='USER' AND target_id=1 AND action IN ('USER_UPDATED','USER_DEACTIVATED','USER_ACTIVATED','HQ_GRANTED');" 'admin user audit events'
    $adminUserHistoryAudit = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE target_type='USER' AND target_id=1;" 'admin user profile history'
    if ($adminUsersUnauthenticated.StatusCode -ne 401 -or $adminUsersForbidden.StatusCode -ne 403 -or
        $adminUserListResponse.StatusCode -ne 200 -or $adminUserList.totalElements -ne 3 -or $adminUserList.content.Count -ne 2 -or
        $adminUserDetail.StatusCode -ne 200 -or ($adminUserDetail.Content | ConvertFrom-Json).email -ne 'owner@example.invalid' -or
        $adminUserOverviewResponse.StatusCode -ne 200 -or
        "$($adminUserOverview.stats.watched)|$($adminUserOverview.stats.reviews)|$($adminUserOverview.stats.ratings)|$($adminUserOverview.stats.watchlist)|$($adminUserOverview.stats.favorites)|$($adminUserOverview.stats.comments)|$($adminUserOverview.stats.likesReceived)|$($adminUserOverview.stats.customLists)" -ne $adminUserExpectedStats -or
        $adminUserUpdate.StatusCode -ne 200 -or $adminUserInvalidRole.StatusCode -ne 400 -or $adminSelfDemotion.StatusCode -ne 400 -or
        $adminUserDeactivate.StatusCode -ne 200 -or $adminUserActivate.StatusCode -ne 200 -or
        $adminUserHq.StatusCode -ne 200 -or $adminUserMissing.StatusCode -ne 404 -or
        $adminUserPersistence -ne 'review-owner|Edited Owner|owner@example.invalid|USER|true|true' -or
        $adminUserAudit -ne '4' -or $adminUserHistoryAudit -ne '4' -or $adminUserOverview.adminHistory.Count -ne 0) {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin user flow failed: unauth=$($adminUsersUnauthenticated.StatusCode); regular=$($adminUsersForbidden.StatusCode); users=$($adminUserListResponse.Content); user=$($adminUserDetail.Content); overview=$($adminUserOverviewResponse.Content); expectedStats=$adminUserExpectedStats; update=$($adminUserUpdate.Content); invalidRole=$($adminUserInvalidRole.StatusCode); selfDemotion=$($adminSelfDemotion.StatusCode); active=$($adminUserDeactivate.StatusCode)/$($adminUserActivate.StatusCode); hq=$($adminUserHq.Content); missing=$($adminUserMissing.StatusCode); persistence=$adminUserPersistence; audit=$adminUserAudit/$adminUserHistoryAudit`n$($edgeFailureLog -join "`n")"
    }

    $adminListsUnauthenticated = Invoke-Edge 'GET' '/api/admin/lists' ''
    $adminListsForbidden = Invoke-Edge 'GET' '/api/admin/lists' 'owner-token'
    $adminListsResponse = Invoke-Edge 'GET' '/api/admin/lists?page=0&size=2' 'admin-token'
    $adminListsPage = $adminListsResponse.Content | ConvertFrom-Json
    $adminListHide = Invoke-Edge 'PUT' '/api/admin/lists/4/visibility?visible=false' 'admin-token'
    $adminListRepublish = Invoke-Edge 'PUT' '/api/admin/lists/4/visibility?visible=true' 'admin-token'
    $adminSystemListDelete = Invoke-Edge 'DELETE' '/api/admin/lists/1' 'admin-token'
    $adminCustomListDelete = Invoke-Edge 'DELETE' '/api/admin/lists/5' 'admin-token'
    $adminListDeleteState = Invoke-Postgres "SELECT (SELECT COUNT(*) FROM rewind.lists WHERE id=5)::text||'|'||(SELECT COUNT(*) FROM rewind.list_items WHERE list_id=5)::text||'|'||(SELECT COUNT(*) FROM rewind.lists WHERE id=1)::text;" 'admin list delete cascade and system guard'
    $adminListAudit = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND target_type='LIST' AND target_id IN (4,5) AND action IN ('LIST_PUBLISHED','LIST_HIDDEN','LIST_DELETED');" 'admin list audit events'
    if ($adminListsUnauthenticated.StatusCode -ne 401 -or $adminListsForbidden.StatusCode -ne 403 -or
        $adminListsResponse.StatusCode -ne 200 -or $adminListsPage.totalElements -ne $expectedAdminListCount -or $adminListsPage.content.Count -ne 2 -or
        $adminListHide.StatusCode -ne 200 -or ($adminListHide.Content | ConvertFrom-Json).isPublic -ne $false -or
        $adminListRepublish.StatusCode -ne 200 -or ($adminListRepublish.Content | ConvertFrom-Json).itemCount -ne 1 -or
        $adminSystemListDelete.StatusCode -ne 400 -or $adminCustomListDelete.StatusCode -ne 204 -or
        $adminListDeleteState -ne '0|0|1' -or $adminListAudit -ne '3') {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin list flow failed: unauth=$($adminListsUnauthenticated.StatusCode); regular=$($adminListsForbidden.StatusCode); list=$($adminListsResponse.Content); hide=$($adminListHide.Content); publish=$($adminListRepublish.Content); systemDelete=$($adminSystemListDelete.StatusCode); customDelete=$($adminCustomListDelete.StatusCode); rows=$adminListDeleteState; audit=$adminListAudit`n$($edgeFailureLog -join "`n")"
    }

    $adminMoviesUnauthenticated = Invoke-Edge 'GET' '/api/admin/movies' ''
    $adminMoviesForbidden = Invoke-Edge 'GET' '/api/admin/movies' 'owner-token'
    $adminTmdbQualityResponse = Invoke-Edge 'GET' '/api/admin/movies/tmdb-quality' 'admin-token'
    $adminTmdbQuality = $adminTmdbQualityResponse.Content | ConvertFrom-Json
    $adminTmdbExpected = Invoke-Postgres "SELECT COUNT(*)::text||'|'||COUNT(*) FILTER (WHERE tmdb_id IS NOT NULL)::text FROM rewind.movies;" 'admin TMDB quality totals'
    $adminMoviesPageResponse = Invoke-Edge 'GET' '/api/admin/movies?page=0&size=2' 'admin-token'
    $adminMoviesPage = $adminMoviesPageResponse.Content | ConvertFrom-Json
    $adminMovieInvalid = Invoke-Edge 'POST' '/api/admin/movies' 'admin-token' @{ title = ' ' }
    $adminMovieCreate = Invoke-Edge 'POST' '/api/admin/movies' 'admin-token' @{
        title = 'Edge Admin Fixture'; imdbId = 'tt9999001'; durationMinutes = 101; releaseDate = '2024-02-29';
        ageRating = 'PG-13'; rating = 8.5; shortPlot = 'Created in disposable rehearsal'; photoUrl = 'https://example.invalid/poster.jpg'
        published = $false
    }
    $adminMovie = $adminMovieCreate.Content | ConvertFrom-Json
    $draftDetailsResponse = Invoke-Edge 'GET' "/api/admin/movies/$($adminMovie.id)" 'admin-token'
    $draftDetails = $draftDetailsResponse.Content | ConvertFrom-Json
    $guestDraftDetails = Invoke-Edge 'GET' "/api/movies/$($adminMovie.id)/details" ''
    if ($adminMovieCreate.StatusCode -ne 200 -or $adminMovie.published -ne $false -or
        $draftDetailsResponse.StatusCode -ne 200 -or $draftDetails.id -ne $adminMovie.id -or
        $draftDetails.title -ne 'Edge Admin Fixture' -or $draftDetails.durationMinutes -ne 101 -or
        $null -eq $draftDetails.actors -or $draftDetails.actors.Count -ne 0 -or
        $null -eq $draftDetails.writers -or $draftDetails.writers.Count -ne 0 -or
        $guestDraftDetails.StatusCode -ne 404) {
        throw "Draft details visibility or empty credits changed: admin=$($draftDetailsResponse.Content); public=$($guestDraftDetails.StatusCode)"
    }
    $adminMovieSearchResponse = Invoke-Edge 'GET' '/api/admin/movies?q=Edge%20Admin%20Fixture&page=0&size=10' 'admin-token'
    $adminMovieSearch = $adminMovieSearchResponse.Content | ConvertFrom-Json
    $adminMovieInvalidUpdate = Invoke-Edge 'PUT' "/api/admin/movies/$($adminMovie.id)" 'admin-token' @{ trailerUrl = 'javascript:alert(1)' }
    $adminMovieUpdate = Invoke-Edge 'PUT' "/api/admin/movies/$($adminMovie.id)" 'admin-token' @{ title = 'Updated Edge Admin Fixture'; rating = 9.1; published = $true; role = 'ADMIN' }
    $guestPublishedDetails = Invoke-Edge 'GET' "/api/movies/$($adminMovie.id)/details" ''
    if ($guestPublishedDetails.StatusCode -ne 200 -or ($guestPublishedDetails.Content | ConvertFrom-Json).title -ne 'Updated Edge Admin Fixture') {
        throw "Published movie details missing after publish: update=$($adminMovieUpdate.Content); public=$($guestPublishedDetails.StatusCode)"
    }
    $adminMovieDelete = Invoke-Edge 'DELETE' "/api/admin/movies/$($adminMovie.id)" 'admin-token'
    $adminMovieDeleteAgain = Invoke-Edge 'DELETE' "/api/admin/movies/$($adminMovie.id)" 'admin-token'
    $adminMovieCount = Invoke-Postgres 'SELECT COUNT(*) FROM rewind.movies;' 'admin movie CRUD leaves seeded catalog count intact'
    if ($adminMoviesUnauthenticated.StatusCode -ne 401 -or $adminMoviesForbidden.StatusCode -ne 403 -or
        $adminTmdbQualityResponse.StatusCode -ne 200 -or "$($adminTmdbQuality.totalMovies)|$($adminTmdbQuality.tmdbLinkedMovies)" -ne $adminTmdbExpected -or
        $adminMoviesPageResponse.StatusCode -ne 200 -or $adminMoviesPage.totalElements -ne 50 -or $adminMoviesPage.content.Count -ne 2 -or
        $adminMovieInvalid.StatusCode -ne 400 -or $adminMovieCreate.StatusCode -ne 200 -or $adminMovie.title -ne 'Edge Admin Fixture' -or $adminMovie.tmdbId -ne $null -or
        $adminMovieSearchResponse.StatusCode -ne 200 -or $adminMovieSearch.totalElements -ne 1 -or
        $adminMovieInvalidUpdate.StatusCode -ne 400 -or $adminMovieUpdate.StatusCode -ne 200 -or ($adminMovieUpdate.Content | ConvertFrom-Json).title -ne 'Updated Edge Admin Fixture' -or
        $adminMovieDelete.StatusCode -ne 204 -or $adminMovieDeleteAgain.StatusCode -ne 404 -or $adminMovieCount -ne '50') {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin movie CRUD flow failed: auth=$($adminMoviesUnauthenticated.StatusCode)/$($adminMoviesForbidden.StatusCode); page=$($adminMoviesPageResponse.Content); invalid=$($adminMovieInvalid.StatusCode); create=$($adminMovieCreate.Content); search=$($adminMovieSearchResponse.Content); badUpdate=$($adminMovieInvalidUpdate.StatusCode); update=$($adminMovieUpdate.Content); delete=$($adminMovieDelete.StatusCode)/$($adminMovieDeleteAgain.StatusCode); count=$adminMovieCount`n$($edgeFailureLog -join "`n")"
    }

    $tmdbImportOneResponse = Invoke-Edge 'POST' '/api/admin/movies/tmdb-import' 'admin-token' @{ tmdbIds = @(900001) }
    $tmdbImportOne = $tmdbImportOneResponse.Content | ConvertFrom-Json
    $tmdbImportTwoResponse = Invoke-Edge 'POST' '/api/admin/movies/tmdb-import' 'admin-token' @{ tmdbIds = @(900002) }
    $tmdbImportTwo = $tmdbImportTwoResponse.Content | ConvertFrom-Json
    $tmdbSyncResponse = Invoke-Edge 'POST' "/api/admin/movies/$($tmdbImportTwo.items[0].movieId)/tmdb-sync" 'admin-token' @{ tmdbId = 900002; syncSimilar = $true }
    $tmdbSync = $tmdbSyncResponse.Content | ConvertFrom-Json
    $tmdbDiscoverResponse = Invoke-Edge 'POST' '/api/admin/movies/tmdb-import/discover' 'admin-token' @{ page = 1; year = 2024; genreId = 880001; minRating = 6.5; limit = 2 }
    $tmdbDiscover = $tmdbDiscoverResponse.Content | ConvertFrom-Json
    $tmdbPersisted = Invoke-Postgres "SELECT (SELECT COUNT(*) FROM rewind.movie_genres mg JOIN rewind.movies m ON m.id=mg.movie_id WHERE m.tmdb_id=900002)::text||'|'||(SELECT COUNT(*) FROM rewind.movie_actors ma JOIN rewind.movies m ON m.id=ma.movie_id WHERE m.tmdb_id=900002)::text||'|'||(SELECT COUNT(*) FROM rewind.movie_directors md JOIN rewind.movies m ON m.id=md.movie_id WHERE m.tmdb_id=900002)::text||'|'||(SELECT COUNT(*) FROM rewind.movie_producers mp JOIN rewind.movies m ON m.id=mp.movie_id WHERE m.tmdb_id=900002)::text||'|'||(SELECT COUNT(*) FROM rewind.external_ratings er JOIN rewind.movies m ON m.id=er.movie_id WHERE m.tmdb_id=900002 AND er.source='TMDB')::text||'|'||(SELECT COUNT(*) FROM rewind.similar_movies sm JOIN rewind.movies m ON m.id=sm.movie_id WHERE m.tmdb_id=900002)::text" 'TMDB sync relation persistence'
    $tmdbCreatedOneId = [int]$tmdbImportOne.items[0].movieId
    $tmdbCreatedTwoId = [int]$tmdbImportTwo.items[0].movieId
    $tmdbCreatedThreeId = [int]$tmdbDiscover.imports.items[0].movieId
    $tmdbDeleteOne = Invoke-Edge 'DELETE' "/api/admin/movies/$tmdbCreatedOneId" 'admin-token'
    $tmdbDeleteTwo = Invoke-Edge 'DELETE' "/api/admin/movies/$tmdbCreatedTwoId" 'admin-token'
    $tmdbDeleteThree = Invoke-Edge 'DELETE' "/api/admin/movies/$tmdbCreatedThreeId" 'admin-token'
    $tmdbMovieCountAfterCleanup = Invoke-Postgres 'SELECT COUNT(*) FROM rewind.movies;' 'TMDB fixture cleanup'
    if ($tmdbImportOneResponse.StatusCode -ne 200 -or $tmdbImportOne.items[0].status -ne 'IMPORTED' -or
        $tmdbImportTwoResponse.StatusCode -ne 200 -or $tmdbImportTwo.items[0].status -ne 'IMPORTED' -or
        $tmdbSyncResponse.StatusCode -ne 200 -or $tmdbSync.tmdbId -ne 900002 -or $tmdbSync.actorsUpdated -ne 1 -or
        $tmdbDiscoverResponse.StatusCode -ne 200 -or $tmdbDiscover.discovered -ne 1 -or $tmdbDiscover.imports.succeeded -ne 1 -or
        $tmdbPersisted -ne '1|1|1|1|1|1' -or $tmdbDeleteOne.StatusCode -ne 204 -or $tmdbDeleteTwo.StatusCode -ne 204 -or
        $tmdbDeleteThree.StatusCode -ne 204 -or $tmdbMovieCountAfterCleanup -ne '50') {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "TMDB integration failed: import=$($tmdbImportOneResponse.StatusCode)/$($tmdbImportOneResponse.Content); second=$($tmdbImportTwoResponse.StatusCode)/$($tmdbImportTwoResponse.Content); sync=$($tmdbSyncResponse.StatusCode)/$($tmdbSyncResponse.Content); discover=$($tmdbDiscoverResponse.StatusCode)/$($tmdbDiscoverResponse.Content); links=$tmdbPersisted; cleanup=$tmdbMovieCountAfterCleanup`n$($edgeFailureLog -join "`n")"
    }

    $dashboardAdmin = Invoke-Edge 'GET' '/api/admin/dashboard' 'admin-token'
    $dashboardRegular = Invoke-Edge 'GET' '/api/admin/dashboard' 'owner-token'
    $dashboardUnauthenticated = Invoke-Edge 'GET' '/api/admin/dashboard' ''
    $dashboardActual = $dashboardAdmin.Content | ConvertFrom-Json
    $dashboardExpected = Invoke-Postgres "SELECT (SELECT COUNT(*) FROM rewind.users)::text||'|'||(SELECT COUNT(*) FROM rewind.users WHERE is_active)::text||'|'||(SELECT COUNT(*) FROM rewind.users WHERE is_hq)::text||'|'||(SELECT COUNT(*) FROM rewind.movies)::text||'|'||(SELECT COUNT(*) FROM rewind.reviews)::text||'|'||(SELECT COUNT(*) FROM rewind.reviews WHERE is_hidden)::text;" 'admin dashboard expected counts'
    $dashboardObserved = "$($dashboardActual.users)|$($dashboardActual.activeUsers)|$($dashboardActual.hqUsers)|$($dashboardActual.movies)|$($dashboardActual.reviews)|$($dashboardActual.hiddenReviews)"
    $adminSettingsInitial = Invoke-Edge 'GET' '/api/admin/settings' 'admin-token'
    $adminSettingsList = $adminSettingsInitial.Content | ConvertFrom-Json
    $adminSiteTimezoneUpdate = Invoke-Edge 'PUT' '/api/admin/settings/site_timezone' 'admin-token' @{ value = 'Europe/London' }
    $adminSiteFontInvalid = Invoke-Edge 'PUT' '/api/admin/settings/site_font' 'admin-token' @{ value = 'remote-font' }
    $adminBackupFrequencyInvalid = Invoke-Edge 'PUT' '/api/admin/settings/backup_frequency' 'admin-token' @{ value = 'monthly' }
    $adminBackupFrequencyUpdate = Invoke-Edge 'PUT' '/api/admin/settings/backup_frequency' 'admin-token' @{ value = 'weekly' }
    $themeColorsJson = '{"teal":"#5A8A91","stone":"#938D7D","amber":"#D69251","background":"#000000","surface":"#FFFFFF"}'
    $adminThemeColorsUpdate = Invoke-Edge 'PUT' '/api/admin/settings/theme_colors' 'admin-token' @{ value = $themeColorsJson }
    $adminThemeColorsInvalid = Invoke-Edge 'PUT' '/api/admin/settings/theme_colors' 'admin-token' @{ value = '{"teal":"#000000"}' }
    $adminSettingInvalid = Invoke-Edge 'PUT' '/api/admin/settings/maintenance_mode' 'admin-token' @{ value = 'sometimes' }
    $adminSettingUpdate = Invoke-Edge 'PUT' '/api/admin/settings/default_locale' 'admin-token' @{ value = 'en' }
    $adminSettingAfter = Invoke-Edge 'GET' '/api/admin/settings' 'admin-token'
    $publicSiteConfig = Invoke-Edge 'GET' '/api/site/config' ''
    $publicSiteConfigBody = $publicSiteConfig.Content | ConvertFrom-Json
    $publicSettingRowsOutput = Invoke-Postgres "BEGIN; SET LOCAL ROLE rewind_edge_test; SELECT COUNT(*) FROM rewind.site_settings; ROLLBACK;" 'public site settings row policy'
    $publicSettingRows = @($publicSettingRowsOutput -split "`r?`n" | Where-Object { $_ -match '^\d+$' } | Select-Object -Last 1)[0]
    $privatePolicyRowsOutput = Invoke-Postgres "BEGIN; SET LOCAL ROLE rewind_edge_test; SELECT COUNT(*) FROM rewind.site_settings WHERE setting_key IN ('backup_frequency','publication_policy','monthly_review_limit','monthly_list_limit','content_character_limit','catalog_refresh_frequency'); ROLLBACK;" 'private policy settings row policy'
    $privatePolicyRows = @($privatePolicyRowsOutput -split "`r?`n" | Where-Object { $_ -match '^\d+$' } | Select-Object -Last 1)[0]
    $internalPolicyRowsOutput = Invoke-Postgres "BEGIN; SET LOCAL ROLE rewind_edge_app; SELECT set_config('rewind.internal_site_policy_read','true',true); SELECT COUNT(*) FROM rewind.site_settings WHERE setting_key IN ('publication_policy','monthly_review_limit','monthly_list_limit','content_character_limit','catalog_refresh_frequency'); ROLLBACK;" 'transaction-local internal policy settings row policy'
    $internalPolicyRows = @($internalPolicyRowsOutput -split "`r?`n" | Where-Object { $_ -match '^\d+$' } | Select-Object -Last 1)[0]
    $readerSettingsPrivilege = Invoke-Postgres "SELECT has_table_privilege('rewind_edge_reader','rewind.site_settings','SELECT')::text;" 'catalog reader settings table privilege'
    $adminSettingsForbidden = Invoke-Edge 'GET' '/api/admin/settings' 'owner-token'
    $adminSettingsUnauthenticated = Invoke-Edge 'GET' '/api/admin/settings' ''
    $adminAuditResponse = Invoke-Edge 'GET' '/api/admin/audit-logs?page=0&size=10' 'admin-token'
    $adminAuditPage = $adminAuditResponse.Content | ConvertFrom-Json
    $adminSettingAudit = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action='SITE_SETTING_UPDATED' AND target_type='SITE_SETTING' AND metadata='default_locale';" 'site setting audit event'
    $adminThemeColorsAudit = Invoke-Postgres "SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action='SITE_SETTING_UPDATED' AND target_type='SITE_SETTING' AND metadata='theme_colors';" 'theme color audit event'
    if ($dashboardAdmin.StatusCode -ne 200 -or $dashboardObserved -ne $dashboardExpected -or $dashboardRegular.StatusCode -ne 403 -or $dashboardUnauthenticated.StatusCode -ne 401 -or
        $adminSettingsInitial.StatusCode -ne 200 -or $adminSettingsList.Count -ne 14 -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'default_locale' -and $_.value -eq 'uk' }) -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'backup_frequency' -and $_.value -eq 'daily' }) -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'site_timezone' -and $_.value -eq 'Europe/Kyiv' }) -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'site_font' -and $_.value -eq 'sf-pro-display' }) -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'site_logo_url' -and $_.value -eq '' }) -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'publication_policy' -and $_.value -eq 'automatic' }) -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'monthly_review_limit' -and $_.value -eq '999' }) -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'monthly_list_limit' -and $_.value -eq '999' }) -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'content_character_limit' -and $_.value -eq '999' }) -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'catalog_refresh_frequency' -and $_.value -eq 'daily' }) -or
        $adminSiteTimezoneUpdate.StatusCode -ne 200 -or $adminSiteFontInvalid.StatusCode -ne 400 -or
        -not ($adminSettingsList | Where-Object { $_.key -eq 'theme_colors' -and $_.value -match '"teal":"#5A8A90"' }) -or
        $adminBackupFrequencyInvalid.StatusCode -ne 400 -or $adminBackupFrequencyUpdate.StatusCode -ne 200 -or
        -not ($adminSettingAfter.Content | ConvertFrom-Json | Where-Object { $_.key -eq 'backup_frequency' -and $_.value -eq 'weekly' }) -or
        -not ($adminSettingAfter.Content | ConvertFrom-Json | Where-Object { $_.key -eq 'theme_colors' -and $_.value -eq $themeColorsJson }) -or
        $adminThemeColorsUpdate.StatusCode -ne 200 -or ($adminThemeColorsUpdate.Content | ConvertFrom-Json).value -ne $themeColorsJson -or
        $adminThemeColorsInvalid.StatusCode -ne 400 -or
        $adminSettingInvalid.StatusCode -ne 400 -or $adminSettingUpdate.StatusCode -ne 200 -or ($adminSettingUpdate.Content | ConvertFrom-Json).updatedBy -ne 3 -or
        $publicSiteConfig.StatusCode -ne 200 -or $publicSiteConfigBody.defaultLocale -ne 'en' -or
        $publicSiteConfigBody.siteTimezone -ne 'Europe/London' -or $publicSiteConfigBody.siteFont -ne 'sf-pro-display' -or
        $publicSiteConfigBody.themeColors.teal -ne '#5A8A91' -or $publicSiteConfigBody.themeColors.surface -ne '#FFFFFF' -or
        $null -ne $publicSiteConfigBody.PSObject.Properties['backupFrequency'] -or $publicSettingRows -ne '8' -or
        $privatePolicyRows -ne '0' -or $internalPolicyRows -ne '5' -or $readerSettingsPrivilege -ne 'false' -or
        $adminSettingsForbidden.StatusCode -ne 403 -or $adminSettingsUnauthenticated.StatusCode -ne 401 -or
        $adminAuditResponse.StatusCode -ne 200 -or $adminAuditPage.content[0].metadata -ne 'default_locale' -or $adminSettingAudit -ne '1' -or $adminThemeColorsAudit -ne '1' -or
        -not ($adminSettingAfter.Content | ConvertFrom-Json | Where-Object { $_.key -eq 'default_locale' -and $_.value -eq 'en' })) {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin dashboard/settings/audit/public site config flow failed: dashboard=$dashboardObserved/$dashboardExpected; auth=$($dashboardUnauthenticated.StatusCode)/$($dashboardRegular.StatusCode); settings=$($adminSettingsInitial.Content); policyUpdate=$($adminSiteTimezoneUpdate.Content); invalid=$($adminSiteFontInvalid.StatusCode)/$($adminSettingInvalid.StatusCode); update=$($adminSettingUpdate.Content); publicConfig=$($publicSiteConfig.Content); publicRows=$publicSettingRows; privateRows=$privatePolicyRows; internalRows=$internalPolicyRows; readerPrivilege=$readerSettingsPrivilege; settingsAuth=$($adminSettingsUnauthenticated.StatusCode)/$($adminSettingsForbidden.StatusCode); audit=$($adminAuditResponse.Content); auditRows=$adminSettingAudit/$adminThemeColorsAudit`n$($edgeFailureLog -join "`n")"
    }
    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='uk', updated_by=NULL WHERE setting_key='default_locale';" 'reset test locale setting' | Out-Null
    Invoke-Postgres "UPDATE rewind.site_settings SET setting_value='Europe/Kyiv', updated_by=NULL WHERE setting_key='site_timezone';" 'reset test site timezone' | Out-Null

    Invoke-Postgres @'
INSERT INTO rewind.users(username,email,password_hash,supabase_user_id)
VALUES ('review-delete','delete@example.invalid','!supabase-managed!','44444444-4444-4444-8444-444444444444');
INSERT INTO rewind.ratings(user_id,movie_id,rating)
SELECT id,5,4 FROM rewind.users WHERE supabase_user_id='44444444-4444-4444-8444-444444444444';
INSERT INTO rewind.reviews(user_id,movie_id,content,rating)
SELECT id,5,'Disposable account deletion review',4 FROM rewind.users WHERE supabase_user_id='44444444-4444-4444-8444-444444444444';
INSERT INTO rewind.lists(user_id,name,list_type,is_public)
SELECT id,'Disposable deletion list','CUSTOM',FALSE FROM rewind.users WHERE supabase_user_id='44444444-4444-4444-8444-444444444444';
INSERT INTO rewind.list_items(list_id,movie_id,position)
SELECT l.id,5,1 FROM rewind.lists l JOIN rewind.users u ON u.id=l.user_id
WHERE u.supabase_user_id='44444444-4444-4444-8444-444444444444' AND l.name='Disposable deletion list';
'@ 'account deletion fixture with owned data' | Out-Null
    $deleteWrongPassword = Invoke-Edge 'DELETE' '/api/profile/me' 'delete-token' @{ currentPassword = 'incorrect-password' }
    $deleteProfileResponse = Invoke-Edge 'DELETE' '/api/profile/me' 'delete-token' @{ currentPassword = 'delete-current-password' }
    $deleteIdentityCleanup = Invoke-Postgres @'
SELECT (SELECT COUNT(*) FROM rewind.users WHERE supabase_user_id='44444444-4444-4444-8444-444444444444')::text
  || '|' || (SELECT COUNT(*) FROM rewind.supabase_identity_deletion_outbox WHERE supabase_user_id='44444444-4444-4444-8444-444444444444')::text
  || '|' || (SELECT COUNT(*) FROM rewind.ratings r JOIN rewind.users u ON u.id=r.user_id WHERE u.supabase_user_id='44444444-4444-4444-8444-444444444444')::text
  || '|' || (SELECT COUNT(*) FROM rewind.reviews r JOIN rewind.users u ON u.id=r.user_id WHERE u.supabase_user_id='44444444-4444-4444-8444-444444444444')::text
  || '|' || (SELECT COUNT(*) FROM rewind.lists l JOIN rewind.users u ON u.id=l.user_id WHERE u.supabase_user_id='44444444-4444-4444-8444-444444444444')::text
  || '|' || (SELECT COUNT(*) FROM rewind.list_items i JOIN rewind.lists l ON l.id=i.list_id JOIN rewind.users u ON u.id=l.user_id WHERE u.supabase_user_id='44444444-4444-4444-8444-444444444444');
'@ 'account deletion identity, outbox, and owned-data cleanup'
    if ($deleteWrongPassword.StatusCode -ne 400 -or $deleteProfileResponse.StatusCode -ne 204 -or $deleteIdentityCleanup -ne '0|0|0|0|0|0') {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Account deletion/password confirmation/outbox cleanup failed: wrong=$($deleteWrongPassword.StatusCode); delete=$($deleteProfileResponse.StatusCode); db=$deleteIdentityCleanup`n$($edgeFailureLog -join "`n")"
    }

    Invoke-Postgres "UPDATE rewind.users SET is_active=FALSE WHERE id=1;" 'deactivate disposable owner for auth guard' | Out-Null
    $inactiveAccount = Invoke-Edge 'GET' '/api/users/me' 'owner-token'
    Invoke-Postgres "UPDATE rewind.users SET is_active=TRUE WHERE id=1;" 'restore disposable owner after auth guard' | Out-Null
    if ($inactiveAccount.StatusCode -ne 403) {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Inactive linked profile was not denied by GET /api/users/me: status=$($inactiveAccount.StatusCode); body=$($inactiveAccount.Content)`n$($edgeFailureLog -join "`n")"
    }

    $announcementAudience = Invoke-Edge 'GET' '/api/admin/announcements/audience-count' 'admin-token'
    $announcementAudienceForbidden = Invoke-Edge 'GET' '/api/admin/announcements/audience-count' 'owner-token'
    $announcementSendForbidden = Invoke-Edge 'POST' '/api/admin/announcements' 'owner-token' @{
        kind = 'FEATURES'; idempotencyKey = [guid]::NewGuid().ToString();
        titleUk = 'Test UK'; bodyUk = 'Test UK body'; titleEn = 'Test EN'; bodyEn = 'Test EN body'
    }
    Invoke-Postgres "UPDATE rewind.users SET is_active=FALSE WHERE id=1;" 'deactivate a disposable announcement recipient' | Out-Null
    try {
        $announcementActiveAudience = Invoke-Edge 'GET' '/api/admin/announcements/audience-count' 'admin-token'
        $announcementKey = [guid]::NewGuid().ToString()
        $announcementBody = @{
            kind = 'FEATURES'; idempotencyKey = $announcementKey;
            titleUk = 'Nova funktsiia'; bodyUk = 'Izolovana perevirka';
            titleEn = 'New feature'; bodyEn = 'Isolated integration check'
        }
        $announcementSentResponse = Invoke-Edge 'POST' '/api/admin/announcements' 'admin-token' $announcementBody
        $announcementSent = $announcementSentResponse.Content | ConvertFrom-Json
        $announcementRetryResponse = Invoke-Edge 'POST' '/api/admin/announcements' 'admin-token' $announcementBody
        $announcementRetry = $announcementRetryResponse.Content | ConvertFrom-Json
        $announcementConflictBody = $announcementBody.Clone()
        $announcementConflictBody.titleEn = 'Different copy'
        $announcementConflict = Invoke-Edge 'POST' '/api/admin/announcements' 'admin-token' $announcementConflictBody
        $announcementInboxResponse = Invoke-Edge 'GET' '/api/notifications?page=0&size=10' 'actor-token'
        $announcementInbox = $announcementInboxResponse.Content | ConvertFrom-Json
        $announcementDeliveryState = Invoke-Postgres @"
SELECT (SELECT COUNT(*) FROM rewind.announcement_campaigns WHERE id=$($announcementSent.campaignId))::text
 || '|' || (SELECT COUNT(*) FROM rewind.notifications WHERE campaign_id=$($announcementSent.campaignId) AND notification_type='ANNOUNCEMENT')::text
 || '|' || (SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action='ANNOUNCEMENT_SENT' AND target_id=$($announcementSent.campaignId) AND metadata='kind=FEATURES;recipients=2')::text;
"@ 'announcement campaign, exactly-once delivery, and audit persistence'
    } finally {
        Invoke-Postgres "UPDATE rewind.users SET is_active=TRUE WHERE id=1;" 'restore disposable announcement recipient' | Out-Null
    }
    if ($announcementAudience.StatusCode -ne 200 -or ($announcementAudience.Content | ConvertFrom-Json).count -ne 3 -or
        $announcementAudienceForbidden.StatusCode -ne 403 -or $announcementSendForbidden.StatusCode -ne 403 -or
        $announcementActiveAudience.StatusCode -ne 200 -or ($announcementActiveAudience.Content | ConvertFrom-Json).count -ne 2 -or
        $announcementSentResponse.StatusCode -ne 200 -or $announcementSent.deliveredCount -ne 2 -or
        $announcementRetryResponse.StatusCode -ne 200 -or $announcementRetry.campaignId -ne $announcementSent.campaignId -or
        $announcementRetry.deliveredCount -ne 2 -or $announcementConflict.StatusCode -ne 409 -or
        $announcementInboxResponse.StatusCode -ne 200 -or
        -not ($announcementInbox.content | Where-Object { $_.type -eq 'ANNOUNCEMENT' -and $_.announcement.titleUk -eq 'Nova funktsiia' -and $_.announcement.bodyEn -eq 'Isolated integration check' }) -or
        $announcementDeliveryState -ne '1|2|1') {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin announcement isolated flow failed: audience=$($announcementAudience.Content)/$($announcementActiveAudience.Content); forbidden=$($announcementAudienceForbidden.StatusCode)/$($announcementSendForbidden.StatusCode); send=$($announcementSentResponse.Content); retry=$($announcementRetryResponse.Content); conflict=$($announcementConflict.StatusCode); inbox=$($announcementInboxResponse.Content); persisted=$announcementDeliveryState`n$($edgeFailureLog -join "`n")"
    }
    Write-Output 'Isolated admin announcement audience, active-user targeting, role denial, transactional delivery, idempotent retry, conflict protection, localized inbox, and audit checks passed.'

    $targetedNoticeKey = [guid]::NewGuid().ToString()
    $targetedNoticeBody = @{
        reason = 'COMPLAINT'; idempotencyKey = $targetedNoticeKey;
        titleUk = 'Зауваження'; bodyUk = 'Перевір текст у відгуку.';
        titleEn = 'A note'; bodyEn = 'Please review your entry.'
    }
    $targetedNoticeDenied = Invoke-Edge 'POST' '/api/admin/users/1/notice' 'owner-token' $targetedNoticeBody
    $targetedNoticeResponse = Invoke-Edge 'POST' '/api/admin/users/1/notice' 'admin-token' $targetedNoticeBody
    $targetedNotice = $targetedNoticeResponse.Content | ConvertFrom-Json
    $targetedNoticeRetryResponse = Invoke-Edge 'POST' '/api/admin/users/1/notice' 'admin-token' $targetedNoticeBody
    $targetedNoticeRetry = $targetedNoticeRetryResponse.Content | ConvertFrom-Json
    $targetedNoticeConflictBody = $targetedNoticeBody.Clone()
    $targetedNoticeConflictBody.bodyEn = 'Changed copy'
    $targetedNoticeConflict = Invoke-Edge 'POST' '/api/admin/users/1/notice' 'admin-token' $targetedNoticeConflictBody
    Invoke-Postgres "UPDATE rewind.users SET is_active=FALSE WHERE id=2;" 'deactivate isolated targeted-notice recipient' | Out-Null
    try {
        $inactiveTargetedNotice = Invoke-Edge 'POST' '/api/admin/users/2/notice' 'admin-token' @{
            reason = 'BLOCKING'; idempotencyKey = [guid]::NewGuid().ToString();
            titleUk = 'Доступ обмежено'; bodyUk = 'Звернись до підтримки.';
            titleEn = 'Access limited'; bodyEn = 'Contact support.'
        }
    } finally {
        Invoke-Postgres "UPDATE rewind.users SET is_active=TRUE WHERE id=2;" 'restore isolated targeted-notice recipient' | Out-Null
    }
    $targetedNoticeState = Invoke-Postgres @"
SELECT (SELECT COUNT(*) FROM rewind.announcement_campaigns WHERE created_by=3 AND idempotency_key='$targetedNoticeKey'::uuid AND campaign_kind='COMPLAINT')::text
 || '|' || (SELECT COUNT(*) FROM rewind.notifications n JOIN rewind.announcement_campaigns c ON c.id=n.campaign_id WHERE c.idempotency_key='$targetedNoticeKey'::uuid AND n.recipient_id=1 AND n.notification_type='ANNOUNCEMENT')::text
 || '|' || (SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action='USER_NOTICE_SENT' AND target_type='USER' AND target_id=1)::text;
"@ 'targeted notice idempotency, recipient scope, and audit persistence'
    if ($targetedNoticeDenied.StatusCode -ne 403 -or $targetedNoticeResponse.StatusCode -ne 200 -or
        $targetedNoticeRetryResponse.StatusCode -ne 200 -or $targetedNotice.notificationId -ne $targetedNoticeRetry.notificationId -or
        $targetedNotice.recipientId -ne 1 -or $targetedNoticeConflict.StatusCode -ne 409 -or
        $inactiveTargetedNotice.StatusCode -ne 409 -or $targetedNoticeState -ne '1|1|1') {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin targeted notice flow failed: denied=$($targetedNoticeDenied.StatusCode); send=$($targetedNoticeResponse.Content); retry=$($targetedNoticeRetryResponse.Content); conflict=$($targetedNoticeConflict.StatusCode); inactive=$($inactiveTargetedNotice.StatusCode); persisted=$targetedNoticeState`n$($edgeFailureLog -join "`n")"
    }
    Write-Output 'Admin targeted bilingual notice, admin-only authorization, active-recipient guard, exact single-recipient delivery, idempotent retry, conflict protection, and audit checks passed.'

    $adminSelfDelete = Invoke-Edge 'DELETE' '/api/admin/users/3' 'admin-token'
    $adminDeleteMissing = Invoke-Edge 'DELETE' '/api/admin/users/999' 'admin-token'
    $adminDeleteTarget = Invoke-Edge 'DELETE' '/api/admin/users/2' 'admin-token'
    $adminDeleteState = Invoke-Postgres @'
SELECT (SELECT COUNT(*) FROM rewind.users WHERE id=2)::text
 || '|' || (SELECT COUNT(*) FROM rewind.supabase_identity_deletion_outbox WHERE supabase_user_id='22222222-2222-4222-8222-222222222222')::text
 || '|' || (SELECT COUNT(*) FROM rewind.admin_audit_logs WHERE admin_id=3 AND action='USER_DELETED' AND target_type='USER' AND target_id=2)::text;
'@ 'admin profile deletion, durable Auth cleanup queue, and audit persistence'
    if ($adminSelfDelete.StatusCode -ne 400 -or $adminDeleteMissing.StatusCode -ne 404 -or
        $adminDeleteTarget.StatusCode -ne 204 -or $adminDeleteState -ne '0|1|1') {
        $edgeFailureLog = docker logs $functionName 2>&1
        throw "Admin user deletion flow failed: self=$($adminSelfDelete.StatusCode)/$($adminSelfDelete.Content); missing=$($adminDeleteMissing.StatusCode); target=$($adminDeleteTarget.StatusCode); persisted=$adminDeleteState`n$($edgeFailureLog -join "`n")"
    }
    Write-Output 'Admin user deletion self-protection, missing-user response, profile cascade, queued hosted Auth cleanup, and audit checks passed.'

    Write-Output 'Local Deno Edge API completed global search, confirmed-password account deletion/outbox cleanup, inactive-account rejection, admin dashboard/settings/audit/lists/users/movies/TMDB sync-import-discovery, announcements, communication and review/comment moderation, admin journal, public journal, newsletter, review, social profile, notifications, conversations, messages, follow/block, activity, likes/comments, ownership, and public-user HTTP flows against PostgreSQL 17 with local Auth/TMDB mocks.'

    $publicBoundary = Invoke-Postgres @'
SELECT has_schema_privilege('anon','rewind','USAGE')
  || '|' || has_table_privilege('anon','rewind.reviews','SELECT')
  || '|' || has_schema_privilege('authenticated','rewind','USAGE')
  || '|' || has_table_privilege('authenticated','rewind.comments','INSERT');
'@ 'Supabase Data API boundary check'
    if ($publicBoundary -ne 'false|false|false|false') {
        throw "Browser Data API roles unexpectedly access private review tables: $publicBoundary"
    }

    Write-Output 'Supabase catalogue, profile, review, social, notification, message, journal, and newsletter migrations applied on disposable PostgreSQL 17.'
    Write-Output 'Owner isolation, hidden rows, public profile/journal reads, newsletter subscription ownership, social links, follow notification preferences/idempotency, notification recipient scope, private conversations, message read receipts, bidirectional block cleanup, likes, TMDB genre/cast/crew/rating/similar persistence and cleanup, and Data API denial passed.'
} finally {
    if ($startedFunction) { docker rm -f $functionName *> $null }
    if ($startedAuthMock) { docker rm -f $authMockName *> $null }
    if ($startedPostgres) { docker rm -f $postgresName *> $null }
    if ($createdNetwork) { docker network rm $networkName *> $null }
    if (Test-Path -LiteralPath $authMockPath) { Remove-Item -LiteralPath $authMockPath -Force }
}
