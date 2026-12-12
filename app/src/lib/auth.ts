import {
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut as firebaseSignOut,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth } from './firebase';

const googleProvider = new GoogleAuthProvider();

/**
 * Sign in with Google OAuth
 */
export async function signInWithGoogle(): Promise<FirebaseUser> {
  if (!auth) {
    throw new Error('Firebase is not configured');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

/**
 * Sign in with email and password
 */
export async function signInWithEmail(
  email: string,
  password: string
): Promise<FirebaseUser> {
  if (!auth) {
    throw new Error('Firebase is not configured');
  }
  const result = await signInWithEmailAndPassword(auth, email, password);
  if (!result.user.emailVerified) {
    try {
      await sendEmailVerification(result.user);
    } finally {
      // Never leave an unverified account authenticated when verification or
      // profile follow-up fails.
      await firebaseSignOut(auth);
    }
    const error = new Error('Verify your email before signing in') as Error & { code: string };
    error.code = 'auth/email-not-verified';
    throw error;
  }
  return result.user;
}

/**
 * Create a new account with email and password
 */
export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<FirebaseUser> {
  if (!auth) {
    throw new Error('Firebase is not configured');
  }
  const result = await createUserWithEmailAndPassword(auth, email, password);

  try {
    // Update display name if provided
    if (displayName && result.user) {
      await updateProfile(result.user, { displayName });
    }

    await sendEmailVerification(result.user);
  } finally {
    // Creating the Firebase account signs the user in immediately. Always end
    // that session until the address has been verified.
    await firebaseSignOut(auth);
  }

  return result.user;
}

/**
 * Sign out the current user
 */
export async function signOut(): Promise<void> {
  if (!auth) {
    throw new Error('Firebase is not configured');
  }
  await firebaseSignOut(auth);
}

/** Localize known errors without rendering raw provider messages. */
export function getAuthErrorKey(error: unknown): string {
  const code = error instanceof Error && 'code' in error ? error.code : undefined;
  switch (code) {
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'invalid-credential';
    case 'auth/email-already-in-use':
    case 'auth/invalid-email':
    case 'auth/operation-not-allowed':
    case 'auth/weak-password':
    case 'auth/user-disabled':
    case 'auth/invalid-credential':
    case 'auth/popup-closed-by-user':
    case 'auth/popup-blocked':
    case 'auth/network-request-failed':
    case 'auth/email-not-verified':
    case 'auth/too-many-requests':
      return code.slice('auth/'.length);
    default:
      return 'unknown';
  }
}
