// Dashboard startup, authorization checks, and click handling.
import { observeAuth, signOutUser, friendlyAuthError } from "./auth.js";
import { auth, people as configuredPeople } from "./firebase.js";
import { encouragementOptions, loadPeople, localDateKey, markWorkout, undoWorkout, watchWorkouts, watchRequests, watchEncouragement, sendEncouragement, requestPastChange, decidePastChange, declinePastChange } from "./workouts.js";
import { changeMonth, initializeTheme, renderDashboard, showSetupError, renderRequests } from "./ui.js";

const ACCESS_GRANTED_KEY = "eitWeb-progress-access";
const partnerViewRequested = new URLSearchParams(window.location.search).get("view") === "partner";
let accessGranted = false;
try {
  accessGranted = sessionStorage.getItem(ACCESS_GRANTED_KEY) === "1";
  sessionStorage.removeItem(ACCESS_GRANTED_KEY);
} catch {
  // If storage is unavailable, the private view stays closed.
}
const partnerView = partnerViewRequested && accessGranted;
document.body.dataset.view = partnerView ? "partner" : "home";
if (partnerViewRequested && !accessGranted) window.location.replace("index.html");
if (partnerView) {
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) window.location.replace("index.html");
  });
}

const cards = document.getElementById("people-grid");
const signOutButton = document.getElementById("sign-out");
const months = {};
let currentUser = null;
let profiles = [];
let records = [];
let busyUid = null;
let notice = "";
let stopWatching = null;
let stopRequests = null;
let stopEncouragement = null;
let encouragement = null;
let encouragementBusy = false;
let encouragementPreset = "proud";
let encouragementFeedback = "";
let encouragementFeedbackTimer = null;
let requests = [];
let requestBusy = false;
let pendingPastChange = null;
let noticeTimer = null;
const pastDayDialog = document.getElementById("past-day-dialog");
const pastDayStatus = document.getElementById("past-day-status");

initializeTheme(document.getElementById("theme-toggle"));

const accessDialog = document.getElementById("progress-access");
const accessForm = document.getElementById("progress-access-form");
const accessEntry = document.getElementById("progress-access-entry");

document.getElementById("partner-toggle").addEventListener("click", () => {
  accessEntry.value = "";
  if (typeof accessDialog.showModal === "function") accessDialog.showModal();
  else accessDialog.setAttribute("open", "");
  accessEntry.focus();
});
accessDialog.addEventListener("click", (event) => {
  if (event.target === accessDialog) accessDialog.close();
});
accessDialog.addEventListener("close", () => { accessEntry.value = ""; });
accessForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (accessEntry.value === "2007") {
    try { sessionStorage.setItem(ACCESS_GRANTED_KEY, "1"); }
    catch { window.location.replace("index.html"); return; }
    window.location.replace("index.html?view=partner");
  } else {
    window.location.replace("index.html");
  }
});

signOutButton.addEventListener("click", async () => {
  signOutButton.disabled = true;
  try {
    await signOutUser();
  } catch (error) {
    setNotice(friendlyAuthError(error));
    signOutButton.disabled = false;
  }
});

cards.addEventListener("submit", async (event) => {
  const form = event.target.closest("#encouragement-form");
  if (!form || !currentUser || !partnerView || encouragementBusy) return;
  event.preventDefault();

  const toUid = profiles.find((person) => person.uid !== currentUser.uid)?.uid;
  const presetId = form.querySelector('[name="presetId"]')?.value;
  if (!toUid || !presetId) return;

  encouragementPreset = presetId;
  encouragementBusy = true;
  encouragementFeedback = "Sending…";
  window.clearTimeout(encouragementFeedbackTimer);
  render();

  try {
    await sendEncouragement({ fromUid: currentUser.uid, toUid, presetId });
    encouragementFeedback = "Sent with care.";
  } catch (error) {
    encouragementFeedback = `Couldn’t send that note: ${friendlyAuthError(error)}`;
  } finally {
    encouragementBusy = false;
    render();
    encouragementFeedbackTimer = window.setTimeout(() => {
      encouragementFeedback = "";
      render();
    }, 4200);
  }
});

