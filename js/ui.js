// DOM rendering, theme preference, and small formatting helpers.
import { countMonth, currentStreak, localDateKey, monthKey } from "./workouts.js";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function initializeTheme(button) {
  const saved = localStorage.getItem("eitWeb-theme");
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  setTheme(saved || (prefersDark ? "dark" : "light"), button);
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

function calendarMarkup(person, records, monthDate, currentUid, requests) {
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
    const content = person.uid === currentUid && date < today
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

function personCard(person, allRecords, currentUid, monthDate, busyUid, requests) {
  const records = allRecords.filter((record) => record.uid === person.uid && record.done);
  const today = localDateKey();
  const doneToday = records.some((record) => record.date === today);
  const isCurrentUser = person.uid === currentUid;
  const roleLabel = person.role === "me" ? "ME" : "HER";
  const statusLabel = doneToday ? "Done today" : "Not yet";
  const streak = currentStreak(records, today);
  const monthTotal = countMonth(records, monthKey());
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
        <div class="metric"><span class="metric-value">${streak}</span><span class="metric-label">${streak === 1 ? "Day" : "Days"} in a row</span></div>
        <div class="metric"><span class="metric-value">${monthTotal}</span><span class="metric-label">This month</span></div>
      </div>
      ${todayButton}
      ${calendarMarkup(person, records, monthDate, currentUid, requests)}
    </article>`;
}

export function renderDashboard({ container, people, records, currentUid, months, busyUid, notice, requests }) {
  // Put the signed-in person's card first on desktop and mobile, while each
  // profile keeps its permanent ME or HER identity label.
  const orderedPeople = [...people].sort((first, second) => {
    if (first.uid === currentUid) return -1;
    if (second.uid === currentUid) return 1;
    return 0;
  });

  container.innerHTML = orderedPeople.map((person) => {
    const selectedMonth = months[person.uid] || new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    return personCard(person, records, currentUid, selectedMonth, busyUid, requests);
  }).join("");

  const noticeElement = document.getElementById("dashboard-notice");
  noticeElement.textContent = notice || "";
  noticeElement.hidden = !notice;
}

export function renderRequests({ container, requests, people, currentUid, busy }) {
  const pending = requests.filter((request) => request.status === "pending");
  const senderName = (uid) => people.find((person) => person.uid === uid)?.name || "Your partner";
  const badge = document.getElementById("request-count");
  const received = pending.filter((request) => request.toUid === currentUid);
  badge.textContent = received.length ? String(received.length) : "";
  badge.hidden = received.length === 0;
  const sent = requests.filter((request) => request.fromUid === currentUid).sort((a,b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  container.innerHTML = `<div class="requests-header"><div><p class="eyebrow">Shared decisions</p><h2 id="requests-title">Past day requests</h2></div><button class="icon-button dialog-close" type="button" id="close-requests" aria-label="Close requests">×</button></div>
    <section><h3>Needs your decision ${received.length ? `(${received.length})` : ""}</h3>${received.length ? received.map((item) => `<article class="request-item"><p><strong>${escapeHTML(senderName(item.fromUid))}</strong> asks to ${item.done ? "mark" : "remove"} the workout for <strong>${escapeHTML(item.date)}</strong>.</p><div><button type="button" data-request="${item.id}" data-decision="approve" ${busy ? "disabled" : ""}>Approve</button><button type="button" data-request="${item.id}" data-decision="decline" ${busy ? "disabled" : ""}>Decline</button></div></article>`).join("") : `<p class="requests-empty">No requests waiting for you.</p>`}</section>
    <section><h3>Your requests</h3>${sent.length ? sent.map((item) => `<p class="request-history">${escapeHTML(item.date)} · ${item.done ? "Mark workout" : "Remove workout"} · <span>${item.status === "pending" ? `Waiting for ${escapeHTML(senderName(item.toUid))}` : escapeHTML(item.status)}</span></p>`).join("") : `<p class="requests-empty">Requests you send will appear here.</p>`}</section>`;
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
