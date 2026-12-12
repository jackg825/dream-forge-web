'use client';

import { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, functions, isFirebaseReady } from '@/lib/firebase';
import { deferStateUpdate } from '@/lib/defer-state-update';
import {
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
  signOut,
  getAuthErrorKey,
} from '@/lib/auth';
import type { User } from '@/types';

interface UseAuthReturn {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

// All mounted consumers observe the same Firebase User instance. Keep one
// request (including retries) per session, even before Firestore catches up.
const welcomeClaims = new WeakSet<FirebaseUser>();

async function claimWelcomeCredits(account: FirebaseUser) {
  if (!functions) return;
  const claim = httpsCallable<void, { granted: boolean }>(functions, 'claimWelcomeCredits');
  for (let attempt = 0; attempt < 3; attempt++) {
    if (auth?.currentUser !== account || !account.emailVerified) return;
    try {
      await claim();
      return;
    } catch (error) {
      if (attempt === 2) {
        welcomeClaims.delete(account);
        console.error('Failed to claim welcome credits:', error);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 1_000 * 2 ** attempt));
    }
  }
}

/**
 * Custom hook for authentication state management
 * Syncs Firebase Auth state with Firestore user document
 */
export function useAuth(): UseAuthReturn {
  const [user, setUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Listen to Firebase Auth state
  useEffect(() => {
    // Skip if Firebase is not ready (SSR or missing config)
    if (!isFirebaseReady() || !auth) {
      return deferStateUpdate(() => setLoading(false));
    }

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (auth?.currentUser !== fbUser) return;
      // Email sign-up and unverified sign-in temporarily create a session
      // while the verification email is sent. Never expose that profile.
      const account = fbUser?.emailVerified ? fbUser : null;
      setFirebaseUser(account);
      setUser((current) => current?.uid === account?.uid ? current : null);
      setError((current) => current === 'profile' ? null : current);
      setLoading(!!account);
    });

    return () => unsubscribe();
  }, []);

  // Listen to Firestore user document when authenticated
  useEffect(() => {
    if (!firebaseUser || !db) return;

    let active = true;
    const isCurrent = () => active && auth?.currentUser === firebaseUser && firebaseUser.emailVerified;
    const unsubscribe = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (docSnap) => {
        if (!isCurrent()) return;
        if (docSnap.exists()) {
          const data = docSnap.data();
          setUser({
            uid: firebaseUser.uid,
            email: data.email,
            displayName: data.displayName,
            photoURL: data.photoURL,
            credits: data.credits,
            totalGenerated: data.totalGenerated,
            role: data.role || 'user',
            tier: data.tier || 'free',
            subscription: data.subscription,
            createdAt: data.createdAt?.toDate() || new Date(),
            updatedAt: data.updatedAt?.toDate() || new Date(),
          });
          if (data.welcomeCreditsGranted !== true && !welcomeClaims.has(firebaseUser)) {
            welcomeClaims.add(firebaseUser);
            void claimWelcomeCredits(firebaseUser);
          }
        } else {
          // User document not yet created (Cloud Function may be running)
          // Use Firebase Auth data as fallback
          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName || 'User',
            photoURL: firebaseUser.photoURL,
            credits: 0, // Will be updated when doc is created
            totalGenerated: 0,
            role: 'user',
            tier: 'free', // Default tier for new users
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
        setLoading(false);
      },
      (err) => {
        if (!isCurrent()) return;
        setUser(null);
        console.error('Error fetching user document:', err);
        setError('profile');
        setLoading(false);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [firebaseUser]);

  const handleSignInWithGoogle = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(getAuthErrorKey(err));
      setLoading(false);
    }
  }, []);

  const handleSignInWithEmail = useCallback(async (email: string, password: string) => {
    setError(null);
    setLoading(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setError(getAuthErrorKey(err));
      setLoading(false);
    }
  }, []);

  const handleSignUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      setError(null);
      setLoading(true);
      try {
        await signUpWithEmail(email, password, displayName);
        return true;
      } catch (err) {
        setError(getAuthErrorKey(err));
        setLoading(false);
        return false;
      }
    },
    []
  );

  const handleSignOut = useCallback(async () => {
    setError(null);
    try {
      await signOut();
    } catch (err) {
      setError(getAuthErrorKey(err));
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    user,
    firebaseUser,
    loading,
    error,
    signInWithGoogle: handleSignInWithGoogle,
    signInWithEmail: handleSignInWithEmail,
    signUpWithEmail: handleSignUpWithEmail,
    signOut: handleSignOut,
    clearError,
  };
}
