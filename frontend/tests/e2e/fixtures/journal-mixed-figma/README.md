# READY Journal mixed feed (`604:848`)

These are local Playwright fixtures only. They are exports from the Figma source frame and do not add or replace hosted journal content.

| Fixture | Figma node | Source element |
| --- | --- | --- |
| `mixed-cover-01-left.png` | `849:1486` | Christmas Adventures lead collage, left panel |
| `mixed-cover-01-center.png` | `849:1484` | Christmas Adventures lead collage, center panel |
| `mixed-cover-01-right.png` | `849:1485` | Christmas Adventures lead collage, right panel |
| `mixed-cover-02.png` | `604:936` | Best Films 2025 cover |
| `mixed-cover-03.png` | `604:958` | Remembering Robert Reiner cover |
| `mixed-cover-05-left.png` | `604:963` | Sci-Fi story cover collage, left panel |
| `mixed-cover-05-center.png` | `604:964` | Sci-Fi story cover collage, center panel |
| `mixed-cover-05-right.png` | `604:965` | Sci-Fi story cover collage, right panel |
| `mixed-poster-01-1.png` / `-2.png` / `-3.png` | `604:954` / `604:947` / `604:938` | Christmas Adventures posters, left to right |
| `mixed-poster-02-1.png` / `-2.png` / `-3.png` | `604:953` / `604:946` / `604:937` | Best Films 2025 posters, left to right |
| `mixed-poster-03-1.png` / `-2.png` / `-3.png` | `604:955` / `604:948` / `604:939` | Robert Reiner story posters, left to right |
| `mixed-poster-05-1.png` / `-2.png` / `-3.png` | `604:957` / `604:952` / `604:941` | Sci-Fi story posters, left to right |

The Year in Review cover and its three posters are simple source shapes, not uploaded artwork: `mixed-cover-04-year.svg` recreates the white `2025` card from `604:909` and `604:912`; poster SVGs recreate the question-mark and gray cards from `604:956`/`604:961`, `604:951`, and `604:940`. They remain isolated test assets.

The first Figma story also shows three contributor avatars (`604:959`, `604:960`, `604:962`). The current API/editor contract exposes only one `authorName`, so the test deliberately does not fabricate contributor records or avatars. Multi-contributor data and rendering remain a tracked product gap.
