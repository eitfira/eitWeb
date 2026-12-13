// DOM rendering, theme preference, and small formatting helpers.
import { cycleWorkoutCounts, localDateKey, totalWorkoutDays } from "./workouts.js";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
let motionInitialized = false;
let motionReduced = false;
let revealObserver = null;
let scrollFrame = 0;
let wheelFrame = 0;
let wheelCurrent = 0;
let wheelTarget = 0;
let pointerFrame = 0;
let pointerX = 0;
let pointerY = 0;
const revealedRoles = new Set();
const magneticButtons = new WeakSet();

// Use native scrolling and compositor-friendly transforms for motion.
function initializeMotion() {
  if (motionInitialized) return;
  motionInitialized = true;
  motionReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  if (motionReduced) return;

  initializeInertiaScrolling();

  if ("IntersectionObserver" in window) {
    revealObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const role = entry.target.dataset.role;
        if (role) revealedRoles.add(role);
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -5% 0px" });
  }

  window.addEventListener("scroll", () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      const offset = -Math.min(46, window.scrollY * 0.035);
      document.documentElement.style.setProperty("--bg-parallax", offset + "px");
    });
  }, { passive: true });

  const hasFinePointer = window.matchMedia?.("(pointer: fine)").matches ?? false;
  if (hasFinePointer) {
    window.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (pointerFrame) return;
      pointerFrame = requestAnimationFrame(() => {
        pointerFrame = 0;
        document.documentElement.style.setProperty("--pointer-x", pointerX + "px");
        document.documentElement.style.setProperty("--pointer-y", pointerY + "px");
      });
    }, { passive: true });
    initializeMagneticButtons(document);
  }
}

function initializeInertiaScrolling() {
  // Add gentle wheel easing on mouse/trackpad desktops. Touch devices keep their
  // native momentum scrolling, which is more responsive and battery efficient.
  if (motionReduced || !(window.matchMedia?.("(pointer: fine)").matches ?? false)) return;

  wheelCurrent = window.scrollY;
  wheelTarget = wheelCurrent;

  const animateWheel = () => {
    const distance = wheelTarget - wheelCurrent;
    wheelCurrent += distance * 0.16;
    window.scrollTo(0, wheelCurrent);

    if (Math.abs(distance) < 0.6) {
      wheelCurrent = wheelTarget;
      window.scrollTo(0, wheelTarget);
      document.documentElement.classList.remove("is-wheel-smoothing");
      wheelFrame = 0;
      return;
    }
    wheelFrame = requestAnimationFrame(animateWheel);
  };

  window.addEventListener("wheel", (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || Math.abs(event.deltaY) < 0.1) return;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    if (event.target instanceof Element && event.target.closest("dialog[open], input, textarea, select, [contenteditable='true']")) return;

    if (!wheelFrame) {
      wheelCurrent = window.scrollY;
      wheelTarget = wheelCurrent;
    }
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight
        : 1;
    const maximum = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const nextTarget = Math.min(maximum, Math.max(0, wheelTarget + event.deltaY * unit));
    if (nextTarget === wheelTarget) return;

    event.preventDefault();
    wheelTarget = nextTarget;
    if (!wheelFrame) {
      wheelCurrent = window.scrollY;
      document.documentElement.classList.add("is-wheel-smoothing");
      wheelFrame = requestAnimationFrame(animateWheel);
    }
  }, { passive: false });
}

function initializeMagneticButtons(root) {
  if (motionReduced || !(window.matchMedia?.("(pointer: fine)").matches ?? false)) return;
  for (const button of root.querySelectorAll(".primary-button")) {
    if (magneticButtons.has(button)) continue;
    magneticButtons.add(button);

    button.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || button.disabled) return;
      const bounds = button.getBoundingClientRect();
      const x = ((event.clientX - bounds.left - bounds.width / 2) / bounds.width) * 5;
      const y = ((event.clientY - bounds.top - bounds.height / 2) / bounds.height) * 3;
      button.classList.add("is-magnetic-active");
      button.style.setProperty("--mag-x", x.toFixed(1) + "px");
      button.style.setProperty("--mag-y", y.toFixed(1) + "px");
    });

    const returnToRest = () => {
      button.classList.remove("is-magnetic-active");
      button.style.setProperty("--mag-x", "0px");
      button.style.setProperty("--mag-y", "0px");
    };
    button.addEventListener("pointerleave", returnToRest);
    button.addEventListener("pointercancel", returnToRest);
  }
}

