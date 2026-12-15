// Keep native touch and trackpad inertia. Ease discrete wheel steps only.
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const fine = matchMedia("(pointer: fine)");

function enableMotion() {
  let target = 0;
  let frame = 0;
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function tick() {
    if (reduced.matches || document.querySelector("dialog[open]")) return stop();
    target = Math.min(target, Math.max(0, document.documentElement.scrollHeight - innerHeight));
    const delta = target - scrollY;
    if (Math.abs(delta) < 3) {
      scrollTo(0, target);
      return stop();
    }
    scrollTo(0, scrollY + delta * 0.23);
    frame = requestAnimationFrame(tick);
  }
  window.addEventListener("wheel", event => {
    if (!fine.matches || reduced.matches || !event.cancelable || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.deltaX || document.querySelector("dialog[open]") ||
        (!event.deltaMode && Math.abs(event.deltaY) < 90)) return stop();
    const step = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    event.preventDefault();
    target = Math.max(0, (frame ? target : scrollY) + event.deltaY * step);
    if (!frame) frame = requestAnimationFrame(tick);
  }, { passive: false });
  for (const event of ["keydown", "pointerdown", "touchstart"]) window.addEventListener(event, stop, { passive: true });
  window.addEventListener("scroll", () => {
    if (!reduced.matches) document.body.style.setProperty("--depth", -Math.min(scrollY * .04, 42) + "px");
  }, { passive: true });

  const cards = document.querySelectorAll(".card");
  if ("IntersectionObserver" in window && !reduced.matches) {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting);
      visible.forEach(({ target: card }, index) => {
        observer.unobserve(card);
        card.style.setProperty("--delay", (index * 60) + "ms");
        card.classList.add("arrive");
      });
    });
    cards.forEach(card => observer.observe(card));
  }
  for (const element of document.querySelectorAll(".card, .primary-button, .login-card")) {
    const button = element.matches("button");
    let pointerFrame;
    element.addEventListener("pointermove", event => {
      if (reduced.matches || !fine.matches || event.pointerType !== "mouse") return;
      cancelAnimationFrame(pointerFrame);
      pointerFrame = requestAnimationFrame(() => {
        const rect = element.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        element.style.setProperty("--x", (button ? (x / rect.width - .5) * 6 : x) + "px");
        element.style.setProperty("--y", (button ? (y / rect.height - .5) * 4 : y) + "px");
      });
    });
    element.addEventListener("pointerleave", () => {
      cancelAnimationFrame(pointerFrame);
      if (button) {
        element.style.removeProperty("--x");
        element.style.removeProperty("--y");
      }
    });
  }
}

export function initializeTheme(button) {
  const key = "eitWeb-theme";
  let dark = true;
  try { dark = localStorage.getItem(key) !== "light"; } catch { /* Storage may be disabled. */ }
  function apply() {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#08090d" : "#faf6f3";
    button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  }
  apply();
  button.onclick = () => {
    dark = !dark;
    apply();
    try { localStorage.setItem(key, document.documentElement.dataset.theme); } catch { /* Session only. */ }
  };
  enableMotion();
}
