// ==UserScript==
// @name           Firefox Themes for Zen
// @description    Applies the installed Firefox theme (addons.mozilla.org themes) to Zen.
// @include        main
// ==/UserScript==

// Zen turns Firefox's theme engine off and paints its own colours and gradient. The theme's
// data is still available from Firefox's theme manager, so this reads it and exposes it as
// --zft-* variables plus a [zen-ff-theme-has] attribute listing which parts the theme
// defines; chrome.css maps those onto Zen's own variables. Anything the theme doesn't define
// keeps Zen's look.
(() => {
  if (window.__zenFirefoxThemes || location.href !== "chrome://browser/content/browser.xhtml") {
    return;
  }
  window.__zenFirefoxThemes = true;

  // Fail safe: if Firefox/Zen moves the theme manager, or theme data changes shape, log it and
  // leave Zen's own look (all CSS here is gated on attributes this script sets).
  let LightweightThemeManager;
  try {
    ({ LightweightThemeManager } = ChromeUtils.importESModule(
      "resource://gre/modules/LightweightThemeManager.sys.mjs"
    ));
  } catch (e) {
    console.error("[firefox-themes] theme manager not found; mod inactive. Please report it.", e);
    return;
  }
  const root = document.documentElement;
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const FILL_PREF = "mod.firefox-themes.fill-images";
  const ANIMATE_PREF = "mod.firefox-themes.animate-images";

  // Still versions of the theme's images (first frame), for when animation is turned off:
  // an animated background keeps repainting the sidebar and toolbar, which costs CPU.
  const stills = new Map(); // source URL -> blob: URL of a PNG of its first frame
  async function stillOf(src) {
    if (!stills.has(src)) {
      stills.set(src, (async () => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const canvas = document.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext("2d").drawImage(img, 0, 0);
        const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
        return URL.createObjectURL(blob);
      })().catch(() => src)); // if it fails, keep the original image
    }
    return stills.get(src);
  }

  // group -> [css variable, theme keys (first one present wins)]
  const GROUPS = {
    frame: [["--zft-frame", ["accentcolor"]], ["--zft-frame-inactive", ["accentcolorInactive", "accentcolor"]]],
    text: [["--zft-text", ["toolbar_text", "textcolor"]]],
    toolbar: [["--zft-toolbar", ["toolbarColor"]]],
    field: [
      ["--zft-field", ["toolbar_field"]],
      ["--zft-field-text", ["toolbar_field_text"]],
      ["--zft-field-focus", ["toolbar_field_focus", "toolbar_field"]],
      ["--zft-field-text-focus", ["toolbar_field_text_focus", "toolbar_field_text"]],
      ["--zft-field-border-focus", ["toolbar_field_border_focus"]],
      ["--zft-field-highlight", ["toolbar_field_highlight"]],
      ["--zft-field-highlight-text", ["toolbar_field_highlight_text"]],
    ],
    "tab-selected": [["--zft-tab-selected", ["tab_selected"]], ["--zft-tab-text", ["tab_text", "toolbar_text", "textcolor"]]],
    "tab-line": [["--zft-tab-line", ["tab_line"]]],
    popup: [
      ["--zft-popup", ["popup"]],
      ["--zft-popup-text", ["popup_text"]],
      ["--zft-popup-border", ["popup_border"]],
      ["--zft-popup-highlight", ["popup_highlight"]],
      ["--zft-popup-highlight-text", ["popup_highlight_text"]],
    ],
    sidebar: [
      ["--zft-sidebar", ["sidebar"]],
      ["--zft-sidebar-text", ["sidebar_text"]],
      ["--zft-sidebar-border", ["sidebar_border"]],
      ["--zft-sidebar-highlight", ["sidebar_highlight"]],
      ["--zft-sidebar-highlight-text", ["sidebar_highlight_text"]],
    ],
    icons: [["--zft-icons", ["icon_color"]], ["--zft-icons-attention", ["icon_attention_color"]]],
    buttons: [["--zft-button-hover", ["button_background_hover"]], ["--zft-button-active", ["button_background_active"]]],
  };
  const ALL_VARS = [
    ...Object.values(GROUPS).flat().map(([v]) => v),
    "--zft-images", "--zft-images-repeat", "--zft-images-position", "--zft-scheme",
  ];

  // The active non-built-in theme (its dark variant when the system is dark), or null.
  function activeTheme() {
    const data = LightweightThemeManager.themeData;
    let theme = data?.theme;
    if (data?.darkTheme && darkQuery.matches) {
      theme = data.darkTheme;
    }
    // Firefox's own themes (default, light, dark, alpenglow): Zen has its own light/dark.
    if (!theme || !theme.id || theme.id.endsWith("@mozilla.org")) {
      return null;
    }
    return theme;
  }

  const cssUrl = u => `url("${String(u).replace(/["\\\n]/g, c => "\\" + c)}")`;

  // Bright text means a dark theme (Firefox does the same to pick light/dark mode).
  function isBright(color) {
    try {
      const { r, g, b } = InspectorUtils.colorToRGBA(color);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b > 127.5;
    } catch {
      return false;
    }
  }

  let applyCount = 0;
  const apply = () => applyTheme().catch(e => {
    console.error("[firefox-themes] couldn't apply the theme; using Zen's look", e);
    root.removeAttribute("zen-ff-theme");
    root.removeAttribute("zen-ff-theme-has");
  });
  async function applyTheme() {
    const run = ++applyCount; // a newer apply() supersedes this one if images are slow
    const theme = activeTheme();
    const animate = Services.prefs.getBoolPref(ANIMATE_PREF, true);
    const imageUrl = async u => (animate ? u : await stillOf(String(u)));
    const has = [];
    const vars = {};
    if (theme) {
      for (const [group, entries] of Object.entries(GROUPS)) {
        let any = false;
        for (const [name, keys] of entries) {
          const key = keys.find(k => theme[k]);
          if (key) {
            vars[name] = String(theme[key]);
            any = true;
          }
        }
        if (any) {
          has.push(group);
        }
      }
      // Background images: header image first (Firefox paints it above the others), then
      // the additional backgrounds, each with its own tiling/alignment (Firefox defaults:
      // no-repeat, right top).
      const images = [];
      const repeat = [];
      const position = [];
      const header = theme.headerImage || theme.headerURL;
      if (header) {
        images.push(cssUrl(await imageUrl(header)));
        repeat.push("no-repeat");
        position.push("right top");
      }
      const extra = theme.additionalBackgrounds || [];
      const tiling = (theme.backgroundsTiling || "").split(",").map(s => s.trim());
      const align = (theme.backgroundsAlignment || "").split(",").map(s => s.trim());
      // Zen's frame runs the full window height (the sidebar), unlike Firefox's short top
      // bar, so by default an image tiled along one axis is tiled along both to fill it.
      const fill = Services.prefs.getBoolPref(FILL_PREF, true);
      for (const [i, u] of extra.entries()) {
        const t = tiling[i] || "no-repeat";
        images.push(cssUrl(await imageUrl(u)));
        repeat.push(fill && (t === "repeat-x" || t === "repeat-y") ? "repeat" : t);
        position.push(align[i] || "right top");
      }
      if (run !== applyCount) {
        return;
      }
      if (images.length) {
        vars["--zft-images"] = images.join(", ");
        vars["--zft-images-repeat"] = repeat.join(", ");
        vars["--zft-images-position"] = position.join(", ");
        has.push("images");
      }
      const text = vars["--zft-text"];
      if (text) {
        vars["--zft-scheme"] = isBright(text) ? "dark" : "light";
        has.push("scheme");
      }
    }
    for (const name of ALL_VARS) {
      if (vars[name] !== undefined) {
        root.style.setProperty(name, vars[name]);
      } else {
        root.style.removeProperty(name);
      }
    }
    if (theme) {
      root.setAttribute("zen-ff-theme", theme.id);
      root.setAttribute("zen-ff-theme-has", has.join(" "));
    } else {
      root.removeAttribute("zen-ff-theme");
      root.removeAttribute("zen-ff-theme-has");
    }
  }

  const observer = { observe: () => apply() };
  Services.obs.addObserver(observer, "lightweight-theme-styling-update");
  Services.prefs.addObserver(FILL_PREF, observer);
  Services.prefs.addObserver(ANIMATE_PREF, observer);
  darkQuery.addEventListener("change", apply);
  window.addEventListener("unload", () => {
    Services.obs.removeObserver(observer, "lightweight-theme-styling-update");
    Services.prefs.removeObserver(FILL_PREF, observer);
    Services.prefs.removeObserver(ANIMATE_PREF, observer);
    darkQuery.removeEventListener("change", apply);
  }, { once: true });

  apply();
})();
