/*
 * The theme's tokens are CSS Color 4 `hsl(h s% l%)` strings (space-separated,
 * see theme.ts). Some consumers only take other forms - react-native-skia's
 * parser wants rgb or the comma form, and translucent fills need an alpha - so
 * every conversion parses the token here.
 */

type Hsl = { h: number; s: number; l: number };

const HSL_PATTERN = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*\)$/;

/** Hue in degrees, saturation and lightness in percent; null if not an `hsl(h s% l%)` token. */
function parseHsl(hsl: string): Hsl | null {
  const match = hsl.trim().match(HSL_PATTERN);
  if (!match) return null;
  return { h: Number(match[1]), s: Number(match[2]), l: Number(match[3]) };
}

/** `"hsl(h s% l%)"` → `"rgb(r, g, b)"`; anything else is returned unchanged. */
export function hslStringToRgb(hsl: string): string {
  const parsed = parseHsl(hsl);
  if (!parsed) return hsl;

  const h = parsed.h;
  const s = parsed.s / 100;
  const l = parsed.l / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const to255 = (value: number) => Math.round((value + m) * 255);
  return `rgb(${to255(r)}, ${to255(g)}, ${to255(b)})`;
}

/** `"hsl(h s% l%)"` → `"hsla(h, s%, l%, a)"` (legacy comma syntax); anything else is returned unchanged. */
export function withAlpha(hsl: string, alpha: number): string {
  const parsed = parseHsl(hsl);
  if (!parsed) return hsl;
  return `hsla(${parsed.h}, ${parsed.s}%, ${parsed.l}%, ${alpha})`;
}
