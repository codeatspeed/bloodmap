// Prints recorded output into a <pre>: places grey, the queried name red, and other known names as links.
const span = (cls: string, text: string) => { const s = document.createElement("span"); s.className = cls; s.textContent = text; return s; };

export function print(out: HTMLElement, lines: string[], name = "", known?: (word: string) => boolean) {
  out.replaceChildren(...lines.flatMap((line) => {
    const cut = /^[^\s|]+:\d+(-\d+)? \| /.test(line) ? line.indexOf(" | ") : 0;
    const parts: Node[] = cut ? [span("loc", line.slice(0, cut))] : [];
    if (/^(\.\.\. \d+ more|\(\d+ more lines)/.test(line) || line.startsWith("--- ")) return [span("loc", line + "\n")];
    for (const word of line.slice(cut).split(/([A-Za-z_$][\w$]*)/)) {
      if (!word) continue;
      if (word === name) parts.push(span("hit", word));
      else if (known?.(word)) { const b = document.createElement("button"); b.type = "button"; b.className = "go"; b.dataset.go = word; b.textContent = word; parts.push(b); }
      else parts.push(document.createTextNode(word));
    }
    parts.push(document.createTextNode("\n"));
    return parts;
  }));
  out.scrollTop = 0; out.scrollLeft = 0;
}
