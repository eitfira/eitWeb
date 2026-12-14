// DOM rendering, theme preference, and small formatting helpers.
import { encouragementOptions, milestoneProgress, localDateKey, totalWorkoutDays } from "./workouts.js";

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
const spotlightCards = new WeakSet();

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


function initializeCardSpotlights(root) {
  if (motionReduced || !(window.matchMedia?.("(pointer: fine)").matches ?? false)) return;
  for (const card of root.querySelectorAll(".person-card, .insight-card")) {
    if (spotlightCards.has(card)) continue;
    const glow = card.querySelector(".card-spotlight");
    if (!glow) continue;
    spotlightCards.add(card);
    let frame = 0;
    let x = 0;
    let y = 0;
    card.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      const bounds = card.getBoundingClientRect();
      x = event.clientX - bounds.left;
      y = event.clientY - bounds.top;
      card.classList.add("is-spotlit");
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        glow.style.setProperty("--spotlight-x", x + "px");
        glow.style.setProperty("--spotlight-y", y + "px");
      });
    }, { passive: true });
    card.addEventListener("pointerleave", () => card.classList.remove("is-spotlit"));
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

function encouragementMarkup(latest, senderName, busy, selectedPreset, feedback) {
  const message = latest?.message
    ? `<blockquote class="encouragement-quote">“${escapeHTML(latest.message)}”</blockquote>
       <p class="encouragement-author">— ${escapeHTML(senderName || "Someone who believes in you")}</p>`
    : '<p class="encouragement-empty">A little reminder can brighten the day.</p>';
  const options = encouragementOptions.map((option) =>
    `<option value="${option.id}" ${option.id === selectedPreset ? "selected" : ""}>${escapeHTML(option.text)}</option>`
  ).join("");
  const status = feedback
    ? `<p class="encouragement-status" data-state="${feedback.startsWith("Couldn’t") ? "error" : "success"}" role="status" aria-live="polite">${escapeHTML(feedback)}</p>`
    : "";

  return `<section class="encouragement-panel" aria-label="A note for you">
    <span class="encouragement-glow" aria-hidden="true"></span>
    <div class="encouragement-heading"><p class="eyebrow">A little note</p><span class="encouragement-spark" aria-hidden="true">✦</span></div>
    ${message}
    <form class="encouragement-form" id="encouragement-form" aria-label="Send a short note">
      <label class="visually-hidden" for="encouragement-preset">Choose a message</label>
      <select id="encouragement-preset" name="presetId" ${busy ? "disabled" : ""}>${options}</select>
      <button class="encouragement-send" type="submit" aria-label="Send this message" title="Send this message" ${busy ? "disabled" : ""}>
        <span aria-hidden="true">${busy ? "…" : "↗"}</span>
      </button>
    </form>
    ${status}
  </section>`;
}

