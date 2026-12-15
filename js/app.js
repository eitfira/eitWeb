import { observeAuth, signOutUser, friendlyAuthError } from "./auth.js";
import { loadName, uids, saveToday, requestChange, decideChange, watchRequests, watchWorkouts } from "./workouts.js";
import { localDateKey } from "./progress.js";
import { byId, dashboard, inbox, message, pretty } from "./ui.js";
import { initializeTheme } from "./motion.js";

initializeTheme(byId("theme-toggle"));
// Retire previously bookmarked view URLs. The unlock lasts only in this visible page.
if (location.search || location.hash) history.replaceState(null, "", location.pathname);
const gate = byId("progress-access");
const input = byId("progress-access-entry");
const panel = byId("requests-panel");
const edit = byId("past-day-dialog");
const startMonth = date => new Date(date.getFullYear(), date.getMonth(), 1);
const state = {
  today: localDateKey(), month: startMonth(new Date()), privateView: false,
  names: {}, requests: [], records: null, loadingEdits: true, saving: false,
};
let draft;
let sending = false;
let deciding = false;
let reviewOnly = false;
let toastTimer;
let midnight;
const loadTimer = setTimeout(() => fail({ code: "unavailable" }), 15000);
let stops = [];

function render() {
  if (!state.records || !state.names[state.uid]) return;
  clearTimeout(loadTimer);
  dashboard(state);
  inbox(state.requests, state.uid, state.privateView || reviewOnly, deciding);
}

function notify(text) {
  clearTimeout(toastTimer);
  message("notice", text);
  toastTimer = setTimeout(() => message("notice"), 5000);
}

function fail(error) {
  clearTimeout(loadTimer);
  byId("loading").hidden = true;
  byId("error").hidden = false;
  byId("error").querySelector("span").textContent = "Couldn’t sync. " + friendlyAuthError(error);
}
byId("retry").onclick = () => location.reload();
window.addEventListener("offline", () => notify("Offline. Reconnect to save your changes."));
window.addEventListener("online", () => notify("Back online."));

function rollover() {
  const now = new Date();
  const key = localDateKey(now);
  if (state.today !== key) {
    if (localDateKey(state.month).slice(0, 7) === state.today.slice(0, 7)) state.month = startMonth(now);
    state.today = key;
    render();
  }
  clearTimeout(midnight);
  midnight = setTimeout(rollover, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now + 50);
}
rollover();

function home() {
  document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
  input.value = "";
  reviewOnly = false;
  byId("requests").replaceChildren();
  if (state.privateView) {
    state.privateView = false;
    state.month = startMonth(new Date());
    render();
  }
}

window.addEventListener("pagehide", home);
window.addEventListener("pageshow", rollover);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) home();
  else rollover();
});

function openPanel() {
  message("decision-status");
  panel.showModal();
  inbox(state.requests, state.uid, state.privateView || reviewOnly, deciding);
}

function unlock(review) {
  if (panel.open) panel.close();
  gate.dataset.review = String(review);
  input.value = "";
  gate.showModal();
  input.focus();
}
byId("partner-toggle").onclick = () => unlock(false);
byId("home-toggle").onclick = home;
byId("requests-toggle").onclick = openPanel;
gate.onclose = () => { input.value = ""; };
panel.onclose = () => {
  if (panel.open) return;
  reviewOnly = false;
  byId("requests").replaceChildren();
};
byId("progress-access-form").onsubmit = event => {
  event.preventDefault();
  const ok = input.value === "2007";
  input.value = "";
  gate.close();
  if (!ok) {
    home();
    state.month = startMonth(new Date());
    render();
    return;
  }
  if (gate.dataset.review === "true") {
    reviewOnly = true;
    openPanel();
  } else {
    state.privateView = true;
    state.month = startMonth(new Date());
    render();
    byId("home-toggle").focus({ preventScroll: true });
  }
};

