param([switch]$MeasureCatalogLoad)

$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$baselinePath = Join-Path $repoRoot 'supabase/migrations/20261104182022_rewind_public_movie_catalog.sql'
$catalogSeedPath = Join-Path $repoRoot 'supabase/migrations/20261104182045_rewind_public_movie_catalog_seed.sql'
$metadataPath = Join-Path $repoRoot 'supabase/migrations/20261104190525_public_movie_metadata.sql'
$metadataSeedPath = Join-Path $repoRoot 'supabase/migrations/20261104190729_public_movie_metadata_seed.sql'
$rlsPath = Join-Path $repoRoot 'supabase/migrations/20261104192953_rls_public_catalog_edge_reader.sql'
$directorIndexPath = Join-Path $repoRoot 'supabase/migrations/20261104203146_index_movie_directors_director_id.sql'
$privateUserDataPath = Join-Path $repoRoot 'supabase/migrations/20261104221452_auth_user_private_data.sql'
$privateUserIndexesPath = Join-Path $repoRoot 'supabase/migrations/20261104221625_auth_user_private_indexes.sql'
$moviePublicationPath = Join-Path $repoRoot 'supabase/migrations/20261112035903_movie_publication_visibility.sql'
$originalLanguagePath = Join-Path $repoRoot 'supabase/migrations/20261112082507_admin_movie_original_language.sql'
$movieCrewCreditsPath = Join-Path $repoRoot 'supabase/migrations/20261116144505_movie_crew_credits.sql'
$functionPath = Join-Path $repoRoot 'supabase/functions/rewind-api'
$runId = [Guid]::NewGuid().ToString('N').Substring(0, 8)
$networkName = "rewind-edge-test-$runId"
$postgresName = "rewind-edge-postgres-$runId"
$functionName = "rewind-edge-function-$runId"
$denoImage = 'denoland/deno:alpine'
$postgresImage = 'postgres:17-alpine'
$pagesOrigin = 'https://anton5267.github.io'
$createdNetwork = $false
$startedPostgres = $false
$startedFunction = $false

function Assert-DockerSuccess([string]$step) {
    if ($LASTEXITCODE -ne 0) {
        throw "Docker failed during $step (exit code $LASTEXITCODE)."
    }
}

