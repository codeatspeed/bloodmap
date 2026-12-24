// Draws the bloodmap wordmark and icon, and writes every file that uses them.
//
//   node scripts/logo.mjs
//
// The letters are one tube of constant width. Where a stem runs past the letter it becomes a vessel:
// it tapers and divides. Only the branch from the `d` carries dye, so only it is red.
import { writeFileSync } from "node:fs";

const TUBE = 14, TOP = 58, BASE = 116, BOWL = 38;
const n = (x) => +x.toFixed(1);

/** A quadratic curve from `a` by way of `c` to `b`, thinning from width `w0` to `w1`. */
function taper(a, c, b, w0, w1) {
  const left = [], right = [], steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, s = 1 - t;
    const x = s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], y = s * s * a[1] + 2 * s * t * c[1] + t * t * b[1];
    const dx = 2 * s * (c[0] - a[0]) + 2 * t * (b[0] - c[0]), dy = 2 * s * (c[1] - a[1]) + 2 * t * (b[1] - c[1]);
    const len = Math.hypot(dx, dy) || 1, w = (w0 + (w1 - w0) * t) / 2;
    left.push([x - (dy / len) * w, y + (dx / len) * w]);
    right.push([x + (dy / len) * w, y - (dx / len) * w]);
  }
  const line = (ps) => ps.map((p) => `${n(p[0])} ${n(p[1])}`).join("L"), r0 = n(w0 / 2), r1 = n(w1 / 2);
  return `M${line(left)}A${r1} ${r1} 0 0 0 ${n(right.at(-1)[0])} ${n(right.at(-1)[1])}L${line(right.reverse())}A${r0} ${r0} 0 0 0 ${n(left[0][0])} ${n(left[0][1])}Z`;
}
const bowl = (x) => `M${x + BOWL / 2} ${TOP}a${BOWL / 2} ${BOWL / 2} 0 0 1 ${BOWL / 2} ${BOWL / 2}v${BASE - TOP - BOWL}a${BOWL / 2} ${BOWL / 2} 0 0 1 ${-BOWL} 0v${-(BASE - TOP - BOWL)}a${BOWL / 2} ${BOWL / 2} 0 0 1 ${BOWL / 2} ${-BOWL / 2}Z`;
const stem = (x, y0, y1) => `M${x} ${y0}V${y1}`;
const arch = (x, w) => `M${x} ${TOP + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${BASE}`;

const b = 34, l = 98, o = 124, d = 226, m = 290, a = 376, p = 440;
const tubes = [
  stem(b, 16, BASE), bowl(b),
  stem(l, 16, BASE),
  bowl(o), bowl(o + BOWL),
  bowl(d), stem(d + BOWL, 46, BASE),
  stem(m, TOP, BASE), arch(m, 31), arch(m + 31, 31),
  bowl(a), stem(a + BOWL, TOP, BASE),
  stem(p, TOP, 130), bowl(p),
].join("");
const D = d + BOWL;
// The `p` ends in a root of its own.
const veins = [
  taper([p, 130], [p, 152], [p - 12, 168], 14, 3), taper([p, 128], [p + 1, 150], [p + 17, 160], 12, 3),
  taper([p - 4, 155], [p - 12, 156], [p - 21, 153], 5.5, 2.4),
].join("");
const dye = [
  taper([D, 48], [D + 1, 19], [D + 36, 20], 14, 9.6),
  taper([D + 35, 20], [D + 84, 21], [D + 122, 32], 9.7, 5.8),
  taper([D + 121, 31.7], [D + 150, 40], [D + 184, 32], 5.9, 2.4),
  taper([D + 52, 20.4], [D + 82, 19], [D + 100, 3], 7.5, 2.4),
  taper([D + 134, 35], [D + 156, 33], [D + 168, 17], 5, 2.2),
].join("");

const word = (ink, red, title = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="26 0 460 172"${title ? ` role="img" aria-label="${title}"` : ' aria-hidden="true"'}><path d="${dye}" fill="${red}"/><path d="${tubes}" fill="none" stroke="${ink}" stroke-width="${TUBE}" stroke-linecap="round" stroke-linejoin="round"/><path d="${veins}" fill="${ink}"/></svg>\n`;

// The icon is the `b`, with its ascender dyed.
const x = 29, icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="16" fill="#101619"/>`
  + `<path d="${taper([x, 40], [x, 22], [x - 3, 9], 13, 5)}${taper([x, 38], [x + 3, 22], [x + 25, 21], 11, 7)}${taper([x + 24, 21], [x + 38, 20], [x + 49, 10], 7, 3.4)}${taper([x + 30, 20.6], [x + 42, 21], [x + 52, 27], 5, 3.2)}" fill="#ff4a60"/>`
  + `<path d="M${x} 42V83M${x + 19.5} 45a19.5 19 0 0 1 19.5 19a19.5 19 0 0 1 -39 0a19.5 19 0 0 1 19.5 -19Z" fill="none" stroke="#e6ecee" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`;

const at = (path) => new URL(path, import.meta.url);
writeFileSync(at("../src/components/Logo.astro"), "---\n// Drawn by scripts/logo.mjs.\n---\n" + word("currentColor", "var(--blood)"));
writeFileSync(at("../../assets/logo.svg"), word("#12181c", "#b80f2a", "bloodmap"));
writeFileSync(at("../../assets/logo-dark.svg"), word("#e6ecee", "#ff4a60", "bloodmap"));
writeFileSync(at("../../assets/icon.svg"), icon);
writeFileSync(at("../public/favicon.svg"), icon);