function revealCards(container) {
  if (!revealObserver) {
    container.querySelectorAll(".person-card").forEach((card) => card.classList.add("is-visible"));
    return;
  }

  revealObserver.disconnect();
  for (const card of container.querySelectorAll(".person-card")) {
    if (revealedRoles.has(card.dataset.role)) card.classList.add("is-visible");
    else revealObserver.observe(card);
  }
}

export function initializeTheme(button) {
  const saved = localStorage.getItem("eitWeb-theme");
  setTheme(saved || "dark", button);
  initializeMotion();
  initializeMagneticButtons(document);
  button.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(next, button);
  });
}

function setTheme(theme, button) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("eitWeb-theme", theme);
  const isDark = theme === "dark";
  button.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  button.querySelector(".theme-icon").textContent = isDark ? "☀" : "☾";
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function calendarMarkup(person, records, monthDate, currentUid, requests, allowPastChange) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const completed = new Set(records.filter((record) => record.done).map((record) => record.date));
  const today = localDateKey();
  const title = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(monthDate);
  let cells = weekdays.map((day) => `<span class="weekday" role="columnheader">${day}</span>`).join("");

  for (let blank = 0; blank < firstDay; blank += 1) {
    cells += '<span class="calendar-empty" aria-hidden="true"></span>';
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = localDateKey(new Date(year, month, day));
    const isDone = completed.has(date);
    const pending = requests.some((request) => request.fromUid === person.uid && request.date === date && request.status === "pending");
    const classes = ["calendar-day", isDone ? "is-done" : "", date === today ? "is-today" : "", date > today ? "is-future" : "", pending ? "has-request" : ""]
      .filter(Boolean)
      .join(" ");
    const label = `${person.name}, ${new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" }).format(new Date(year, month, day))}: ${isDone ? "workout done" : "no workout recorded"}`;
    const content = allowPastChange && person.uid === currentUid && date < today
      ? `<button class="calendar-day-button" type="button" data-action="past-day" data-uid="${person.uid}" data-date="${date}" aria-label="Request a change for ${escapeHTML(label)}">${day}</button>`
      : `<span class="calendar-day-label">${day}</span>`;
    cells += `<span class="${classes}" role="gridcell" aria-label="${escapeHTML(label)}">${content}</span>`;
  }

  return `
    <section class="calendar-section" aria-label="${escapeHTML(person.name)}'s monthly calendar">
      <div class="calendar-heading">
        <h3>Monthly calendar</h3>
        <div class="month-switcher" aria-label="Choose calendar month">
          <button class="month-button" type="button" data-action="month" data-uid="${person.uid}" data-delta="-1" aria-label="Previous month">‹</button>
          <span class="month-title">${escapeHTML(title)}</span>
          <button class="month-button" type="button" data-action="month" data-uid="${person.uid}" data-delta="1" aria-label="Next month">›</button>
        </div>
      </div>
      <div class="calendar-grid" role="grid" aria-label="${escapeHTML(title)}">${cells}</div>
      <p class="calendar-legend"><span class="legend-swatch" aria-hidden="true"></span> Workout done</p>
    </section>`;
}

