# Journal Figma artwork fixtures

These image-only fixtures are exported from the approved READY Figma feed frames. Each article has its large cover and its source right-side poster stack (two images for the lead, three for each remaining card):

- `community/` — Community feed `604:1172`, in article order: First Time’s the Charm, ’Tis the Season, Unconditional Power, Cruise Control, Divine Diane. `posters/` follows each story's visible poster stack.
- `podcast/` — Podcast feed `604:1275`, in article order: International Feature Spotlight, Sundance highlights, the three-image Oscar nominations collage, Soundscapes, The 2023 cinema wrap-up. `posters/` follows each story's visible poster stack.

They are used only by `journal-design-flow.spec.ts` to compare the feed layout with its source artwork. The real `/journal` page continues to load editorial copy and media from Supabase; these fixtures do not seed or publish articles. The test checks the distinct cover order, collage/stack counts, and successful loading of every source image.
