// Turns the film into its negative and back, and remembers it.
const page = document.documentElement;
for (const button of document.querySelectorAll<HTMLButtonElement>(".invert")) {
  const say = () => button.setAttribute("aria-pressed", String(page.dataset.film === "negative"));
  say();
  button.addEventListener("click", () => {
    page.dataset.film = page.dataset.film === "negative" ? "positive" : "negative";
    localStorage.setItem("film", page.dataset.film);
    say();
    document.dispatchEvent(new Event("film"));
  });
}
