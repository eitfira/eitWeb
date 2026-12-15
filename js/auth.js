// Authentication helpers. There is intentionally no account creation method.
import {
  onAuthStateChanged as firebaseOnAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { auth } from "./firebase.js";

export function observeAuth(callback) {
  return firebaseOnAuthStateChanged(auth, callback);
}

export function signIn(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function signOutUser() {
  return signOut(auth);
}

// Keep Firebase's provider error codes out of the visible UI.
export function friendlyAuthError(error) {
  const messages = {
    "auth/invalid-credential": "Check your email and password and try again.",
    "auth/wrong-password": "Check your email and password and try again.",
    "auth/user-not-found": "Check your email and password and try again.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/user-disabled": "This account is disabled.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes before trying again.",
    "auth/network-request-failed": "Check your connection and try again.",
    "permission-denied": "Access denied. Check your account and device date.",
    unavailable: "Check your connection and try again.",
    "deadline-exceeded": "The connection timed out. Try again.",
    unauthenticated: "Your session expired. Sign in again.",
    stale: "This edit has already changed. Check the calendar.",
  };
  return messages[error?.code] || "Please try again in a moment.";
}
