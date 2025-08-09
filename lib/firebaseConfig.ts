// Firebase configuration and initialization for StackSeekUI
//
// This file mirrors the setup used in the original error-analyzer
// project. It centralizes initialization of Firebase and exports
// the `auth` and `db` instances so that other parts of the
// application can perform authentication and database operations.

import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// ✅ Your Firebase configuration. This should match the
// configuration used in the original error-analyzer project so
// that authentication works seamlessly across the two UIs.
const firebaseConfig = {
  apiKey: "AIzaSyBg0qJ32hJj0Sd1-vSGWH8ryRRLeo7WOwU",
  authDomain: "erroranalyzerbackend.firebaseapp.com",
  projectId: "erroranalyzerbackend",
  storageBucket: "erroranalyzerbackend.firebasestorage.app",
  messagingSenderId: "222184501065",
  appId: "1:222184501065:web:00deb1c8b8ea0d77a1b498",
  measurementId: "G-DSQ4YJ1JDB",
};

// Initialize Firebase only once. If the app has already been
// initialized (e.g. during a hot reload) reuse the existing app.
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Export auth and firestore instances. Other modules can import
// these to interact with Firebase authentication and database.
export const auth = getAuth(app);
export const db = getFirestore(app);
