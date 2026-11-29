# Mobile Settings Connections Overview

## Goal

Match the READY mobile settings overview `1043:2125` by showing its X and Instagram cards at the end of `/profile?settings=profile`, while keeping the existing profile, favorites, avatar, and banner sections in their source order.

## Approaches

1. Keep the cards on a separate Connections route. This preserves current navigation but leaves the READY mobile screen incomplete.
2. Add a mobile-only X/Instagram card editor to the existing profile route, reusing the existing `social_links` API and React state. This is the smallest change that brings the screen together without changing desktop settings. **Selected.**
3. Replace the settings tabs with a single cross-platform form. This would change unrelated desktop and account flows and is outside the Figma gap.

## Behavior

- At phone widths, the profile settings overview shows X and Instagram cards after avatar and banner settings, in that order.
- Card state reflects the saved profile URL. The visible action says “Add link” or “Edit link”; opening it reveals the existing URL input. Saving uses the existing profile social-links API.
- This implementation stores profile links. It does not authenticate with X/Instagram or import their avatars; copy must not imply OAuth or avatar synchronization.
- Desktop profile settings and the full Connections tab keep their current layout and remain available. Website, TikTok, and Letterboxd editing stays in Connections/Other links.
- No schema, hosting, external-account, or production-data change.

## Acceptance

- At 393×1950, the UK/EN profile settings route renders the source section sequence and X/Instagram card order without manual URL inputs in the overview.
- A user can open either card, save a profile URL, and see the saved state on reload using fixture-intercepted API requests.
- Existing desktop Connections and Other links behavior remains available; no horizontal overflow at 320, 393, 768, 1024, or 1440px.
- No product copy claims provider sign-in or avatar import.
