# Journal Interview Figma fixtures

These are local-only Playwright fixtures for READY frame `604:1380` in Figma file `BDO9GO1oscOeUTcu4VXVKA`. They are served only by the isolated test route; they are not production articles and are not uploaded to Supabase.

## Covers

| Fixture | Figma layer | Source position |
| --- | --- | --- |
| `interview-cover-01.png` | `604:1478` | Lead cover, x=120/y=212, 513×612 |
| `interview-cover-02.png` | `604:1455` | Story 2, x=120/y=994, 444×407 |
| `interview-cover-03.png` | `604:1472` | Story 3, x=123/y=1570, 444×407 |
| `interview-cover-04.png` | `604:1429` | Story 4, x=123/y=2142, 442×408 |
| `interview-cover-05.png` | `604:1430` | Story 5, x=123/y=2727, 442×408 |

## Poster stacks, left to right

| Story | Fixture order | Figma poster layers |
| --- | --- | --- |
| 1 | `interview-poster-01-1.png`, `interview-poster-01-2.png` | `604:1482` (20), `604:1481` (16) |
| 2 | `interview-poster-02-1.png` … `interview-poster-02-3.png` | `604:1468` (2), `604:1462` (3), `604:1456` (4) |
| 3 | `interview-poster-03-1.png` … `interview-poster-03-3.png` | `604:1469` (7), `604:1463` (6), `604:1457` (5) |
| 4 | `interview-poster-04-1.png` … `interview-poster-04-3.png` | `604:1470` (10), `604:1466` (9), `604:1458` (8) |
| 5 | `interview-poster-05-1.png` … `interview-poster-05-3.png` | `604:1471` (13), `604:1467` (12), `604:1459` (11) |

The article and artwork order in `journal-design-flow.spec.ts` follows the visible READY source; all 19 image fixtures are checked for successful loading. Runtime article content remains API-driven.
