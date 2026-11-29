# Firefox Themes for Zen

Zen ignores themes from addons.mozilla.org: it switches Firefox's theme engine off and paints
its own colours and gradient. This mod reads the theme you have installed and applies it to Zen.

What it applies, each part only if the theme defines it (otherwise Zen's look stays):

- **Frame:** the window background behind the sidebar and toolbar (also when the window is
  inactive).
- **Background images:** including animated ones, painted behind the sidebar and toolbar. The
  same images show on Zen's floating toolbar background (compact mode, the Expand on Hover
  overlay), lined up with the window.
- **Text colour and light/dark mode.**
- **URL bar and fields.**
- **Selected tab** (regular tabs and essentials).
- **Popups and menus.**
- **Firefox sidebar panels** (bookmarks, history).
- **Toolbar icons and button hover colours.**

It follows theme changes immediately (install, switch, disable) and uses a theme's dark variant
when your system is in dark mode. Firefox's built-in themes (light/dark/alpenglow) are left
alone, since Zen has its own light/dark modes.

## Install

Needs a JS-capable mod loader, like [Expand on Hover](https://github.com/Rishabh672003/zen-expand-on-hover):

- **Sine:** enable *Allow installing unsafe JS*, then install this repo.
- **fx-autoconfig:** `firefox-themes.uc.js` goes in `chrome/JS/`, `chrome.css` in `chrome/CSS/`.

Then install any theme from addons.mozilla.org in Zen (for example
[Dark space](https://addons.mozilla.org/firefox/addon/nicothin-space/)).

## Settings

| Pref | Default | Meaning |
| --- | --- | --- |
| `mod.firefox-themes.highlight-boost` | `"12"` | How much of the theme's text colour is mixed into the current-tab highlight and pinned-app tiles: `0` (theme's exact colours), `6`, `12`, `20`, `30` |
| `mod.firefox-themes.animate-images` | `true` | Animate the theme's background. Off: shows a still first frame, so nothing keeps repainting (saves CPU) |
| `mod.firefox-themes.fill-images` | `true` | Tile the theme's background image over the whole window. Firefox themes are made for a short top bar; Zen's sidebar runs the full height. |

## Notes

- Animated theme backgrounds (like Dark space's starfield GIF) keep repainting the parts of
  the window they cover: the sidebar and toolbar, not web pages. On a slow or busy CPU, turn
  off *Animate the theme's background*. Measured idle: 60 composites per 2 s animated, 0 with
  the still frame.
- Zen's per-space gradient themes are replaced while a Firefox theme is active. Disable the
  Firefox theme in about:addons to get them back.

Tested on Zen 1.24.3b with Dark space 1.1.2.

## License

Copyright (C) 2026 Rishabh672003. Licensed under the [GNU General Public License v3.0](LICENSE)
or (at your option) any later version.
