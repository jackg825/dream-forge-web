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
      setFirebaseUser(fbUser);
      setUser((current) => current?.uid === fbUser?.uid ? current : null);
      setLoading(!!fbUser);
    });

    return () => unsubscribe();
  }, []);

  // Listen to Firestore user document when authenticated
  useEffect(() => {
    if (!firebaseUser || !db) return;

    const userDocRef = doc(db, 'users', firebaseUser.uid);
    const welcomeCreditsCallable = functions
      ? httpsCallable<void, { granted: boolean }>(functions, 'claimWelcomeCredits')
      : null;
    let active = true;
    let claimInFlight = false;
    let claimAttempts = 0;
    let claimRetryTimer: ReturnType<typeof setTimeout> | null = null;

    const claimWelcomeCreditsWithRetry = () => {
      if (
        !active ||
        !firebaseUser.emailVerified ||
        !welcomeCreditsCallable ||
        claimInFlight ||
        claimRetryTimer
      ) {
        return;
      }

      claimInFlight = true;
      void welcomeCreditsCallable()
        .then(() => {
          claimAttempts = 0;
        })
        .catch(() => {
          claimAttempts += 1;
          if (active && claimAttempts < 3) {
            claimRetryTimer = setTimeout(() => {
              claimRetryTimer = null;
              claimWelcomeCreditsWithRetry();
            }, 1_000 * 2 ** (claimAttempts - 1));
          }
        })
        .finally(() => {
          claimInFlight = false;
        });
    };

    const unsubscribe = onSnapshot(
      userDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setUser({
            uid: data.uid,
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
          if (
            firebaseUser.emailVerified &&
            data.welcomeCreditsGranted !== true
          ) {
            claimWelcomeCreditsWithRetry();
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
        console.error('Error fetching user document:', err);
        setError('profile');
        setLoading(false);
      }
    );

    return () => {
      active = false;
      if (claimRetryTimer) clearTimeout(claimRetryTimer);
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
