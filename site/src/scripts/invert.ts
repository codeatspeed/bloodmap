// Turns the film into its dark negative and back, and remembers it.
const page = document.documentElement;
for (const button of document.querySelectorAll<HTMLButtonElement>(".invert")) {
  const say = () => { button.querySelector("span")!.textContent = page.dataset.film === "negative" ? "Light" : "Dark"; };
  say();
  button.addEventListener("click", () => {
    page.dataset.film = page.dataset.film === "negative" ? "positive" : "negative";
    localStorage.setItem("film", page.dataset.film);
    say();
    document.dispatchEvent(new Event("film"));
  });
}
