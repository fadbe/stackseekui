"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  onAuthStateChanged,
  signOut,
} from "firebase/auth";
import { auth } from "../lib/firebaseConfig";

/**
 * A React context that exposes authentication state and helpers backed by
 * Firebase. Components can call `useAuth()` to access the current user,
 * sign‑up/sign‑in functions and a logout helper. The provider listens to
 * Firebase's auth state and updates automatically when the user changes.
 */
interface AuthContextValue {
  /** The underlying Firebase user object or null if not authenticated. */
  user: any;
  /** True if a user is logged in and their auth state has been resolved. */
  isAuthenticated: boolean;
  /** True while Firebase is determining the initial auth state. */
  loading: boolean;
  /** Create a new user with email/password and send a verification email. */
  register: (email: string, password: string, name?: string) => Promise<void>;
  /** Sign in with email/password. */
  login: (email: string, password: string) => Promise<void>;
  /** Sign in via Google OAuth. */
  loginWithGoogle: () => Promise<void>;
  /** Sign out the current user. */
  logout: () => Promise<void>;
  /** Retrieve the current user's ID token, or null if not logged in. */
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Listen for auth state changes and update local state accordingly.
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setIsAuthenticated(!!firebaseUser);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  /**
   * Register a new user with email/password. This helper sends a
   * verification email to the new user. Callers should catch errors to
   * display them to the user.
   */
  const register = async (email: string, password: string, name?: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    // Send verification email. Without this call the user's email remains
    // unverified and sign‑in will fail until they confirm via the link.
    await sendEmailVerification(cred.user);
    // Optionally update displayName. We don't throw on failure here since it
    // isn't critical to authentication.
    if (name) {
      try {
        await cred.user.updateProfile({ displayName: name });
      } catch (e) {
        console.warn("Failed to update profile name", e);
      }
    }
  };

  /** Sign in with email and password. */
  const login = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  /** Sign in with Google popup. */
  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  /** Sign the current user out. */
  const logout = async () => {
    await signOut(auth);
  };

  /** Retrieve the current Firebase ID token. */
  const fetchIdToken = async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    return await auth.currentUser.getIdToken();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        loading,
        register,
        login,
        loginWithGoogle,
        logout,
        getIdToken: fetchIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Custom hook to access the AuthContext. Throws if used outside of
 * AuthProvider.
 */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}