function personCard(person, allRecords, currentUid, monthDate, busyUid, requests, partnerView) {
  const records = allRecords.filter((record) => record.uid === person.uid && record.done);
  const today = localDateKey();
  const cycleCounts = cycleWorkoutCounts(allRecords, today);
  const doneToday = records.some((record) => record.date === today);
  const isCurrentUser = person.uid === currentUid;
  const roleLabel = partnerView ? "PROGRESS" : "TODAY";
  const statusLabel = doneToday ? "Done today" : "Not yet";
  const cycleTotal = cycleCounts.get(person.uid) || 0;
  const allTimeTotal = totalWorkoutDays(records);
  const isBusy = busyUid === person.uid;
  const todayButton = isCurrentUser
    ? `<button class="primary-button mark-button ${doneToday ? "is-undo" : ""}" type="button" data-action="toggle" data-uid="${person.uid}" ${isBusy ? "disabled" : ""}>
        <span>${isBusy ? "Saving…" : doneToday ? "Undo today’s mark" : "Mark today as done"}</span><span class="mark-arrow" aria-hidden="true">${doneToday ? "↶" : "→"}</span>
      </button>`
    : '<p class="read-only-note"><span class="lock-mark" aria-hidden="true">⌑</span> Only they can update this card.</p>';

  return `
    <article class="person-card" data-role="${person.role}">
      <div class="person-heading">
        <div class="person-heading-copy">
          <p class="person-label">${roleLabel}</p>
          <h2 class="person-name">${escapeHTML(person.name)}</h2>
        </div>
        <span class="today-pill ${doneToday ? "is-done" : ""}"><span class="pill-dot" aria-hidden="true"></span>${statusLabel}</span>
      </div>
      <div class="metrics">
        <div class="metric"><span class="metric-value">${cycleTotal}</span><span class="metric-label">This cycle</span></div>
        <div class="metric"><span class="metric-value">${allTimeTotal}</span><span class="metric-label">Total days</span></div>
      </div>
      ${todayButton}
      ${calendarMarkup(person, records, monthDate, currentUid, requests, !partnerView && isCurrentUser)}
    </article>`;
}

export function renderDashboard({ container, people, records, currentUid, months, busyUid, notice, requests, view = "home" }) {
  const partnerView = view === "partner";
  const visiblePeople = people.filter((person) => partnerView ? person.uid !== currentUid : person.uid === currentUid);
  const partner = people.find((person) => person.uid !== currentUid);
  const cycleTotal = partner ? cycleWorkoutCounts(records, localDateKey()).get(partner.uid) || 0 : 0;
  const countBadge = document.getElementById("partner-cycle-count");
  if (countBadge) countBadge.textContent = String(cycleTotal);

  container.innerHTML = visiblePeople.map((person) => {
    const selectedMonth = months[person.uid] || new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    return personCard(person, records, currentUid, selectedMonth, busyUid, requests, partnerView);
  }).join("");

  const noticeElement = document.getElementById("dashboard-notice");
  noticeElement.textContent = notice || "";
  noticeElement.hidden = !notice;
  revealCards(container);
  initializeMagneticButtons(container);
}

export function renderRequests({ container, requests, people, currentUid, busy }) {
  const pending = requests.filter((request) => request.status === "pending");
  const senderName = (uid) => people.find((person) => person.uid === uid)?.name || "Your partner";
  const badge = document.getElementById("request-count");
  const received = pending.filter((request) => request.toUid === currentUid);
  badge.textContent = received.length ? String(received.length) : "";
  badge.hidden = received.length === 0;
  container.innerHTML = `<div class="requests-header"><div><p class="eyebrow">Shared decisions</p><h2 id="requests-title">Past day requests</h2></div><button class="icon-button dialog-close" type="button" id="close-requests" aria-label="Close requests">×</button></div>
    <section><h3>Needs your decision ${received.length ? `(${received.length})` : ""}</h3>${received.length ? received.map((item) => `<article class="request-item"><p><strong>${escapeHTML(senderName(item.fromUid))}</strong> asks to ${item.done ? "mark" : "remove"} the workout for <strong>${escapeHTML(item.date)}</strong>.</p><div><button type="button" data-request="${item.id}" data-decision="approve" ${busy ? "disabled" : ""}>Approve</button><button type="button" data-request="${item.id}" data-decision="decline" ${busy ? "disabled" : ""}>Decline</button></div></article>`).join("") : `<p class="requests-empty">No requests waiting for you.</p>`}</section>`;
  container.querySelector("#close-requests").addEventListener("click", () => {
    if (typeof container.close === "function" && container.open) container.close();
    else container.removeAttribute("open");
  });
}

export function changeMonth(monthDate, delta) {
  return new Date(monthDate.getFullYear(), monthDate.getMonth() + delta, 1);
}

export function showSetupError(message) {
  const loading = document.getElementById("loading-state");
  if (loading) loading.remove();
  const notice = document.getElementById("dashboard-notice");
  notice.textContent = message;
  notice.hidden = false;
}