try {
    docker network create $networkName | Out-Null
    Assert-DockerSuccess 'network creation'
    $createdNetwork = $true

    docker run -d --rm --name $postgresName --network $networkName `
        --tmpfs /var/lib/postgresql/data:rw,size=1g `
        -e POSTGRES_DB=rewind_test `
        -e POSTGRES_PASSWORD=local_edge_test_only `
        -e POSTGRES_HOST_AUTH_METHOD=trust `
        $postgresImage | Out-Null
    Assert-DockerSuccess 'temporary PostgreSQL start'
    $startedPostgres = $true

    $postgresReady = $false
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        docker exec $postgresName pg_isready -U postgres -d rewind_test *> $null
        if ($LASTEXITCODE -eq 0) {
            $postgresReady = $true
            break
        }
        Start-Sleep -Seconds 1
    }
    if (-not $postgresReady) {
        throw 'Temporary PostgreSQL did not become ready.'
    }

    docker cp $baselinePath "${postgresName}:/tmp/rewind-baseline.sql" | Out-Null
    Assert-DockerSuccess 'PostgreSQL baseline copy'
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f /tmp/rewind-baseline.sql
    Assert-DockerSuccess 'PostgreSQL baseline migration'

    foreach ($migration in @(
        @{ Path = $catalogSeedPath; Name = 'catalog-seed' },
        @{ Path = $metadataPath; Name = 'public-movie-metadata' },
        @{ Path = $metadataSeedPath; Name = 'public-movie-metadata-seed' },
        @{ Path = $rlsPath; Name = 'public-catalog-reader-rls' },
        @{ Path = $directorIndexPath; Name = 'director-lookup-index' }
    )) {
        $containerPath = "/tmp/rewind-$($migration.Name).sql"
        docker cp $migration.Path "${postgresName}:$containerPath" | Out-Null
        Assert-DockerSuccess "$($migration.Name) migration copy"
        docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f $containerPath
        Assert-DockerSuccess "$($migration.Name) migration"
    }

    # Raw PostgreSQL does not ship Supabase's auth schema. This disposable stub
    # verifies the REWIND identity-link contract without touching a hosted user.
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -c `
        'CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY); INSERT INTO auth.users VALUES (''11111111-1111-4111-8111-111111111111''), (''22222222-2222-4222-8222-222222222222'');' *> $null
    Assert-DockerSuccess 'local Supabase Auth schema fixture'
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -c `
        'CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;' *> $null
    Assert-DockerSuccess 'local Supabase API role fixture'
    docker cp $privateUserDataPath "${postgresName}:/tmp/rewind-private-user-data.sql" | Out-Null
    Assert-DockerSuccess 'private account migration copy'
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f /tmp/rewind-private-user-data.sql
    Assert-DockerSuccess 'private account migration'
    docker cp $privateUserIndexesPath "${postgresName}:/tmp/rewind-private-user-indexes.sql" | Out-Null
    Assert-DockerSuccess 'private account indexes migration copy'
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f /tmp/rewind-private-user-indexes.sql
    Assert-DockerSuccess 'private account indexes migration'
    docker cp $movieCrewCreditsPath "${postgresName}:/tmp/rewind-movie-crew-credits.sql" | Out-Null
    Assert-DockerSuccess 'movie crew credits migration copy'
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f /tmp/rewind-movie-crew-credits.sql
    Assert-DockerSuccess 'movie crew credits migration'
    docker cp $originalLanguagePath "${postgresName}:/tmp/rewind-original-language.sql" | Out-Null
    Assert-DockerSuccess 'movie original language migration copy'
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f /tmp/rewind-original-language.sql
    Assert-DockerSuccess 'movie original language migration'
    $producerFixtureSql = @'
CREATE TABLE rewind.producers (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  tmdb_id BIGINT UNIQUE,
  photo_url VARCHAR(255)
);
CREATE TABLE rewind.movie_producers (
  movie_id BIGINT NOT NULL REFERENCES rewind.movies(id) ON DELETE CASCADE,
  producer_id BIGINT NOT NULL REFERENCES rewind.producers(id) ON DELETE CASCADE,
  PRIMARY KEY (movie_id, producer_id)
);
ALTER TABLE rewind.producers ENABLE ROW LEVEL SECURITY;
ALTER TABLE rewind.movie_producers ENABLE ROW LEVEL SECURITY;
CREATE POLICY edge_reader_catalog_select ON rewind.producers FOR SELECT TO rewind_edge_reader USING (TRUE);
CREATE POLICY edge_reader_catalog_select ON rewind.movie_producers FOR SELECT TO rewind_edge_reader USING (TRUE);
CREATE POLICY edge_app_catalog_select ON rewind.producers FOR SELECT TO rewind_edge_app USING (TRUE);
CREATE POLICY edge_app_catalog_select ON rewind.movie_producers FOR SELECT TO rewind_edge_app USING (TRUE);
GRANT SELECT ON rewind.producers, rewind.movie_producers TO rewind_edge_reader, rewind_edge_app;
'@
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -c $producerFixtureSql
    Assert-DockerSuccess 'producer catalogue fixture'
    # The focused catalogue fixture has no admin tables or account rows. Supply
    # the production policy helper as a deny-by-default stub for this test DB.
    $adminFixtureSql = @'
CREATE OR REPLACE FUNCTION rewind.current_user_is_admin() RETURNS BOOLEAN
LANGUAGE SQL STABLE AS $$ SELECT FALSE $$;
REVOKE ALL ON FUNCTION rewind.current_user_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rewind.current_user_is_admin() TO rewind_edge_app;
'@
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -c $adminFixtureSql
    Assert-DockerSuccess 'catalogue admin-policy fixture'
    docker cp $moviePublicationPath "${postgresName}:/tmp/rewind-movie-publication-visibility.sql" | Out-Null
    Assert-DockerSuccess 'movie publication visibility migration copy'
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -f /tmp/rewind-movie-publication-visibility.sql
    Assert-DockerSuccess 'movie publication visibility migration'

    $roleSql = 'CREATE ROLE rewind_edge_test LOGIN; GRANT rewind_edge_reader, rewind_edge_app TO rewind_edge_test;'
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -c $roleSql *> $null
    Assert-DockerSuccess 'restricted database role setup'
    $countSql = "SELECT (SELECT COUNT(*) FROM rewind.movies)||'|'||(SELECT COUNT(*) FROM rewind.genres)||'|'||(SELECT COUNT(*) FROM rewind.movie_genres)||'|'||(SELECT COUNT(*) FROM rewind.actors)||'|'||(SELECT COUNT(*) FROM rewind.movie_actors)||'|'||(SELECT COUNT(*) FROM rewind.directors)||'|'||(SELECT COUNT(*) FROM rewind.movie_directors)||'|'||(SELECT COUNT(*) FROM rewind.external_ratings)||'|'||(SELECT COUNT(*) FROM rewind.similar_movies);"
    $catalogCounts = docker exec $postgresName psql -At -U postgres -d rewind_test -c $countSql
    Assert-DockerSuccess 'catalog seed row count check'
    if ($catalogCounts.Trim() -ne '50|17|153|383|400|52|54|50|300') {
        throw "Unexpected catalog metadata row counts: $($catalogCounts.Trim())"
    }
    $privilegeSql = "SELECT has_schema_privilege('rewind_edge_test','rewind','USAGE')||'|'||has_table_privilege('rewind_edge_test','rewind.movies','SELECT')||'|'||has_table_privilege('rewind_edge_test','rewind.movies','INSERT');"
    $rolePrivileges = docker exec $postgresName psql -At -U postgres -d rewind_test -c $privilegeSql
    Assert-DockerSuccess 'restricted database role privilege check'
    if ($rolePrivileges.Trim() -ne 'true|true|false') {
        throw "Catalog reader does not have the expected minimum privileges: $($rolePrivileges.Trim())"
    }
    $rlsSql = "SELECT COUNT(*) FILTER (WHERE relrowsecurity)::text||'|'||(SELECT COUNT(*) FROM pg_policies WHERE schemaname='rewind' AND 'rewind_edge_reader'=ANY(roles) AND cmd='SELECT')::text FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='rewind' AND c.relkind='r';"
    $rlsState = docker exec $postgresName psql -At -U postgres -d rewind_test -c $rlsSql
    Assert-DockerSuccess 'catalog RLS and policy verification'
    if ($rlsState.Trim() -ne '18|12') {
        throw "Expected RLS on all 18 current fixture tables and reader SELECT policies on the 12 catalogue tables: $($rlsState.Trim())"
    }
    $publicPrivilegeSql = @"
SELECT has_schema_privilege('anon', n.oid, 'USAGE')
  || '|' || has_table_privilege('anon', u.oid, 'SELECT')
  || '|' || has_schema_privilege('authenticated', n.oid, 'USAGE')
  || '|' || has_table_privilege('authenticated', r.oid, 'INSERT')
FROM pg_namespace n
JOIN pg_class u ON u.relnamespace = n.oid AND u.relname = 'users'
JOIN pg_class r ON r.relnamespace = n.oid AND r.relname = 'ratings'
WHERE n.nspname = 'rewind';
"@
    $publicPrivileges = docker exec $postgresName psql -At -U postgres -d rewind_test -c $publicPrivilegeSql
    Assert-DockerSuccess 'Supabase Data API denial check'
    if ($publicPrivileges.Trim() -ne 'false|false|false|false') {
        throw "Supabase Data API roles unexpectedly have REWIND access: $($publicPrivileges.Trim())"
    }
    $ownerScopeSql = @"
BEGIN;
SET ROLE rewind_edge_app;
SELECT set_config('rewind.supabase_user_id','11111111-1111-4111-8111-111111111111',true);
INSERT INTO rewind.users(username,email,password_hash,supabase_user_id)
VALUES ('local-user-one','one@example.invalid','!supabase-managed!','11111111-1111-4111-8111-111111111111');
SELECT set_config('rewind.user_id','1',true);
INSERT INTO rewind.ratings(user_id,movie_id,rating) VALUES (1,1,5);
SELECT set_config('rewind.supabase_user_id','22222222-2222-4222-8222-222222222222',true);
SELECT set_config('rewind.user_id','',true);
SELECT count(*) FROM rewind.ratings WHERE user_id=1;
ROLLBACK;
"@
    $ownerScopeResult = docker exec $postgresName psql -At -v ON_ERROR_STOP=1 -U rewind_edge_test -d rewind_test -c $ownerScopeSql
    if ($LASTEXITCODE -ne 0) {
        throw "Private row ownership RLS query failed: $($ownerScopeResult -join ' | ')"
    }
    $visibleRatingCount = $ownerScopeResult | Where-Object { $_.Trim() -match '^\d+$' } | Select-Object -Last 1
    if ($null -eq $visibleRatingCount -or $visibleRatingCount.Trim() -ne '0') {
        throw "Private row RLS returned unexpected output: $($ownerScopeResult -join ' | ')"
    }
    $roleEscalationSql = @"
BEGIN;
SET ROLE rewind_edge_app;
SELECT set_config('rewind.supabase_user_id','11111111-1111-4111-8111-111111111111',true);
INSERT INTO rewind.users(username,email,password_hash,role,supabase_user_id)
VALUES ('local-admin-attempt','admin@example.invalid','!supabase-managed!','ADMIN','11111111-1111-4111-8111-111111111111');
ROLLBACK;
"@
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U rewind_edge_test -d rewind_test -c $roleEscalationSql *> $null
    if ($LASTEXITCODE -eq 0) {
        throw 'The application role unexpectedly created a user with ADMIN privileges.'
    }
    $directorIndex = docker exec $postgresName psql -At -U postgres -d rewind_test -c "SELECT indexdef FROM pg_indexes WHERE schemaname='rewind' AND tablename='movie_directors' AND indexname='movie_directors_director_id_idx';"
    Assert-DockerSuccess 'director lookup index verification'
    if ($directorIndex.Trim() -notmatch '\(director_id\)') {
        throw 'The movie_directors director_id lookup index is missing.'
    }

    docker run --rm --mount "type=bind,source=$functionPath,target=/app" -w /app `
        $denoImage deno test --frozen-lockfile handler_test.ts
    Assert-DockerSuccess 'Edge Function handler tests'
    docker run --rm --mount "type=bind,source=$functionPath,target=/app" -w /app `
        $denoImage deno check --frozen-lockfile index.ts
    Assert-DockerSuccess 'Edge Function type check'

    docker run -d --name $functionName --network $networkName `
        -p 127.0.0.1::8000 `
        --mount "type=bind,source=$functionPath,target=/app" -w /app `
        -e "SUPABASE_DB_URL=postgres://rewind_edge_test@${postgresName}:5432/rewind_test" `
        -e "SUPABASE_URL=http://127.0.0.1:54321" `
        -e "SUPABASE_ANON_KEY=local-edge-test-key" `
        -e "REWIND_ALLOWED_ORIGINS=$pagesOrigin" `
        $denoImage deno run --frozen-lockfile --allow-net --allow-env=SUPABASE_DB_URL,SUPABASE_URL,SUPABASE_ANON_KEY,SUPABASE_PUBLISHABLE_KEYS,SUPABASE_SECRET_KEYS,SUPABASE_SERVICE_ROLE_KEY,PUBLIC_BASE_URL,REWIND_ALLOWED_ORIGINS,TMDB_API_KEY,TMDB_API_BASE_URL index.ts | Out-Null
    Assert-DockerSuccess 'local Edge Function start'
    $startedFunction = $true

    $portMapping = docker port $functionName 8000/tcp
    Assert-DockerSuccess 'local Edge Function port lookup'
    if ($portMapping -notmatch '127\.0\.0\.1:(\d+)') {
        throw 'Could not determine the temporary Edge Function port.'
    }
    $functionUrl = "http://127.0.0.1:$($Matches[1])/functions/v1/rewind-api/api/genres"

    $genres = $null
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        try {
            $genres = Invoke-RestMethod -Uri $functionUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 5
            break
        } catch {
            if ($attempt -eq 44) {
                $functionLogs = docker logs $functionName 2>&1 | Out-String
                throw "Local Edge Function did not answer the catalogue request. Container logs: $functionLogs"
            }
            Start-Sleep -Seconds 1
        }
    }

    $actualNames = @($genres | ForEach-Object { $_.name }) -join ','
    if (@($genres).Count -ne 17) {
        throw "PostgreSQL integration returned an unexpected genre count: $(@($genres).Count)"
    }
    $searchUrl = $functionUrl -replace '/api/genres$', '/api/movies/search?genreId=1&sort=rating_desc&page=0&size=6'
    $page = Invoke-RestMethod -Uri $searchUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    if (@($page.content).Count -ne 6 -or $page.totalElements -ne 30) {
        throw "PostgreSQL movie search returned unexpected result: $($page | ConvertTo-Json -Depth 5 -Compress)"
    }
    $ratingSearchUrl = $functionUrl -replace '/api/genres$', '/api/movies/search?minRating=8&sort=rating_desc&size=50'
    $ratedPage = Invoke-RestMethod -Uri $ratingSearchUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    $miraculous = $ratedPage.content | Where-Object { $_.id -eq 36 }
    if ($miraculous.rating -ne 9 -or $miraculous.ratingSource -ne 'TMDB' -or
        $ratedPage.totalElements -ne @($ratedPage.content).Count -or
        @($ratedPage.content | Where-Object { $_.rating -lt 8 }).Count -ne 0) {
        throw "PostgreSQL movie search must filter and count the displayed public ratings."
    }
    $catalogRatingUrl = $functionUrl -replace '/api/genres$', '/api/movies/search?q=Send%20Help'
    $catalogRatedPage = Invoke-RestMethod -Uri $catalogRatingUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    $sendHelp = $catalogRatedPage.content | Where-Object { $_.id -eq 33 }
    if ($sendHelp.rating -ne 4 -or $sendHelp.ratingSource) {
        throw "PostgreSQL movie search must preserve an explicit REWIND catalog rating."
    }
    $detailsUrl = $functionUrl -replace '/api/genres$', '/api/movies/33/details'
    $details = Invoke-RestMethod -Uri $detailsUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    if ($details.title -ne 'Send Help' -or $details.myFlags -ne $null -or @($details.genres).Count -ne 3 `
        -or $details.durationMinutes -ne 113 -or [string]::IsNullOrWhiteSpace($details.shortPlot) `
        -or @($details.directors).Count -ne 1 -or @($details.actors).Count -ne 8 `
        -or @($details.externalRatings).Count -ne 1 -or @($details.similarMovies).Count -ne 6) {
        throw "PostgreSQL movie details returned unexpected result: $($details | ConvertTo-Json -Depth 5 -Compress)"
    }

    $actorUrl = $functionUrl -replace '/api/genres$', '/api/actors/286?sort=title'
    $actor = Invoke-RestMethod -Uri $actorUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    if ($actor.type -ne 'ACTOR' -or $actor.name -ne 'Rachel McAdams' -or @($actor.films).Count -ne 1 `
        -or $actor.films[0].id -ne 33 -or $actor.films[0].characterName -ne 'Linda Liddle') {
        throw "PostgreSQL actor filmography returned unexpected result: $($actor | ConvertTo-Json -Depth 5 -Compress)"
    }
    $directorUrl = $functionUrl -replace '/api/genres$', '/api/directors/44'
    $director = Invoke-RestMethod -Uri $directorUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    if ($director.type -ne 'DIRECTOR' -or $director.name -ne 'Sam Raimi' -or @($director.films).Count -ne 1 `
        -or $director.films[0].id -ne 33 -or $director.films[0].characterName -ne $null) {
        throw "PostgreSQL director filmography returned unexpected result: $($director | ConvertTo-Json -Depth 5 -Compress)"
    }

    $actorSearchUrl = $functionUrl -replace '/api/genres$', '/api/people/search?type=actor&q=Rachel%20McAdams'
    $actorSearch = Invoke-RestMethod -Uri $actorSearchUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    if ($actorSearch.totalElements -ne 1 -or $actorSearch.content[0].id -ne 286 `
        -or $actorSearch.content[0].filmCount -ne 1) {
        throw "PostgreSQL actor search returned unexpected result: $($actorSearch | ConvertTo-Json -Depth 5 -Compress)"
    }
    $directorSearchUrl = $functionUrl -replace '/api/genres$', '/api/people/search?type=director&q=Sam%20Raimi'
    $directorSearch = Invoke-RestMethod -Uri $directorSearchUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    if ($directorSearch.totalElements -ne 1 -or $directorSearch.content[0].id -ne 44 `
        -or $directorSearch.content[0].filmCount -ne 1) {
        throw "PostgreSQL director search returned unexpected result: $($directorSearch | ConvertTo-Json -Depth 5 -Compress)"
    }

    if ($MeasureCatalogLoad) {
        $catalogApi = $functionUrl -replace '/genres$', ''
        node (Join-Path $PSScriptRoot 'verify-edge-catalog-load.mjs') $catalogApi
        if ($LASTEXITCODE -ne 0) { throw 'Local Edge catalogue load verification failed.' }
    }

    $recommendationFixture = @'
INSERT INTO rewind.genres (id, name, tmdb_id) VALUES
  (91001, 'Fixture adventure', 91001), (91002, 'Fixture mystery', 91002), (91003, 'Fixture documentary', 91003);
INSERT INTO rewind.movies (id, title, release_date, is_published) VALUES
  (91001, 'Recommendation source', '2020-01-01', TRUE),
  (91002, 'Two common genres', '2025-01-01', TRUE),
  (91003, 'One genre and closer release', '2020-02-01', TRUE),
  (91004, 'Unpublished match', '2020-01-01', FALSE),
  (91005, 'Different genre', '2020-01-01', TRUE),
  (91006, 'One genre and further release', '2021-01-01', TRUE),
  (91007, 'One genre and a later release', '2022-01-01', TRUE),
  (91008, 'One genre and a late release', '2023-01-01', TRUE),
  (91009, 'One genre and the same release', '2023-01-01', TRUE),
  (91010, 'One genre without release date', NULL, TRUE);
INSERT INTO rewind.movie_genres (movie_id, genre_id) VALUES
  (91001,91001),(91001,91002),(91002,91001),(91002,91002),
  (91003,91002),(91004,91001),(91004,91002),(91005,91003),(91006,91002),
  (91007,91002),(91008,91002),(91009,91002),(91010,91002);
INSERT INTO rewind.similar_movies (movie_id, similar_movie_id) VALUES (91001,91004);
'@
    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -c $recommendationFixture | Out-Null
    Assert-DockerSuccess 'similar-film fixture creation'
    $recommendationUrl = $functionUrl -replace '/api/genres$', '/api/movies/91001/details'
    $fallback = Invoke-RestMethod -Uri $recommendationUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    if (($fallback.similarMovies.id -join ',') -ne '91002,91003,91006,91007,91009,91008' -or
        $fallback.genres[0].tmdbId -ne 91001) {
        throw "Unexpected genre recommendations or TMDB mapping: $($fallback | ConvertTo-Json -Depth 5 -Compress)"
    }

    $isolatedUrl = $functionUrl -replace '/api/genres$', '/api/movies/91005/details'
    $isolated = Invoke-RestMethod -Uri $isolatedUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    if ($null -eq $isolated.similarMovies -or $isolated.similarMovies.Count -ne 0) {
        throw 'A standalone genre must not return unrelated or unpublished recommendations.'
    }

    docker exec $postgresName psql -v ON_ERROR_STOP=1 -U postgres -d rewind_test -c 'INSERT INTO rewind.similar_movies (movie_id, similar_movie_id) VALUES (91001,91006);' | Out-Null
    Assert-DockerSuccess 'explicit recommendation fixture'
    $explicit = Invoke-RestMethod -Uri $recommendationUrl -Headers @{ Origin = $pagesOrigin } -TimeoutSec 10
    if (($explicit.similarMovies.id -join ',') -ne '91006') {
        throw 'Published explicit suggestions must remain authoritative.'
    }
    Write-Output 'Similar films: deterministic ranked fallback, publication guards, no-match result and explicit precedence passed.'

    Write-Output 'Edge Function type check: passed.'
    Write-Output 'PostgreSQL catalogue migrations/seeds: 50 movies, 17 genres, 153 genre links, 383 actors, 400 cast links, 52 directors, 54 director links, 50 ratings, 300 similar links.'
Write-Output 'PostgreSQL RLS: enabled on all 18 fixture tables; catalog reader is SELECT-only; private user rows are owner-scoped; anon/authenticated have no schema access.'
Write-Output 'PostgreSQL private-account RLS: cross-user rating read and ADMIN role escalation both denied.'
    Write-Output 'PostgreSQL catalogue indexes: director_id lookup index verified.'
    Write-Output 'PostgreSQL catalogue API integration: passed with the restricted read-only role; bounded movie/person search, movie details, and actor/director filmography read only catalog data.'
} finally {
    if ($startedFunction) {
        docker rm -f $functionName *> $null
    }
    if ($startedPostgres) {
        docker rm -f $postgresName *> $null
    }
    if ($createdNetwork) {
        docker network rm $networkName *> $null
    }
}
