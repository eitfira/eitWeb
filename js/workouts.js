import {
  collection, doc, getDoc, onSnapshot, query, runTransaction, serverTimestamp, where,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";
import { db, people } from "./firebase.js";

export const uids = [people.meUid, people.herUid];

export async function loadName(uid) {
  const profile = await getDoc(doc(db, "users", uid));
  const name = profile.data()?.name;
  if (typeof name !== "string" || !name.trim()) throw new Error("Missing profile");
  return name.trim().replace(/^./u, initial => initial.toLocaleUpperCase());
}

export function watchWorkouts(receive, fail) {
  return onSnapshot(query(collection(db, "workouts"), where("uid", "in", uids)),
    snapshot => receive(snapshot.docs.map(entry => entry.data())), fail);
}

// Wait for both directions. Replace each snapshot instead of accumulating stale documents.
export function watchRequests(uid, receive, fail) {
  const lists = new Map();
  const stops = ["fromUid", "toUid"].map(field =>
    onSnapshot(query(collection(db, "workoutRequests"), where(field, "==", uid)),
      { includeMetadataChanges: true }, snapshot => {
        if (snapshot.metadata.hasPendingWrites || snapshot.metadata.fromCache) return;
        lists.set(field, snapshot.docs.map(entry => ({ ...entry.data(), id: entry.id })));
        if (lists.size === 2) receive([...lists.values()].flat());
      }, fail));
  return () => stops.forEach(stop => stop());
}

const workout = (uid, date) => doc(db, "workouts", uid + "_" + date);

export function saveToday(uid, date, done) {
  const ref = workout(uid, date);
  return runTransaction(db, async tx => {
    const existing = await tx.get(ref);
    if (existing.exists() === done) return;
    if (done) tx.set(ref, { uid, date, done });
    else tx.delete(ref);
  });
}

export function requestChange(fromUid, toUid, date, done) {
  const ref = doc(db, "workoutRequests", fromUid + "_" + date);
  return runTransaction(db, async tx => {
    const request = await tx.get(ref);
    const entry = await tx.get(workout(fromUid, date));
    if (request.data()?.status === "pending" || entry.exists() === done) {
      throw Object.assign(new Error("Already changed"), { code: "stale" });
    }
    tx.set(ref, { fromUid, toUid, date, done, status: "pending", createdAt: serverTimestamp() });
  });
}

// A date can be requested repeatedly. Never apply an old click to a newer request.
export function decideChange(item, approved) {
  return runTransaction(db, async tx => {
    const ref = doc(db, "workoutRequests", item.id);
    const current = (await tx.get(ref)).data();
    if (current?.status !== "pending" || !current.createdAt?.isEqual(item.createdAt)) {
      throw Object.assign(new Error("Already decided"), { code: "stale" });
    }
    const { fromUid: uid, date, done } = current;
    tx.update(ref, {
      status: approved ? "approved" : "declined",
      applied: approved, decidedAt: serverTimestamp(),
    });
    if (approved && done) tx.set(workout(uid, date), { uid, date, done });
    if (approved && !done) tx.delete(workout(uid, date));
  });
}
