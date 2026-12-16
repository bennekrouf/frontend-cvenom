// src/lib/firebase.ts
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  getAdditionalUserInfo,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import { trackSignup } from './meta-pixel';
import { getFirestore } from 'firebase/firestore';
import { getFirebaseConfig } from './config';

const firebaseConfig = getFirebaseConfig();

// Initialize Firebase - avoid duplicate initialization
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Initialize services
export const auth = getAuth(app);
export const db = getFirestore(app);

// Configure Google provider
const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
// Always show Google's account chooser, so signing out and back in (or
// switching account) doesn't silently reuse the last Google session.
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Auth functions with clear error handling
export interface AuthError {
  code: string;
  message: string;
}

export interface AuthResult {
  user: User | null;
  error: AuthError | null;
  /**
   * True only the first time an account signs in — Firebase tells us this
   * from the credential, and only at the sign-in call site. Someone signing
   * in again on a new device is not a new registration, so this is the only
   * honest signal for a signup conversion.
   */
  isNewUser: boolean;
}

export const signInWithGoogle = async (): Promise<AuthResult> => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const isNewUser = getAdditionalUserInfo(result)?.isNewUser ?? false;
    // Counted here, not in each button: every sign-in in the app comes
    // through this function, and a new account must be counted once.
    if (isNewUser) trackSignup();
    return {
      user: result.user,
      error: null,
      isNewUser
    };
  } catch (error) {
    const firebaseError = error as { code?: string; message?: string };
    console.error('Firebase Google sign-in error:', error);
    return {
      user: null,
      error: {
        code: firebaseError.code || 'unknown',
        message: firebaseError.message || 'Authentication failed'
      },
      isNewUser: false
    };
  }
};

export const signOutUser = async (): Promise<AuthError | null> => {
  try {
    await signOut(auth);
    return null;
  } catch (error) {
    const firebaseError = error as { code?: string; message?: string };
    console.error('Firebase sign-out error:', error);
    return {
      code: firebaseError.code || 'unknown',
      message: firebaseError.message || 'Sign out failed'
    };
  }
};

// Auth state listener
export const onAuthStateChange = (callback: (user: User | null) => void) => {
  return onAuthStateChanged(auth, callback);
};

export default app;