for (const dialog of [gate, panel, edit]) {
  dialog.addEventListener("click", event => {
    if (event.target.closest(".close, #cancel")) dialog.close();
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
}

byId("sign-out").onclick = async event => {
  home();
  const button = event.currentTarget;
  button.disabled = true;
  try { await signOutUser(); }
  catch (error) {
    notify(friendlyAuthError(error));
    button.disabled = false;
  }
};

for (const [id, delta] of [["prev", -1], ["next", 1], ["this-month", 0]]) {
  byId(id).onclick = () => {
    const month = state.month;
    state.month = delta ? new Date(month.getFullYear(), month.getMonth() + delta, 1) : startMonth(new Date());
    render();
  };
}

function doneOn(date) {
  return state.records.some(record => record.uid === state.uid && record.date === date && record.done);
}

byId("mark").onclick = async () => {
  if (state.privateView || state.saving || !state.records) return;
  const date = localDateKey();
  if (date !== state.today) {
    rollover();
    notify("It’s a new day. Check today’s entry before saving.");
    return;
  }
  state.saving = true;
  render();
  try {
    const done = !doneOn(date);
    await saveToday(state.uid, date, done);
    notify(done ? "Workout logged." : "Workout removed.");
  } catch (error) {
    notify("Couldn’t save. " + friendlyAuthError(error));
  } finally {
    state.saving = false;
    render();
  }
};

byId("days").onclick = event => {
  const date = event.target.closest("button")?.dataset.day;
  if (!date || state.privateView || date >= localDateKey()) return;
  if (sending) return notify("Finishing your last request…");
  if (state.requests.some(r => r.fromUid === state.uid && r.date === date && r.status === "pending")) {
    openPanel();
    return;
  }
  draft = { date, done: !doneOn(date) };
  message("past-title", (draft.done ? "Add a workout for " : "Remove the workout for ") + pretty(date) + "?");
  message("past-error");
  edit.showModal();
};

byId("send").onclick = async () => {
  if (!draft || sending) return;
  const { date, done } = draft;
  sending = true;
  byId("send").disabled = true;
  message("send", "Sending…");
  try {
    await requestChange(state.uid, state.other, date, done);
    edit.close();
    notify("Edit requested for " + pretty(date) + ".");
  } catch (error) {
    if (edit.open) message("past-error", friendlyAuthError(error));
    else notify(friendlyAuthError(error));
  } finally {
    sending = false;
    byId("send").disabled = false;
    message("send", "Request change");
  }
};

panel.addEventListener("click", async event => {
  if (event.target.closest("#review")) return unlock(true);
  const button = event.target.closest("button[data-request]");
  if (!button || deciding || !(reviewOnly || state.privateView)) return;
  const item = state.requests.find(r => r.id === button.dataset.request && r.toUid === state.uid && r.status === "pending");
  if (!item) return;
  deciding = true;
  const approve = button.dataset.decision === "Approve";
  message("decision-status", "Saving…");
  render();
  try {
    await decideChange(item, approve);
    message("decision-status", approve ? "Edit approved." : "Edit declined.");
  } catch (error) {
    message("decision-status", friendlyAuthError(error));
  } finally {
    deciding = false;
    render();
  }
});

function received(items) {
  const previous = new Map(state.requests.filter(r => r.status === "pending").map(r => [r.id, r]));
  state.requests = items;
  state.loadingEdits = false;
  for (const item of items) {
    const prior = previous.get(item.id);
    if (item.fromUid === state.uid && prior && item.status !== "pending" && prior.createdAt?.isEqual(item.createdAt)) {
      notify("Edit for " + pretty(item.date) + (item.status === "approved" ? " approved." : " declined."));
    }
    if (item.toUid === state.uid && item.status === "pending" && !prior && !panel.open) {
      notify("A calendar edit is ready to review.");
    }
  }
  render();
}

observeAuth(async user => {
  stops.forEach(stop => stop());
  stops = [];
  if (!user) { home(); return location.replace("login.html"); }
  if (state.uid && state.uid !== user.uid) return location.replace("index.html");
  if (!uids.includes(user.uid)) return fail({ code: "permission-denied" });
  state.uid = user.uid;
  state.other = uids.find(uid => uid !== user.uid);
  try {
    const names = await Promise.all(uids.map(loadName));
    state.names = Object.fromEntries(uids.map((uid, i) => [uid, names[i]]));
    stops.push(watchWorkouts(records => {
      state.records = records;
      render();
    }, fail), watchRequests(user.uid, received, fail));
  } catch (error) { fail(error); }
});
