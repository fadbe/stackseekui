import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Firebase configuration copied from the working error‑analyzer project.
// These values correspond to the backend project "erroranalyzerbackend" and must
// remain in sync with your Firebase console. If you need to rotate
// credentials, update them here as well as in the backend.
const firebaseConfig = {
  apiKey: "AIzaSyBg0qJ32hJj0Sd1-vSGWH8ryRRLeo7WOwU",
  authDomain: "erroranalyzerbackend.firebaseapp.com",
  projectId: "erroranalyzerbackend",
  storageBucket: "erroranalyzerbackend.firebasestorage.app",
  messagingSenderId: "222184501065",
  appId: "1:222184501065:web:00deb1c8b8ea0d77a1b498",
  measurementId: "G-DSQ4YJ1JDB",
};

// Initialize Firebase only once. The `getApps()` check prevents re‑initialization
// when this module is imported multiple times.
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Export the Auth and Firestore instances for use throughout the client.
export const auth = getAuth(app);
export const db = getFirestore(app);