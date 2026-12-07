import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  ConfirmationResult,
  createUserWithEmailAndPassword,
  FacebookAuthProvider,
  getAuth,
  GithubAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  OAuthProvider,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPhoneNumber,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => undefined);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const githubProvider = new GithubAuthProvider();
export const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');
export const facebookProvider = new FacebookAuthProvider();
export const microsoftProvider = new OAuthProvider('microsoft.com');

export function formatAuthError(error: unknown): {
  code: string;
  message: string;
  isPopupBlocked: boolean;
  isUnauthorizedDomain: boolean;
  isUserCancelled: boolean;
} {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code ?? '';
  const rawMessage = errObj?.message ?? 'Unable to complete sign-in.';

  if (code === 'auth/popup-closed-by-user') {
    return {
      code,
      message: 'Sign-in window was closed before completing.',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: true,
    };
  }
  if (code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: 'A previous sign-in window is already open or was replaced.',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: true,
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      code,
      message: 'Your browser blocked the sign-in window. Allow popups for Afro Digitals or use full-page sign-in below.',
      isPopupBlocked: true,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return {
      code,
      message: `This app domain (${host}) needs to be authorized in Firebase Authentication settings before signing in.`,
      isPopupBlocked: false,
      isUnauthorizedDomain: true,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      message: 'This sign-in provider is not enabled in Firebase Authentication yet. Enable it in Firebase Console → Authentication → Sign-in method, or use Continue with Google.',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return {
      code,
      message: 'An account already exists with this email using a different sign-in provider. Sign in with your original method first.',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/invalid-phone-number') {
    return {
      code,
      message: 'Enter a valid phone number including country code (for example +27 82 123 4567).',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/invalid-verification-code' || code === 'auth/code-expired') {
    return {
      code,
      message: 'That verification code is invalid or expired. Request a new SMS code and try again.',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      code,
      message: 'Too many verification attempts. Wait a moment and try again or use Google / Email sign-in.',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return {
      code,
      message: 'Incorrect email or password. Double-check your details or tap "Reset password".',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/user-not-found') {
    return {
      code,
      message: 'No email account matches that address yet. Switch to "Create account" or continue with Google.',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      code,
      message: 'That email already has an Afro Digitals account. Sign in instead or request a password reset link.',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/weak-password') {
    return {
      code,
      message: 'Choose a stronger password (at least 6 characters with letters and numbers).',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      code,
      message: 'Network interrupted during sign-in. Check your internet connection and retry.',
      isPopupBlocked: false,
      isUnauthorizedDomain: false,
      isUserCancelled: false,
    };
  }
  return {
    code,
    message: rawMessage.replace(/^Firebase:\s*/i, ''),
    isPopupBlocked: false,
    isUnauthorizedDomain: false,
    isUserCancelled: false,
  };
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (cred.user && !cred.user.emailVerified) {
    await sendEmailVerification(cred.user).catch(() => undefined);
  }
  return cred;
}

export async function sendRecoveryEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function sendPasswordlessSignInLink(email: string): Promise<void> {
  const cleanEmail = email.trim();
  const redirectUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://localhost:3000/';
  await sendSignInLinkToEmail(auth, cleanEmail, {
    url: redirectUrl,
    handleCodeInApp: true,
  });
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('afro_email_link_pending', cleanEmail);
  }
}

export async function completePendingEmailLinkSignIn(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (!isSignInWithEmailLink(auth, window.location.href)) return false;
  const savedEmail = window.localStorage.getItem('afro_email_link_pending') || '';
  if (!savedEmail) return false;
  await signInWithEmailLink(auth, savedEmail, window.location.href);
  window.localStorage.removeItem('afro_email_link_pending');
  const cleanedUrl = new URL(window.location.href);
  cleanedUrl.searchParams.delete('apiKey');
  cleanedUrl.searchParams.delete('oobCode');
  cleanedUrl.searchParams.delete('mode');
  cleanedUrl.searchParams.delete('lang');
  window.history.replaceState({}, '', cleanedUrl.pathname + cleanedUrl.search);
  return true;
}

export type PhoneConfirmationResult = ConfirmationResult;

export async function requestPhoneOtpCode(
  phoneE164: string,
  recaptchaContainerId: string
): Promise<ConfirmationResult> {
  const verifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
    size: 'invisible',
  });
  return signInWithPhoneNumber(auth, phoneE164, verifier);
}

export async function resendVerificationEmail(): Promise<boolean> {
  if (!auth.currentUser) return false;
  await sendEmailVerification(auth.currentUser);
  return true;
}

export async function reloadCurrentUser(): Promise<boolean> {
  if (!auth.currentUser) return false;
  await auth.currentUser.reload();
  return Boolean(auth.currentUser.emailVerified);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function extractFriendlyErrorMessage(
  error: unknown,
  fallback = 'Something went wrong while saving your changes. Please try again.'
): string {
  if (!error) return fallback;

  let raw = error instanceof Error ? error.message : String(error);

  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) raw = parsed.error;
    } catch {
      // Keep original string if JSON parsing fails
    }
  }

  const lower = raw.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'Unable to save right now. Make sure you are signed in to the studio owner account and all required fields are valid.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Unable to reach Afro Digitals servers right now. Check your internet connection and retry.';
  }
  if (lower.includes('exceeds') || lower.includes('maximum size') || lower.includes('invalid-argument')) {
    return 'A field or uploaded image/file is outside allowed size limits. Try shorter text or a smaller file.';
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'This item could not be found—it may have been removed or refreshed.';
  }

  const cleaned = raw.replace(/^FirebaseError:\s*/i, '').replace(/^Firebase:\s*/i, '').trim();
  return cleaned || fallback;
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();