cards.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || !currentUser) return;

  if (button.dataset.action === "month") {
    const person = profiles.find((item) => item.uid === button.dataset.uid);
    if (!person) return;
    const month = months[person.uid] || new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    months[person.uid] = changeMonth(month, Number(button.dataset.delta));
    render();
    return;
  }

  if (button.dataset.action === "toggle") await toggleToday(button.dataset.uid);
  if (button.dataset.action === "past-day") await askPastChange(button.dataset.uid, button.dataset.date);
});

const inbox = document.getElementById("requests-panel");
document.getElementById("requests-toggle").addEventListener("click", () => {
  if (inbox.open) closeRequests();
  else {
    try {
      if (typeof inbox.showModal === "function") inbox.showModal();
      else inbox.setAttribute("open", "");
    } catch (error) {
      // A non-modal open attribute keeps the inbox reachable on older browsers.
      console.warn("Could not open the requests dialog modally:", error);
      inbox.setAttribute("open", "");
    }
  }
});
function closeRequests() {
  if (typeof inbox.close === "function" && inbox.open) inbox.close();
  else inbox.removeAttribute("open");
}
inbox.addEventListener("click", (event) => { if (event.target === inbox) closeRequests(); });
inbox.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-request]");
  if (!button || requestBusy) return;
  const item = requests.find((request) => request.id === button.dataset.request);
  if (!item) return;
  requestBusy = true; render();
  try {
    if (button.dataset.decision === "approve") await decidePastChange(item);
    else await declinePastChange(item);
  } catch (error) { setNotice(`Couldn’t update request: ${friendlyAuthError(error)}`); }
  finally { requestBusy = false; }
});

observeAuth(async (user) => {
  if (!user) {
    window.location.replace("login.html");
    return;
  }

  currentUser = user;
  if (stopWatching) stopWatching();
  if (stopEncouragement) stopEncouragement();
  stopEncouragement = null;
  encouragement = null;

  try {
    profiles = await loadPeople();
    scheduleLocalDayRollover();
    if (!profiles.some((person) => person.uid === user.uid)) {
      throw new Error("This account is not one of the two configured accounts. Check both UIDs in js/firebase.js.");
    }
    const signedInName = profiles.find((person) => person.uid === user.uid)?.name || "Signed in";
    document.getElementById("signed-in-as").textContent = signedInName.charAt(0).toLocaleUpperCase() + signedInName.slice(1);
    profiles.forEach((person) => {
      months[person.uid] = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    });
    document.getElementById("loading-state")?.remove();
    render();
    stopWatching = watchWorkouts(
      [configuredPeople.meUid, configuredPeople.herUid],
      (nextRecords) => { records = nextRecords; render(); },
      (error) => setNotice(`Couldn’t load workouts: ${friendlyAuthError(error)}`),
    );
    if (partnerView) {
    stopEncouragement = watchEncouragement(user.uid, (latest) => {
      encouragement = latest;
      render();
    }, (error) => {
      encouragementFeedback = `Couldn’t load the note: ${friendlyAuthError(error)}`;
      render();
    });
  }
  if (stopRequests) stopRequests();
    stopRequests = watchRequests(user.uid, (items) => {
      const previous = new Map(requests.map((item) => [item.id, item.status]));
      requests = items;
      for (const item of items) {
        if (item.fromUid === user.uid && previous.get(item.id) === "pending" && ["approved", "declined"].includes(item.status)) {
          setNotice(item.status === "approved"
            ? `Approved. Your workout for ${formatDate(item.date)} was updated.`
            : `Your request for ${formatDate(item.date)} was declined.`);
        }
      }
      render();
    }, (error) => setNotice(`Couldn’t load requests: ${friendlyAuthError(error)}`));
  } catch (error) {
    showSetupError(error.message || friendlyAuthError(error));
  }
});

function render() {
  if (!profiles.length || !currentUser) return;
  renderDashboard({ container: cards, people: profiles, records, currentUid: currentUser.uid, months, busyUid, notice, requests, view: partnerView ? "partner" : "home", encouragement, encouragementBusy, encouragementPreset, encouragementFeedback });
  renderRequests({ container: inbox, requests, people: profiles, currentUid: currentUser.uid, busy: requestBusy });
}

let localDayTimer = null;

