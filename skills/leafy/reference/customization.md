# Customization

The editor watches `theme.json` in the Markdown library and applies changes live. The default path is `files/theme.json` in the checkout. If `LEAFY_FILES_DIR` is set, use that directory. Edit the file when asked.

```
{
  "scheme": "system",
  "font": { "ui": "Public Sans", "body": "Public Sans", "mono": "Lilex" },
  "size": {
    "md": 16,
    "lg": 16,
    "lh": 1.7,
    "block": 0.75,
    "width": 46
  },
  "light": { "...colors" },
  "dark": { "...colors" }
}
```

## Size

| key | meaning | default |
|---|---|---|
| `md` | ui font, px | 16 |
| `lg` | body font, px | 16 |
| `lh` | line-height | 1.7 |
| `block` | block gap, em | 0.75 |
| `width` | editor column, rem | 46 |

Missing `lh`, `block`, and `width` default. `md` and `lg` must be present.
With the default sizes, Leafy's interface uses 12px text and its writing
surface uses 16px; the Small font setting changes these to 9px and 12px
respectively. On iOS, focusing an
input smaller than 16px can cause the browser to zoom in.

## Fonts and colors

`font.ui`, `font.body`, `font.mono` are family names. Leafy serves Public Sans and Lilex locally. Colors are hex (`#rgb`, `#rrggbb`, or `#rrggbbaa`) under `light` and `dark`:

`background`, `surface`, `text`, `textMuted`, `textSubtle`, `primary`, `action`, `outline`, `outlineSubtle`, `success`, `warning`, `error`, `info`.

`scheme` is `system`, `light`, or `dark`.

Colors follow the fs-sdk semantic roles. `textMuted` colors secondary text;
`textSubtle` colors history source labels. `primary` feeds the editor's primary
token, while `action` colors links and focus rings. `outlineSubtle` is used
for dividers, the subtle highlight and text selection, and the monospaced
outline text. `success` and `info` color sync status text. Text on the action
color uses fs-sdk white (`#fafafa`).
`error` controls danger text; destructive fills use fs-sdk coral (`#ea7189`).

The defaults follow the fs-sdk palette; existing `theme.json` files retain their
own values and are not replaced when defaults change.
