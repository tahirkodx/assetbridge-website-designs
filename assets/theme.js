/* Colour themes for the Asset Bridge preview pages.
   Reads the palette chosen in the preview tool (sessionStorage) and recolours the page
   before it renders. With no palette chosen the page is left exactly as designed. */
(function () {
  'use strict';
  var raw = null;
  try { raw = sessionStorage.getItem('abm-palette'); } catch (e) {}
  if (!raw) return;
  var pal;
  try { pal = JSON.parse(raw); } catch (e) { return; }
  if (!pal || !pal.primary || !pal.sand || !pal.accent) return;

  // The design's own colours that each family is measured from.
  var BASE = { primary: '#024c35', sand: '#f3eadb', accent: '#cda454' };
  if (pal.primary.toLowerCase() === BASE.primary && pal.sand.toLowerCase() === BASE.sand &&
      pal.accent.toLowerCase() === BASE.accent) return;

  // Colours that belong to other brands and never change (WhatsApp, Trustpilot).
  var FIXED = { '37,211,102': 1, '0,182,122': 1 };

  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) {
      var d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    if (s === 0) { var v = Math.round(l * 255); return [v, v, v]; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    function f(t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
  }
  function clamp(x) { return Math.max(0, Math.min(1, x)); }

  var fam = {};
  ['primary', 'sand', 'accent'].forEach(function (k) {
    var a = hexToRgb(BASE[k]), b = hexToRgb(pal[k]);
    fam[k] = { from: rgbToHsl(a[0], a[1], a[2]), to: rgbToHsl(b[0], b[1], b[2]) };
  });

  function family(h, s, l) {
    if (s < 0.05) return null;
    if (h >= 115 && h <= 180) return 'primary';
    if (h >= 18 && h <= 58) return (l < 0.7 && s > 0.3) ? 'accent' : 'sand';
    return null;
  }

  function mapRgb(r, g, b) {
    if (FIXED[r + ',' + g + ',' + b]) return null;
    var hsl = rgbToHsl(r, g, b), k = family(hsl[0], hsl[1], hsl[2]);
    if (!k) return null;
    var F = fam[k].from, T = fam[k].to;
    var h = T[0] + (hsl[0] - F[0]);
    var s = clamp(F[1] > 0 ? hsl[1] * (T[1] / F[1]) : T[1]);
    var l = hsl[2];
    // Piecewise lightness map: keeps black and white fixed and moves the family's base tone to the new one.
    l = l <= F[2] ? (F[2] > 0 ? l * (T[2] / F[2]) : l) : T[2] + (l - F[2]) * (1 - T[2]) / (1 - F[2]);
    return hslToRgb(h, s, clamp(l));
  }

  function hex2(n) { return (n < 16 ? '0' : '') + n.toString(16); }

  var RE = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z])|rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(,\s*[\d.]+\s*)?\)/g;
  function recolour(text) {
    return text.replace(RE, function (m, hx, r, g, b, a) {
      var rgb = hx ? hexToRgb(hx) : [+r, +g, +b];
      var out = mapRgb(rgb[0], rgb[1], rgb[2]);
      if (!out) return m;
      if (hx) return '#' + hex2(out[0]) + hex2(out[1]) + hex2(out[2]);
      return (a ? 'rgba(' : 'rgb(') + out[0] + ',' + out[1] + ',' + out[2] + (a || '') + ')';
    });
  }

  var styles = document.querySelectorAll('style');
  for (var i = 0; i < styles.length; i++) styles[i].textContent = recolour(styles[i].textContent);
  var tpl = document.getElementById('page-template');
  if (tpl) tpl.innerHTML = recolour(tpl.innerHTML);
  var logic = document.getElementById('page-logic');
  if (logic) logic.textContent = recolour(logic.textContent);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', recolour(meta.getAttribute('content') || ''));
})();
