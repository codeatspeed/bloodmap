/** `u`: the vessel it branches from. `w`: width. `d`: files it is joined to in the whole graph. */
export interface Vessel { p: string; l: number; d: number; u: number; x: number; y: number; w: number }
/** `f`: the files a query reached. `d`: the one that defines the name. */
export interface Reach { f: number[]; d: number }
interface Inset { left: number; top: number; bottom: number }

export const still = matchMedia("(prefers-reduced-motion: reduce)");

/** Draws a repository's files as vessels on `canvas`. `inset` leaves room for what lies over it. */
export function film(canvas: HTMLCanvasElement, V: Vessel[], inset: (w: number) => Inset) {
  const g = canvas.getContext("2d")!;
  let box = { x0: 0, x1: 1, y0: 0, y1: 1 };
  let w = 0, h = 0, scale = 1, dx = 0, dy = 0;
  let base = document.createElement("canvas");
  let hits = new Set<number>(), lit = new Map<number, number>(), source = -1, since = 0, frame = 0, over = -1;
  const X = (i: number) => V[i].x * scale + dx, Y = (i: number) => V[i].y * scale + dy;

  /** A branch leaves its parent along the parent's own direction, as real vessels do. */
  function curve(i: number): [number, number, number, number, number, number] {
    const u = V[i].u, up = V[u].u;
    const ax = X(u), ay = Y(u), bx = X(i), by = Y(i);
    let cx = (ax + bx) / 2, cy = (ay + by) / 2;
    if (up >= 0) {
      const tx = ax - X(up), ty = ay - Y(up), t = Math.hypot(tx, ty) || 1, len = Math.hypot(bx - ax, by - ay) * 0.42;
      cx = ax + (tx / t) * len; cy = ay + (ty / t) * len;
    }
    return [ax, ay, cx, cy, bx, by];
  }
  const width = (i: number) => Math.max(0.9, V[i].w ** 1.12 * scale * 1.25);

  function trace(c: CanvasRenderingContext2D, i: number, upTo = 1) {
    const [ax, ay, cx, cy, bx, by] = curve(i);
    c.beginPath();
    c.moveTo(ax, ay);
    if (upTo >= 1) c.quadraticCurveTo(cx, cy, bx, by);
    else {
      const mx = ax + (cx - ax) * upTo, my = ay + (cy - ay) * upTo, nx = cx + (bx - cx) * upTo, ny = cy + (by - cy) * upTo;
      c.quadraticCurveTo(mx, my, mx + (nx - mx) * upTo, my + (ny - my) * upTo);
    }
  }

  function drawBase() {
    const ratio = Math.min(devicePixelRatio, 2), ink = getComputedStyle(canvas).getPropertyValue("--vessel").trim();
    base = document.createElement("canvas");
    base.width = w * ratio; base.height = h * ratio;
    const c = base.getContext("2d")!;
    c.scale(ratio, ratio);
    c.lineCap = "round";
    // Thick vessels hold more dye, so they are darker; a wide faint pass gives the film its bloom.
    for (const [grow, dim] of [[4.5, 0.05], [2.4, 0.09], [1, 1]] as const) for (let i = 1; i < V.length; i++) {
      c.strokeStyle = `rgb(${ink} / ${Math.min(0.94, 0.42 + V[i].w * 0.11) * dim})`;
      c.lineWidth = width(i) * grow;
      trace(c, i);
      c.stroke();
    }
  }

  function resize() {
    const r = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio, 2);
    w = r.width; h = r.height;
    canvas.width = w * ratio; canvas.height = h * ratio;
    if (!w || !h) return;
    const { left, top, bottom } = inset(w);
    scale = Math.min((w - left - 24) / (box.x1 - box.x0), (h - top - bottom) / (box.y1 - box.y0));
    dx = left + (w - left - 24 - (box.x1 - box.x0) * scale) / 2 - box.x0 * scale;
    dy = top + (h - top - bottom - (box.y1 - box.y0) * scale) / 2 - box.y0 * scale;
    drawBase();
    draw(performance.now());
  }

  function draw(now: number) {
    const ratio = Math.min(devicePixelRatio, 2), style = getComputedStyle(canvas), red = style.getPropertyValue("--blood-rgb").trim();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.globalAlpha = lit.size ? 0.62 : 1;
    g.drawImage(base, 0, 0);
    g.globalAlpha = 1;
    g.scale(ratio, ratio);
    g.lineCap = "round";
    const t = still.matches ? 1e9 : (now - since) / 85;
    let moving = false;
    for (const [i, step] of lit) {
      const reach = Math.min(1, t - step);
      if (reach < 1) moving = true;
      if (reach <= 0 || V[i].u < 0) continue;
      const e = 1 - (1 - reach) ** 2;
      g.strokeStyle = `rgb(${red} / 0.2)`; g.lineWidth = Math.max(1.5, width(i)) * 3; trace(g, i, e); g.stroke();
      g.strokeStyle = `rgb(${red})`; g.lineWidth = Math.max(1.5, width(i)); trace(g, i, e); g.stroke();
    }
    for (const i of hits) {
      const a = Math.min(1, t - (lit.get(i) ?? 0) - 0.7);
      if (a < 1) moving = true;
      if (a > 0) { g.fillStyle = `rgb(${red} / ${a})`; g.beginPath(); g.arc(X(i), Y(i), 3.1 * a, 0, 7); g.fill(); }
    }
    if (source >= 0) {
      g.strokeStyle = `rgb(${red})`; g.lineWidth = 1.6;
      g.beginPath(); g.arc(X(source), Y(source), 9, 0, 7); g.stroke();
    }
    if (over >= 0) { g.fillStyle = style.getPropertyValue("--ink"); g.beginPath(); g.arc(X(over), Y(over), 4, 0, 7); g.fill(); }
    cancelAnimationFrame(frame);
    if (moving) frame = requestAnimationFrame(draw);
  }

  /** Marks the path through the tree from the definition to every file that uses it. */
  function inject(a: Reach) {
    hits = new Set(a.f); source = a.d; lit = new Map();
    const chain = (i: number) => { const c = []; for (; i >= 0; i = V[i].u) c.push(i); return c; };
    const from = chain(Math.max(a.d, 0)), above = new Map(from.map((v, k) => [v, k]));
    for (const f of a.f) {
      const down = [];
      let i = f;
      while (!above.has(i)) { down.push(i); i = V[i].u; }
      const meet = above.get(i)!;
      for (let k = 0; k < meet; k++) lit.set(from[k], Math.min(lit.get(from[k]) ?? 99, k));
      down.reverse().forEach((v, k) => lit.set(v, meet + k));
    }
    since = performance.now();
    draw(since);
  }

  function load(tree: Vessel[]) {
    V = tree;
    const xs = V.map((v) => v.x), ys = V.map((v) => v.y);
    box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    hits = new Set(); lit = new Map(); source = over = -1;
    resize();
  }

  /** The file nearest to a point of the page, or -1. */
  function near(px: number, py: number) {
    const r = canvas.getBoundingClientRect(), x = px - r.left, y = py - r.top;
    let found = -1, best = 14 ** 2;
    V.forEach((_, i) => { const d = (X(i) - x) ** 2 + (Y(i) - y) ** 2; if (d < best) { best = d; found = i; } });
    return found;
  }

  load(V);
  new ResizeObserver(resize).observe(canvas);
  document.addEventListener("film", () => { drawBase(); draw(performance.now()); });
  return {
    inject, load, near,
    clear() { hits = new Set(); lit = new Map(); source = -1; draw(performance.now()); },
    /** Marks one file without a query. */
    point(i: number) { hits = new Set(); lit = new Map(); source = i; draw(performance.now()); },
    hover(i: number) { if (i !== over) { over = i; draw(performance.now()); } },
  };
}

/** Names the file under the pointer. */
export function label(tip: HTMLElement, within: HTMLElement, v: Vessel | undefined, e: PointerEvent) {
  tip.hidden = !v;
  if (!v) return;
  const r = within.getBoundingClientRect();
  tip.textContent = `${v.p}  ${v.l} lines, linked to ${v.d} files`;
  tip.style.transform = `translate(${Math.max(0, Math.min(e.clientX - r.left + 14, r.width - tip.offsetWidth - 8))}px, ${e.clientY - r.top + 16}px)`;
}
