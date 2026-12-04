# Font Awesome Free

The two `webfonts/rewind-startup-icons*.woff2` files are renamed subsets of the bundled Font Awesome Free 6.5.0 fonts. They remain under the SIL Open Font License in `LICENSE.txt`.

- `rewind-startup-icons.woff2` uses `fa-solid-900.woff2` with `U+F002,U+F004,U+F00D,U+F053,U+F0C9,U+F141,U+F1DA,U+F1DE`.
- `rewind-startup-icons-regular.woff2` uses `fa-regular-400.woff2` with `U+F004,U+F06E`.

To regenerate, subset with FontTools 4.63.0 and Brotli support and retain the copyright and license metadata. Set names 1 and 4 to `Rewind Startup Icons Solid`, 3 to `Rewind Startup Icons Solid 1.0`, 6 to `RewindStartupIcons-Solid`, and 16 to `Rewind Startup Icons`. Use `Regular` instead of `Solid` for the regular face.
