import tree from "../data/tree.json";
import { film, label, still, type Vessel } from "./film";
import { print } from "./output";

/** `n`: uses. `c`: files they are in. `s`: where it is defined. `o`: what bloodmap printed. */
interface Answer { n: number; c: number; f: number[]; d: number; s: string; o: string[] }

export default function vessels(hero: HTMLElement) {
  const form = hero.querySelector("form")!, input = form.querySelector("input")!, out = form.querySelector("pre")!;
  const found = hero.querySelector("#found")!, tip = hero.querySelector<HTMLElement>(".tip")!;
  const picks = [...hero.querySelectorAll<HTMLButtonElement>("[data-pick]")];
  const V = tree as Vessel[];
  // Wide screens keep the left for the words.
  const map = film(hero.querySelector("canvas")!, V, (w) => innerWidth > 56 * 16 ? { left: w * 0.4, top: 60, bottom: 20 } : { left: 12, top: 0, bottom: 0 });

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
    print(out, a.o, key);
    found.textContent = `${a.n} uses in ${a.c} files. Defined at ${a.s}.`;
    map.inject(a);
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value.trim()); });
  input.addEventListener("focus", () => input.select());
  picks.forEach((p) => p.addEventListener("click", () => ask(p.dataset.pick!)));
  answers.then((all) => hero.querySelector("datalist")!.replaceChildren(...Object.keys(all).map((k) => new Option(k)))).catch(() => {});

  hero.addEventListener("pointermove", (e) => {
    const i = (e.target as Element).closest("form, a, button") ? -1 : map.near(e.clientX, e.clientY);
    map.hover(i);
    label(tip, hero, V[i], e);
  });
  hero.addEventListener("pointerleave", () => { map.hover(-1); tip.hidden = true; });

  ask(input.value);

  // Shows each suggested query once, then rests. Any interaction with the hero ends it.
  if (still.matches) return;
  let next = 1;
  const show = setInterval(() => {
    if (document.hidden || scrollY > hero.offsetHeight * 0.6) return;
    ask(picks[next % picks.length].dataset.pick!);
    if (next++ === picks.length) stop();
  }, 4200);
  const stop = () => clearInterval(show);
  for (const kind of ["pointerdown", "keydown", "focusin"]) hero.addEventListener(kind, stop, { once: true });
}