function personCard(person, allRecords, currentUid, monthDate, busyUid, requests, partnerView, cycleCounts, encouragement, senderName, encouragementBusy, encouragementPreset, encouragementFeedback) {
  const records = allRecords.filter((record) => record.uid === person.uid && record.done);
  const today = localDateKey();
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
      <span class="card-spotlight" aria-hidden="true"></span>
      <span class="card-spotlight-border" aria-hidden="true"></span>
      <div class="person-heading">
        <div class="person-heading-copy">
          <p class="person-label">${roleLabel}</p>
          <h2 class="person-name">${escapeHTML(person.name)}</h2>
        </div>
        <span class="today-pill ${doneToday ? "is-done" : ""}"><span class="pill-dot" aria-hidden="true"></span>${statusLabel}</span>
      </div>
      ${partnerView ? `<div class="metrics">
        <div class="metric"><span class="metric-value">${cycleTotal}</span><span class="metric-label">This cycle</span></div>
        <div class="metric"><span class="metric-value">${allTimeTotal}</span><span class="metric-label">Total days</span></div>
      </div>` : `<div class="metrics metrics-single">
        <div class="metric"><span class="metric-value">${allTimeTotal}</span><span class="metric-label">Total days</span></div>
      </div>`}
      ${todayButton}
      ${partnerView ? encouragementMarkup(encouragement, senderName, encouragementBusy, encouragementPreset, encouragementFeedback) : ""}
      ${calendarMarkup(person, records, monthDate, currentUid, requests, !partnerView && isCurrentUser)}
    </article>`;
}


function motivationBento(person, allRecords, progress) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const todayKey = localDateKey(today);
  const cycleTotal = progress.counts.get(person.uid) || 0;
  const cycleTarget = progress.target;
  const cycleProgress = Math.min(100, Math.round((cycleTotal / cycleTarget) * 100));
  const completed = new Set(allRecords
    .filter((record) => record.uid === person.uid && record.done)
    .map((record) => record.date));
  const recentDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    const key = localDateKey(date);
    const done = completed.has(key);
    const label = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(date);
    const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date).slice(0, 1);
    return { key, date, done, label, weekday };
  });
  const weekCount = recentDays.filter((day) => day.done).length;
  const weekMessage = weekCount === 0
    ? "One small step is enough to begin."
    : weekCount === 1
      ? "You showed up once. Keep the rhythm going."
      : `You showed up ${weekCount} times. Keep that rhythm going.`;
  const weekMarkup = recentDays.map((day) => `<li class="week-day ${day.done ? "is-done" : ""}" aria-label="${escapeHTML(day.label)}: ${day.done ? "workout done" : "no workout recorded"}">
      <span class="week-day-name" aria-hidden="true">${day.weekday}</span><span class="week-day-mark" aria-hidden="true">${day.done ? "✓" : ""}</span>
    </li>`).join("");

  return `<aside class="motivation-bento" aria-label="Your progress highlights">
    <article class="insight-card cycle-insight">
      <span class="card-spotlight" aria-hidden="true"></span><span class="card-spotlight-border" aria-hidden="true"></span>
      <div class="insight-copy-wrap"><p class="eyebrow">This cycle</p><h3>Every mark moves you forward.</h3><p class="insight-copy">${cycleTarget > 15 ? "Keep going—there’s more ahead." : "Small steps build a strong rhythm."}</p></div>
      <div class="cycle-ring" role="progressbar" aria-label="This cycle" aria-valuemin="0" aria-valuemax="${cycleTarget}" aria-valuenow="${cycleTotal}" style="--cycle-progress: ${cycleProgress}%"><span><strong>${cycleTotal}</strong><small>/ ${cycleTarget}</small></span></div>
    </article>
    <article class="insight-card week-insight">
      <span class="card-spotlight" aria-hidden="true"></span><span class="card-spotlight-border" aria-hidden="true"></span>
      <div><p class="eyebrow">The last 7 days</p><h3>Your week at a glance.</h3><p class="insight-copy">${weekMessage}</p></div>
      <ul class="week-strip" aria-label="Workout activity for the last seven days">${weekMarkup}</ul>
    </article>
  </aside>`;
}

export function renderDashboard({ container, people, records, currentUid, months, busyUid, notice, requests, view = "home", encouragement = null, encouragementBusy = false, encouragementPreset = "proud", encouragementFeedback = "" }) {
  const partnerView = view === "partner";
  const today = localDateKey();
  const visiblePeople = people.filter((person) => partnerView ? person.uid !== currentUid : person.uid === currentUid);
  const partner = people.find((person) => person.uid !== currentUid);
  const progress = milestoneProgress(records, today, people.map((person) => person.uid));
  const cycleTotal = partner ? progress.counts.get(partner.uid) || 0 : 0;
  const countBadge = document.getElementById("partner-cycle-count");
  if (countBadge) countBadge.textContent = String(cycleTotal);

  const ownPerson = people.find((person) => person.uid === currentUid);
  const outcome = progress.outcome;
  const incomingNote = encouragement?.toUid === currentUid ? encouragement : null;
  const senderName = people.find((person) => person.uid === incomingNote?.fromUid)?.name || partner?.name || "";
  const wonToday = !partnerView && outcome?.type === "winner" && outcome.winnerUid === currentUid;
  const lostToday = !partnerView && outcome?.type === "winner" && outcome.winnerUid !== currentUid;
  const drawnToday = !partnerView && outcome?.type === "draw";
  document.body.dataset.milestone = wonToday ? "winner" : lostToday ? "fresh-start" : drawnToday ? "draw" : "";
  const partnerButton = document.getElementById("partner-toggle");
  if (partnerButton) partnerButton.classList.toggle("is-celebrating", lostToday);

  const milestoneMessage = document.getElementById("milestone-message");
  if (milestoneMessage) {
    milestoneMessage.textContent = wonToday
      ? "15-day milestone complete."
      : lostToday
        ? "A fresh 15-day milestone begins today."
        : drawnToday
          ? "Keep going. There’s more ahead."
          : "";
    milestoneMessage.hidden = !milestoneMessage.textContent;
    milestoneMessage.dataset.state = wonToday ? "complete" : lostToday ? "fresh" : drawnToday ? "continue" : "";
  }
  const confetti = document.getElementById("milestone-confetti");
  if (confetti) confetti.hidden = !wonToday;

  const mainCard = visiblePeople.map((person) => {
    const selectedMonth = months[person.uid] || new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    return personCard(person, records, currentUid, selectedMonth, busyUid, requests, partnerView, progress.counts, partnerView ? incomingNote : null, senderName, encouragementBusy, encouragementPreset, encouragementFeedback);
  }).join("");
  container.innerHTML = mainCard + (!partnerView && ownPerson ? motivationBento(ownPerson, records, progress) : "");

  const noticeElement = document.getElementById("dashboard-notice");
  noticeElement.textContent = notice || "";
  noticeElement.hidden = !notice;
  revealCards(container);
  initializeMagneticButtons(container);
  initializeCardSpotlights(container);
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