// Re-render at each local midnight so the deciding-day outcome appears on the
// correct date even when the tracker stays open in a foreground tab.
function scheduleLocalDayRollover() {
  window.clearTimeout(localDayTimer);
  const now = new Date();
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  localDayTimer = window.setTimeout(() => {
    render();
    scheduleLocalDayRollover();
  }, Math.max(50, nextMidnight.getTime() - now.getTime() + 50));
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) render();
});

async function askPastChange(uid, date) {
  const ownPerson = profiles.find((person) => person.uid === uid);
  if (uid !== currentUser.uid || !ownPerson || date >= localDateKey()) return;
  const existing = records.some((record) => record.uid === uid && record.date === date && record.done);
  if (requests.some((request) => request.fromUid === uid && request.date === date && request.status === "pending")) {
    setNotice("There’s already a request waiting for this day. You can check it in the requests menu.");
    return;
  }
  const partnerName = profiles.find((person) => person.uid !== uid)?.name || "your partner";
  pendingPastChange = { uid, date, done: !existing };
  pastDayStatus.hidden = true;
  pastDayStatus.textContent = "";
  document.getElementById("past-day-copy").textContent = `Ask ${partnerName} to ${existing ? "remove" : "mark"} your workout for ${formatDate(date)}? They can approve or decline it whenever they’re ready.`;
  const sendButton = document.getElementById("past-day-send");
  sendButton.textContent = `Ask to ${existing ? "remove" : "mark"}`;
  sendButton.disabled = false;
  if (!pastDayDialog.open) pastDayDialog.showModal();
}

document.getElementById("past-day-cancel").addEventListener("click", () => pastDayDialog.close());
pastDayDialog.addEventListener("close", () => {
  if (!requestBusy) pendingPastChange = null;
});
document.getElementById("past-day-send").addEventListener("click", async (event) => {
  if (!pendingPastChange || requestBusy) return;
  const button = event.currentTarget;
  const change = pendingPastChange;
  requestBusy = true;
  button.disabled = true;
  button.textContent = "Sending…";
  pastDayStatus.hidden = false;
  pastDayStatus.textContent = "Sending your request…";
  let timeoutId;
  try {
    const write = requestPastChange({
      fromUid: change.uid,
      toUid: profiles.find((person) => person.uid !== change.uid).uid,
      date: change.date,
      done: change.done,
    });
    await Promise.race([
      write,
      new Promise((_, reject) => {
        timeoutId = window.setTimeout(() => reject(new Error("request-timeout")), 12000);
      }),
    ]);
    pendingPastChange = null;
    pastDayDialog.close();
    setNotice("Request sent. It will stay pending until your partner decides.", 5000);
  } catch (error) {
    pastDayStatus.textContent = error?.message === "request-timeout"
      ? "This is taking longer than expected. Check your connection and your Requests menu before trying again."
      : `Couldn’t send the request: ${friendlyAuthError(error)}`;
    pastDayStatus.hidden = false;
  }
  finally {
    window.clearTimeout(timeoutId);
    requestBusy = false;
    button.disabled = false;
    button.textContent = `Ask to ${change.done ? "mark" : "remove"}`;
  }
});

function formatDate(date) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

function setNotice(message, duration = 6000) {
  window.clearTimeout(noticeTimer);
  notice = message;
  render();
  if (!profiles.length) showSetupError(message);
  if (message && duration > 0) {
    noticeTimer = window.setTimeout(() => { notice = ""; render(); }, duration);
  }
}

async function toggleToday(uid) {
  if (uid !== currentUser.uid || busyUid) return;
  const date = localDateKey();
  const isDone = records.some((record) => record.uid === uid && record.date === date && record.done);
  busyUid = uid;
  window.clearTimeout(noticeTimer);
  notice = "";
  render();

  try {
    if (isDone) {
      await undoWorkout(uid, date);
      records = records.filter((record) => !(record.uid === uid && record.date === date));
    } else {
      await markWorkout(uid, date);
      records = [...records.filter((record) => !(record.uid === uid && record.date === date)), { uid, date, done: true }];
    }
  } catch (error) {
    notice = `Couldn’t save today’s workout: ${friendlyAuthError(error)}`;
  } finally {
    busyUid = null;
    render();
  }
}
