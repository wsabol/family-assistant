import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, onIdTokenChanged, signInWithPopup, signOut } from "firebase/auth";

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
}

function parentAuth(config: FirebaseWebConfig) {
  return getAuth(getApps().length ? getApp() : initializeApp(config));
}

let signingOut = false;
const pendingSessions = new Set<Promise<Response>>();

async function saveSession(idToken: string) {
  if (signingOut) return;
  const pending = fetch("/auth/session", {
    method: "POST", headers: { Authorization: `Bearer ${idToken}` },
  });
  pendingSessions.add(pending);
  let response: Response;
  try { response = await pending; } finally { pendingSessions.delete(pending); }
  if (!response.ok) throw new Error("We couldn't sign you in to this family. Please try the family's Google account.");
}

export async function signInParent(config: FirebaseWebConfig) {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const { user } = await signInWithPopup(parentAuth(config), provider);
  await saveSession(await user.getIdToken());
}

export async function resumeParentSession(config: FirebaseWebConfig): Promise<boolean> {
  const auth = parentAuth(config);
  await auth.authStateReady();
  if (!auth.currentUser) return false;
  await saveSession(await auth.currentUser.getIdToken());
  return true;
}

export function refreshParentSession(config: FirebaseWebConfig, subject: string, onError: () => void) {
  return onIdTokenChanged(parentAuth(config), async (user) => {
    if (!user || user.uid !== subject) return;
    try { await saveSession(await user.getIdToken()); } catch { onError(); }
  });
}

export async function signOutParent(config: FirebaseWebConfig) {
  signingOut = true;
  try {
    await signOut(parentAuth(config));
    await Promise.allSettled([...pendingSessions]);
    const response = await fetch("/auth/session", { method: "DELETE" });
    if (!response.ok) throw new Error("We couldn't sign you out. Please try again.");
  } finally { signingOut = false; }
}
