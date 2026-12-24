import tree from "../data/tree.json";

/** `u`: the vessel it branches from. `w`: width. `d`: files it is joined to in the whole graph. */
interface Vessel { p: string; l: number; d: number; u: number; x: number; y: number; w: number }
interface Answer { n: number; f: number[]; d: number; s: string; o: string[] }

const V = tree as Vessel[];
const xs = V.map((v) => v.x), ys = V.map((v) => v.y);
const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
const still = matchMedia("(prefers-reduced-motion: reduce)");

// Steps from the root, for the order in which dye arrives.
const depth: number[] = [];
V.forEach((v, i) => { depth[i] = v.u < 0 ? 0 : depth[v.u] + 1; });

export default function vessels(hero: HTMLElement) {
  const canvas = hero.querySelector("canvas")!, g = canvas.getContext("2d")!;
  const form = hero.querySelector("form")!, input = form.querySelector("input")!, out = form.querySelector("pre")!;
  const found = hero.querySelector("#found")!, tip = hero.querySelector<HTMLElement>(".tip")!;
  const picks = [...hero.querySelectorAll<HTMLButtonElement>("[data-pick]")];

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
    const ratio = Math.min(devicePixelRatio, 2), ink = getComputedStyle(hero).getPropertyValue("--vessel").trim();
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
    // Wide screens keep the left for the words.
    const wide = innerWidth > 56 * 16, left = wide ? w * 0.4 : 12, top = wide ? 60 : 0, bottom = wide ? 20 : 0;
    scale = Math.min((w - left - 24) / (box.x1 - box.x0), (h - top - bottom) / (box.y1 - box.y0));
    dx = left + (w - left - 24 - (box.x1 - box.x0) * scale) / 2 - box.x0 * scale;
    dy = top + (h - top - bottom - (box.y1 - box.y0) * scale) / 2 - box.y0 * scale;
    drawBase();
    draw(performance.now());
  }

  function draw(now: number) {
    const ratio = Math.min(devicePixelRatio, 2), style = getComputedStyle(hero), red = style.getPropertyValue("--blood-rgb").trim();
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
  function inject(a: Answer) {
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

  const answers: Promise<Record<string, Answer>> = fetch(hero.dataset.refs!).then((r) => r.json());
  async function ask(name: string) {
    const all = await answers.catch(() => null);
    if (!all) { found.textContent = "The recorded answers did not load. Reload the page to try again."; return; }
    const key = all[name] ? name : Object.keys(all).find((k) => k.toLowerCase() === name.toLowerCase())
      ?? Object.keys(all).find((k) => k.toLowerCase().startsWith(name.toLowerCase()));
    picks.forEach((p) => p.setAttribute("aria-pressed", String(p.dataset.pick === key)));
    if (!key || !name) { found.textContent = `This page has recorded answers for ${Object.keys(all).length} symbols, and “${name}” is not one of them.`; return; }
    const a = all[key];
    input.value = key;
    out.replaceChildren(...a.o.flatMap((line) => {
      const cut = line.indexOf(" | "), where = document.createElement("span");
      where.className = "loc";
      where.textContent = cut < 0 ? line : line.slice(0, cut);
      if (cut < 0) return [where, "\n"];
      const code = line.slice(cut), at = code.indexOf(key);
      if (at < 0) return [where, code + "\n"];
      const hit = document.createElement("span");
      hit.className = "hit"; hit.textContent = key;
      return [where, code.slice(0, at), hit, code.slice(at + key.length) + "\n"];
    }));
    out.scrollTop = 0;
    found.textContent = `${a.n} uses in ${a.f.length} files. Defined at ${a.s}.`;
    inject(a);
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value.trim()); });
  input.addEventListener("focus", () => input.select());
  picks.forEach((p) => p.addEventListener("click", () => ask(p.dataset.pick!)));
  answers.then((all) => hero.querySelector("datalist")!.replaceChildren(...Object.keys(all).map((k) => new Option(k)))).catch(() => {});

  hero.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let near = -1, best = 14 ** 2;
    if (!(e.target as Element).closest("form, a, button")) V.forEach((_, i) => { const d = (X(i) - x) ** 2 + (Y(i) - y) ** 2; if (d < best) { best = d; near = i; } });
    if (near !== over) { over = near; draw(performance.now()); }
    tip.hidden = over < 0;
    if (over < 0) return;
    tip.textContent = `${V[over].p}  ${V[over].l} lines, linked to ${V[over].d} files`;
    tip.style.transform = `translate(${Math.min(x + 14, w - tip.offsetWidth - 8)}px, ${y + 16}px)`;
  });
  hero.addEventListener("pointerleave", () => { over = -1; tip.hidden = true; draw(performance.now()); });

  const invert = hero.querySelector<HTMLButtonElement>(".invert")!, page = document.documentElement;
  invert.setAttribute("aria-pressed", String(page.dataset.film === "negative"));
  invert.addEventListener("click", () => {
    page.dataset.film = page.dataset.film === "negative" ? "positive" : "negative";
    localStorage.setItem("film", page.dataset.film);
    invert.setAttribute("aria-pressed", String(page.dataset.film === "negative"));
    drawBase(); draw(performance.now());
  });

  new ResizeObserver(resize).observe(canvas);
  ask(input.value);

  // Shows each suggested query once, then rests. Any interaction with the hero ends it.
  if (still.matches) return;
  let next = 1;
  const show = setInterval(() => {
    if (document.hidden || scrollY > h * 0.6) return;
    ask(picks[next % picks.length].dataset.pick!);
    if (next++ === picks.length) stop();
  }, 4200);
  const stop = () => clearInterval(show);
  for (const kind of ["pointerdown", "keydown", "focusin"]) hero.addEventListener(kind, stop, { once: true });
}
