// The HTML of a Markdown file of this repository. Links to its other files lead to GitHub, or to the
// page made from that file.
const REPO = "https://github.com/codeatspeed/bloodmap";

const PAGES: Record<string, string> = { "/docs/guide.md": "guide/", "/docs/how-it-works.md": "how-it-works/", "/BENCHMARKS.md": "benchmarks/", "/bench/README.md": "benchmarks/" };
/** The parts of bench/README.md that the benchmarks page shows. */
export const SHOWN = ["#accuracy", "#correctness-of-updates"];
const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");

interface File { compiledContent: () => string | Promise<string> }

export const html = async (file: File, folder: string) =>
  (await file.compiledContent())
    .replace(/href="(?![a-z]+:|#)([^"]+)"/g, (_, to: string) => {
      const { pathname, hash } = new URL(to, `https://x/${folder && `${folder}/`}`);
      if (PAGES[pathname] && (pathname !== "/bench/README.md" || SHOWN.includes(hash))) return `href="${base}${PAGES[pathname]}${hash}"`;
      return `href="${REPO}/${/\.\w+$/.test(pathname) ? "blob" : "tree"}/main${pathname}${hash}"`;
    })
    .replace(/<table>/g, '<div class="scroll" tabindex="0" role="region" aria-label="Table"><table>')
    .replace(/<\/table>/g, "</table></div>");

/** The parts under each second-level heading. What stands before the first one is left out. */
export const sections = (text: string) => text.split(/(?=<h2)/).slice(1).map((part) => {
  const [, id, title, rest] = part.match(/^<h2[^>]*id="([^"]*)"[^>]*>([\s\S]*?)<\/h2>([\s\S]*)$/)!;
  return { id, title: title.replace(/<[^>]+>/g, ""), html: rest };
});
