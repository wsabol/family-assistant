import { useEffect, useState } from "react";
import type { FirebaseWebConfig } from "../lib/firebase.client";

export function AccountSession({ config, subject }: { config: FirebaseWebConfig; subject: string }) {
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void import("../lib/firebase.client").then(({ refreshParentSession }) => {
      if (active) unsubscribe = refreshParentSession(config, subject, () => setError(true));
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; unsubscribe?.(); };
  }, [config, subject]);

  async function signOut() {
    try {
      const { signOutParent } = await import("../lib/firebase.client");
      await signOutParent(config);
      window.location.assign("/login");
    } catch { setError(true); }
  }

  return <div className="account-session">
    {error && <p role="alert">Please <a href="/login">sign in again</a>.</p>}
    <button className="text-action" onClick={signOut}>Sign out</button>
  </div>;
}
