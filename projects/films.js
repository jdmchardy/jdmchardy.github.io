// Plays each short film while it is on screen. One that somebody has paused stays paused,
// and nothing plays by itself for people who have asked their device for less movement.
(() => {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const watcher = new IntersectionObserver((seen) => {
    for (const { target: film, isIntersecting } of seen) {
      if (isIntersecting) {
        if (!film.dataset.paused) film.play().catch(() => {});
      } else if (!film.paused) {
        film.dataset.leaving = "yes";
        film.pause();
      }
    }
  }, { threshold: 0.5 });
  document.querySelectorAll("video").forEach((film) => {
    film.addEventListener("pause", () => {
      if (film.dataset.leaving) delete film.dataset.leaving; else film.dataset.paused = "yes";
    });
    film.addEventListener("play", () => delete film.dataset.paused);
    watcher.observe(film);
  });
})();
