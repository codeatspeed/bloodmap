import { film, label, type Vessel } from "./film";
import { print } from "./output";

/** `k`: kind. `s`: where it is defined. `n`: uses, in `c` files, of which `f` are drawn. */
interface Name { k: string; s: string; d: number; n: number; c: number; f: number[]; refs: string[]; sym: string[]; read: string[] }
interface Index { slug: string; commit: string; version: string; files: number; symbols: number; edges: number; tree: Vessel[]; map: string[]; names: Record<string, Name> }
type Command = "refs" | "read" | "sym" | "map";

const starts: Record<string, string> = { hono: "HTTPException", django: "QuerySet", cargo: "Workspace" };

export default function playground(page: HTMLElement) {
  const get = <T extends HTMLElement>(s: string) => page.querySelector<T>(s)!;
  const about = get(".about"), filter = get<HTMLInputElement>("aside input"), only = get(".only"), list = get("ul"), none = get(".none");
  const box = get(".film"), found = get(".found"), tip = get(".tip"), typed = get(".typed"), out = get("pre");
  const repos = [...page.querySelectorAll<HTMLButtonElement>("[data-repo]")], tabs = [...page.querySelectorAll<HTMLButtonElement>("[data-command]")];
  const n = (x: number) => x.toLocaleString("en-US");

  const loaded = new Map<string, Promise<Index>>();
  const load = (repo: string) => {
    if (!loaded.has(repo)) loaded.set(repo, fetch(`${page.dataset.from}${repo}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }));
    return loaded.get(repo)!;
  };

  let ix: Index | null = null, repo = "", command: Command = "refs", name = "", file = -1;
  let map: ReturnType<typeof film> | null = null;

  /** Fills the list with the names that match the filter, or that the chosen file defines. */
  function fill() {
    if (!ix) return;
    const q = filter.value.trim().toLowerCase(), path = file >= 0 ? ix.tree[file].p : "";
    const names = Object.entries(ix.names).filter(([k, v]) => (file < 0 || v.d === file) && k.toLowerCase().includes(q));
    list.replaceChildren(...names.map(([k, v]) => {
      const li = document.createElement("li"), b = document.createElement("button"), a = document.createElement("span"), c = document.createElement("small");
      b.type = "button"; b.dataset.go = k; a.textContent = k; c.textContent = n(v.n); c.title = "uses";
      if (k === name) b.setAttribute("aria-current", "true");
      b.append(a, c); li.append(b);
      return li;
    }));
    only.hidden = file < 0;
    only.querySelector("span")!.textContent = path;
    none.hidden = names.length > 0;
    none.textContent = file >= 0 && !q ? "None of the recorded symbols is defined in this file." : "No recorded symbol matches.";
  }

  function show() {
    if (!ix || !map) return;
    const a = ix.names[name], slug = ix.slug;
    tabs.forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.command === command)));
    list.querySelectorAll("button").forEach((b) => { if (b.dataset.go === name) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
    const flags = { refs: " --limit 40", sym: " --limit 12", read: "", map: " --budget 1500" }[command];
    typed.textContent = command === "map" ? command + flags : `${command} ${name}${flags}`;
    print(out, command === "map" ? ix.map : a[command], command === "map" ? "" : name, (w) => Object.hasOwn(ix!.names, w));
    const title = document.createElement("b");
    title.textContent = command === "map" ? slug : name;
    found.replaceChildren(title, command === "map" ? `${n(ix.tree.length)} of its files are drawn here.` : `${n(a.n)} uses in ${n(a.c)} files. A ${a.k}, defined at ${a.s}.`);
    if (command === "map") map.clear(); else map.inject(a);
    history.replaceState(null, "", command === "map" ? `#${repo}/map` : `#${repo}/${command}/${name}`);
  }

  async function open(to: string, wanted = "") {
    repo = to; file = -1; filter.value = "";
    repos.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.repo === to)));
    about.textContent = "Loading the index…";
    let next: Index;
    try { next = await load(to); } catch {
      loaded.delete(to);
      if (repo === to) about.textContent = "The recorded index did not load. Choose the repository again to retry.";
      return;
    }
    // Another repository was chosen while this one loaded.
    if (repo !== to) return;
    ix = next;
    name = Object.hasOwn(ix.names, wanted) ? wanted : Object.hasOwn(ix.names, starts[to]) ? starts[to] : Object.keys(ix.names)[0];
    if (map) map.load(ix.tree);
    else map = film(get<HTMLCanvasElement>("canvas"), ix.tree, () => ({ left: 24, top: 24, bottom: 96 }));
    const link = document.createElement("a");
    link.href = `https://github.com/${ix.slug}`; link.textContent = ix.slug;
    about.replaceChildren(link, ` at ${ix.commit}: ${n(ix.files)} files, ${n(ix.symbols)} symbols, ${n(ix.edges)} edges. This is recorded output of ${ix.version} for ${Object.keys(ix.names).length} of its most used names. Nothing runs in your browser.`);
    fill(); show();
    list.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }

  const go = (to: string) => { name = to; if (command === "map") command = "refs"; show(); };
  list.addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-go]"); if (b) go(b.dataset.go!); });
  out.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-go]");
    if (!b) return;
    // The list may be filtered down to names without this one.
    if (file >= 0 || filter.value) { file = -1; filter.value = ""; fill(); }
    go(b.dataset.go!);
    out.focus();
    list.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  });
  list.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const all = [...list.querySelectorAll("button")], b = all[all.indexOf(document.activeElement as HTMLButtonElement) + step];
    if (b) { b.focus(); go(b.dataset.go!); }
  });
  filter.addEventListener("input", fill);
  filter.addEventListener("keydown", (e) => { const b = list.querySelector("button"); if (b && (e.key === "Enter" || e.key === "ArrowDown")) { e.preventDefault(); b.focus(); go(b.dataset.go!); } });
  only.querySelector("button")!.addEventListener("click", () => { file = -1; fill(); show(); });
  tabs.forEach((t) => t.addEventListener("click", () => { command = t.dataset.command as Command; show(); }));
  repos.forEach((b) => b.addEventListener("click", () => open(b.dataset.repo!)));

  const under = (e: PointerEvent | MouseEvent) => (map ? map.near(e.clientX, e.clientY) : -1);
  box.addEventListener("pointermove", (e) => { const i = under(e); map?.hover(i); label(tip, box, ix?.tree[i], e); box.style.cursor = i >= 0 ? "pointer" : ""; });
  box.addEventListener("pointerleave", () => { map?.hover(-1); tip.hidden = true; });
  box.addEventListener("click", (e) => { const i = under(e); if (i < 0) return; file = i; filter.value = ""; fill(); map!.point(i); });

  function read() {
    const [r, c, w] = decodeURIComponent(location.hash.slice(1)).split("/");
    if (tabs.some((t) => t.dataset.command === c)) command = c as Command;
    open(repos.some((b) => b.dataset.repo === r) ? r : "hono", w);
  }
  addEventListener("hashchange", read);
  read();
}
