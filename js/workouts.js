// Firestore access and date logic for one person's daily workout records.
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  where,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";
import { db, people } from "./firebase.js";

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function hasConfiguredPeople() {
  const values = [people.meUid, people.herUid];
  return values.every((uid) => uid && !uid.startsWith("PASTE_") && uid !== "YOUR_UID_HERE") && values[0] !== values[1];
}

export async function loadPeople() {
  if (!hasConfiguredPeople()) {
    throw new Error("Add both account UIDs in js/firebase.js before opening the tracker.");
  }

  const entries = [
    { uid: people.meUid, role: "me" },
    { uid: people.herUid, role: "her" },
  ];
  const snapshots = await Promise.all(entries.map(({ uid }) => getDoc(doc(db, "users", uid))));

  return entries.map((person, index) => {
    const snapshot = snapshots[index];
    const name = snapshot.exists() ? snapshot.data().name : "";
    if (typeof name !== "string" || !name.trim()) {
      throw new Error(`Add a name to the Firestore profile at users/${person.uid}.`);
    }
    return { ...person, name: name.trim() };
  });
}

export function watchWorkouts(uids, onChange, onError) {
  const workoutsQuery = query(collection(db, "workouts"), where("uid", "in", uids));
  return onSnapshot(
    workoutsQuery,
    (snapshot) => onChange(snapshot.docs.map((entry) => entry.data())),
    onError,
  );
}

// Only the latest note for each recipient is stored. Sending again replaces
// that recipient's previous message instead of creating a visible history.
export const encouragementOptions = [
  { id: "proud", text: "Proud of you. Keep showing up." },
  { id: "cheering", text: "I am cheering you on." },
  { id: "oneday", text: "One day at a time. You have got this." },
  { id: "progress", text: "A little progress still counts." },
  { id: "inspired", text: "You make consistency look inspiring." },
];

export function watchEncouragement(recipientUid, onChange, onError) {
  return onSnapshot(
    doc(db, "encouragements", recipientUid),
    (snapshot) => onChange(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null),
    onError,
  );
}

export async function sendEncouragement({ fromUid, toUid, presetId }) {
  const preset = encouragementOptions.find((option) => option.id === presetId);
  if (!preset || !fromUid || !toUid || fromUid === toUid) {
    throw new Error("Choose a valid message to send.");
  }

  // A single document per recipient means a newer note replaces the older one.
  await setDoc(doc(db, "encouragements", toUid), {
    fromUid,
    toUid,
    presetId: preset.id,
    message: preset.text,
    createdAt: serverTimestamp(),
  });
}

// Past-day changes are proposed as inbox requests; only the other partner may decide.
export function watchRequests(uid, onChange, onError) {
  const entries = new Map();
  const pendingWrites = new Set();
  let snapshots = 0;
  const receive = (snapshot) => {
    snapshot.docs.forEach((entry) => {
      // Hide locally optimistic values until Firestore confirms them. If a
      // request already had an older approved/declined value, leaving that
      // cached value visible here could trigger a false approval notice.
      if (entry.metadata.hasPendingWrites) {
        pendingWrites.add(entry.id);
      } else {
        pendingWrites.delete(entry.id);
        entries.set(entry.id, { id: entry.id, ...entry.data() });
      }
    });
    snapshots += 1;
    if (snapshots >= 2) {
      onChange([...entries.values()].filter((entry) => !pendingWrites.has(entry.id)));
    }
  };
  const options = { includeMetadataChanges: true };
  const stopIncoming = onSnapshot(query(collection(db, "workoutRequests"), where("toUid", "==", uid)), options, receive, onError);
  const stopOutgoing = onSnapshot(query(collection(db, "workoutRequests"), where("fromUid", "==", uid)), options, receive, onError);
  return () => { stopIncoming(); stopOutgoing(); };
}

export async function requestPastChange({ fromUid, toUid, date, done }) {
  const requestId = `${fromUid}_${date}`;
  return setDoc(doc(db, "workoutRequests", requestId), {
    fromUid, toUid, date, done, status: "pending", createdAt: serverTimestamp(),
  });
}

export async function decidePastChange(request) {
  const batch = writeBatch(db);
  const requestRef = doc(db, "workoutRequests", request.id);
  batch.update(requestRef, { status: "approved", applied: true, decidedAt: serverTimestamp() });
  const workoutRef = doc(db, "workouts", `${request.fromUid}_${request.date}`);
  if (request.done) batch.set(workoutRef, { uid: request.fromUid, date: request.date, done: true });
  else batch.delete(workoutRef);
  await batch.commit();
}

export async function declinePastChange(request) {
  await updateDoc(doc(db, "workoutRequests", request.id), { status: "declined", applied: false, decidedAt: serverTimestamp() });
}

export async function markWorkout(uid, date = localDateKey()) {
  const id = `${uid}_${date}`;
  await setDoc(doc(db, "workouts", id), { uid, date, done: true });
}

export async function undoWorkout(uid, date = localDateKey()) {
  const id = `${uid}_${date}`;
  await deleteDoc(doc(db, "workouts", id));
}

function nextDateKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return localDateKey(new Date(year, month - 1, day + 1));
}

// Resolve completed milestones from the shared workout history. A tie keeps
// the same running count and raises the next target by another 15. A sole
// leader is announced on the following local calendar day, when the new cycle
// starts at zero. This is derived from workout records, so every device agrees.
export function milestoneProgress(records, today = localDateKey(), uids = [people.meUid, people.herUid]) {
  const completedByDate = new Map();
  for (const record of records) {
    if (!record.done || !record.uid || !record.date || record.date > today) continue;
    if (!completedByDate.has(record.date)) completedByDate.set(record.date, new Set());
    completedByDate.get(record.date).add(record.uid);
  }

  let counts = new Map(uids.map((uid) => [uid, 0]));
  let target = 15;
  let resetDate = null;
  let outcome = null;

  for (const date of [...completedByDate.keys()].sort()) {
    // The winner's new cycle begins at midnight after the deciding day. Marks
    // made on that date belong to the new cycle.
    if (resetDate && date >= resetDate) {
      counts = new Map(uids.map((uid) => [uid, 0]));
      target = 15;
      resetDate = null;
    }

    for (const uid of completedByDate.get(date)) {
      if (counts.has(uid)) counts.set(uid, counts.get(uid) + 1);
    }

    const reached = uids.filter((uid) => (counts.get(uid) || 0) >= target);
    if (reached.length === 2) {
      const resultDate = nextDateKey(date);
      if (resultDate === today) outcome = { type: "draw", date: resultDate, target };
      target += 15;
    } else if (reached.length === 1) {
      const resultDate = nextDateKey(date);
      if (resultDate === today) outcome = { type: "winner", date: resultDate, target, winnerUid: reached[0] };
      resetDate = resultDate;
    }
  }

  // A reset takes effect at midnight even if nobody has checked in yet.
  if (resetDate && today >= resetDate) {
    counts = new Map(uids.map((uid) => [uid, 0]));
    target = 15;
  }

  return { counts, target, outcome };
}

// Backward-compatible helper for UI callers that only need the current totals.
export function cycleWorkoutCounts(records, today = localDateKey()) {
  return milestoneProgress(records, today).counts;
}

export function totalWorkoutDays(records) {
  return new Set(records.filter((record) => record.done && record.date).map((record) => record.date)).size;
}
