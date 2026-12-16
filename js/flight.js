// Watch visible screen changes only. No form values, account data or navigation delays.
(() => {
  const body = document.body;
  if (body.hasAttribute("data-phoenix")) return;
  body.setAttribute("data-phoenix", "");
  const dashboard = document.getElementById("dashboard");
  const home = document.getElementById("home-toggle");
  const signIn = document.getElementById("login-submit");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let screen;
  let overlay;
  let expires;

  function clearFlight() {
    clearTimeout(expires);
    overlay?.remove();
    overlay = null;
  }

  function update() {
    let next;
    if (dashboard && !dashboard.hidden) next = home?.hidden ? "today" : "progress";
    else if (signIn && !signIn.disabled) next = "login";
    if (!next || next === screen) return;
    screen = next;
    clearFlight();
    if (document.hidden || reduced.matches || document.querySelector("dialog[open]")) return;
    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.className = "phoenix-flight";
    const capsule = new Image();
    capsule.alt = "";
    capsule.src = "assets/flight.png";
    const path = document.createElement("span");
    path.append(capsule);
    layer.append(path);
    overlay = layer;
    layer.addEventListener("animationend", event => {
      if (event.target === layer && overlay === layer) clearFlight();
    });
    body.append(layer);
    expires = setTimeout(clearFlight, 1100);
  }

  const observer = new MutationObserver(update);
  for (const element of [dashboard, home, signIn]) {
    if (element) observer.observe(element, { attributeFilter: ["hidden", "disabled"] });
  }
  document.addEventListener("visibilitychange", clearFlight);
  window.addEventListener("pagehide", clearFlight);
  document.addEventListener("pointerdown", clearFlight, { passive: true });
  update();
})();
