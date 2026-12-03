# Inter

Local normal and italic variable fonts from the official [Inter repository](https://github.com/rsms/inter), pinned to commit `353b61b9f4430d5f420d56605a6e7993e0941470` (`docs/font-files/InterVariable.woff2` and `InterVariable-Italic.woff2`). The unmodified SIL Open Font License is included in `LICENSE.txt`.

`global.css` uses the normal Latin/Cyrillic subset for the Ukrainian and English interface, including Ґ/Є/І/Ї. The complete normal and italic fonts are available for additional characters and italic text. All faces use `font-display: swap`.

Regenerate the subset from this directory with FontTools 4.63.0 and Brotli support. Keep the Unicode ranges in `global.css` in sync.

```sh
fonttools subset InterVariable.woff2 --flavor=woff2 --layout-features='*' --name-IDs='*' --unicodes='U+0000-024F,U+0300-036F,U+0400-052F,U+1E00-1EFF,U+2000-206F,U+20A0-20CF,U+2100-214F,U+2190-23FF,U+2500-27BF,U+FEFF,U+FFFD' --output-file=InterVariable-latin-cyrillic.woff2
```
