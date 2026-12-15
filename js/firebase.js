// Firebase's modular browser SDK. Replace values only for their matching project.
// The Firebase web config is public; Firestore rules and Auth protect the data.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const production = {
  config: {
    apiKey: "AIzaSyCVOuBDHrTs_G5d4ovCO6VK1mTNaryL0HM",
    authDomain: "eitweb.firebaseapp.com",
    projectId: "eitweb",
    storageBucket: "eitweb.firebasestorage.app",
    messagingSenderId: "934814553421",
    appId: "1:934814553421:web:66e1a5b86de2d37704d304"
  },
  people: {
    meUid: "2edjADpFjjOSXkedINflIQRWODg1",
    herUid: "DAQ9B3X3MtP1tUtCYPu5jYlqP6n1",
  },
};

// Only the live Pages host can connect to production. All previews default to test data.
const live = window.location.hostname.toLowerCase() === "eitfira.github.io";

const preview = {
  config: {
    apiKey: "AIzaSyDAOQC5W-iKpNSCcYUfJwYcxfb0Trrqiyc",
    authDomain: "eitweb-preview.firebaseapp.com",
    projectId: "eitweb-preview",
    storageBucket: "eitweb-preview.firebasestorage.app",
    messagingSenderId: "644275067857",
    appId: "1:644275067857:web:f7bcb675fdab5bf5615ef0"
  },
  people: {
    meUid: "9EGS91hWVFbRW4LvcbHinJbxJOF2",
    herUid: "qMOabRY4UDbqr8aANjwYaRCntsq2",
  },
};

const environment = live ? production : preview;
export const people = environment.people;
const firebaseApp = initializeApp(environment.config);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
