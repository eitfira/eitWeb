import { localDateKey, shiftDay, milestoneProgress } from "./progress.js";

export const byId = id => document.getElementById(id);
const dayFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });
const monthFormat = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dateAtNoon = key => new Date(key + "T12:00:00");
export const pretty = key => dayFormat.format(dateAtNoon(key));
export function message(id, value = "") {
  const el = byId(id);
  if (el.textContent !== value) el.textContent = value;
  el.hidden = !value;
}

byId("weekdays").innerHTML = weekdays.map(day => "<span>" + day + "</span>").join("");

// Keep controls and focus stable on live snapshots that don't change this month.
function calendar(month, today, days, pending, editable) {
  byId("month").textContent = monthFormat.format(month);
  const year = month.getFullYear();
  const length = new Date(year, month.getMonth() + 1, 0).getDate();
  const grid = byId("days");
  const cells = [];
  let visiblePending = false;
  for (let day = 1; day <= length; day++) {
    const key = localDateKey(new Date(year, month.getMonth(), day));
    const done = days.has(key);
    const waiting = pending.has(key);
    visiblePending ||= waiting;
    const tag = editable && key < today ? "button" : "span";
    const state = [done && "done", waiting && "waiting", key === today && "today", key > today && "future"].filter(Boolean).join(" ");
    const label = pretty(key) + (done ? ", done" : key > today ? "" : ", no workout") + (waiting ? ", pending" : "");
    const start = day === 1 ? 'style="grid-column:' + (month.getDay() + 1) + '"' : "";
    const action = tag === "button" ? (waiting ? "View request for " : "Request a change for ") : "";
    cells.push(`<${tag} class="${state}" data-day="${key}" ${start} aria-label="${action}${label}" ${key === today ? 'aria-current="date"' : ""}>${day}</${tag}>`);
  }
  byId("pending-key").hidden = !visiblePending;
  const html = cells.join("");
  if (grid.source === html) return;
  const focus = document.activeElement?.dataset.day;
  grid.innerHTML = grid.source = html;
  if (focus) grid.querySelector('[data-day="' + focus + '"]')?.focus({ preventScroll: true });
}

function week(today, days) {
  let total = 0;
  const strip = [];
  for (let i = -6; i <= 0; i++) {
    const key = shiftDay(today, i);
    const done = days.has(key);
    const date = dateAtNoon(key);
    if (done) total++;
    strip.push(`<li class="${done ? "done" : ""}" aria-label="${pretty(key)}, ${done ? "done" : "no workout"}">
      ${weekdays[date.getDay()].slice(0, 2)}<span>${done ? "✓" : date.getDate()}</span></li>`);
  }
  byId("strip").innerHTML = strip.join("");
  message("week-count", total + (total === 1 ? " workout" : " workouts"));
}

function celebrate(result, uid) {
  const won = result?.uid === uid;
  const layer = byId("confetti");
  layer.hidden = !won;
  byId("partner-toggle").classList.toggle("spark", Boolean(result && !won));
  message("milestone-message", !result ? "" : won
    ? result.target + " workouts complete!" : "A fresh 15 starts today.");
  if (won && !layer.childElementCount) {
    for (let i = 0; i < 38; i++) {
      const piece = document.createElement("i");
      piece.style.left = (i * 37 % 100) + "%";
      piece.style.top = (i * 23 % 98) + "%";
      piece.style.animationDelay = -(i % 11) + "s";
      piece.style.rotate = i * 71 + "deg";
      layer.append(piece);
    }
  }
}

export function dashboard(state) {
  const paint = () => paintDashboard(state);
  if (!window.eitFlight?.switchView(state.privateView, paint)) paint();
}

function paintDashboard({ today, uid, other, privateView, records, names, month, saving, requests, loadingEdits }) {
  const shown = privateView ? other : uid;
  const { counts, days, target, result } = milestoneProgress(records, today, [uid, other]);
  const history = days.get(shown);
  const count = counts.get(shown);
  const done = history.has(today);
  const pending = new Set(requests.filter(r => r.fromUid === shown && r.status === "pending").map(r => r.date));
  message("date", dateAtNoon(today).toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" }));
  message("scope", privateView ? "Progress" : "Today");
  message("signed-in-as", names[uid]);
  message("name", names[shown]);
  message("partner-cycle-count", String(counts.get(other)));
  byId("partner-toggle").setAttribute("aria-label", "Open progress " + counts.get(other));
  byId("partner-toggle").disabled = false;
  byId("partner-toggle").hidden = privateView;
  byId("home-toggle").hidden = !privateView;
  byId("requests-toggle").disabled = loadingEdits;
  message("total", String(history.size));
  message("status", done ? "Done today" : "Not yet");
  byId("status").classList.toggle("done", done);
  const mark = byId("mark");
  mark.hidden = privateView;
  mark.disabled = saving;
  mark.classList.toggle("undo", done);
  mark.firstElementChild.textContent = saving ? "Saving…" : done ? "Undo today’s workout" : "Mark today as done";
  message("count", String(count));
  message("target", "/ " + target);
  byId("ring").style.setProperty("--progress", count / target * 100 + "%");
  byId("ring").setAttribute("aria-valuenow", count);
  byId("ring").setAttribute("aria-valuemax", target);
  message("cycle-copy", count === target ? "All " + target + " workouts logged." :
    count === 0 ? "One workout to get started." : (target - count) + " to go.");
  byId("ring").classList.toggle("compact", target >= 100);
  week(today, history);
  calendar(month, today, history, pending, !privateView && !loadingEdits);
  celebrate(privateView ? null : result, uid);
  byId("loading").hidden = true;
  byId("dashboard").hidden = false;
}

// Use DOM properties for request identifiers. Only pending items are presented.
export function inbox(items, uid, unlocked, busy) {
  const list = byId("requests");
  const pending = items.filter(r => r.status === "pending").sort((a,b) => b.date.localeCompare(a.date));
  const received = pending.filter(r => r.toUid === uid);
  message("request-count", received.length ? String(received.length) : "");
  if (!byId("requests-panel").open) return;
  const focused = document.activeElement;
  const index = [...list.querySelectorAll("button")].indexOf(focused);
  list.replaceChildren();
  if (!pending.length) list.textContent = "No edits pending.";
  for (const item of pending) {
    const incoming = item.toUid === uid;
    if (incoming && !unlocked) continue;
    const article = document.createElement("article");
    article.textContent = pretty(item.date) + " · " + (item.done ? "Add workout" : "Remove workout");
    const actions = document.createElement("div");
    if (incoming) {
      for (const label of ["Approve", "Decline"]) {
        const button = document.createElement("button");
        button.textContent = label;
        button.disabled = busy;
        button.dataset.request = item.id;
        button.dataset.decision = label;
        actions.append(button);
      }
    } else actions.textContent = "Awaiting approval";
    article.append(actions);
    list.append(article);
  }
  if (received.length && !unlocked) {
    const review = document.createElement("button");
    review.id = "review";
    review.textContent = "Review pending edits (" + received.length + ")";
    list.prepend(review);
  }
  if (index >= 0) (list.querySelectorAll("button")[index] || byId("requests-panel").querySelector(".close")).focus();
}
