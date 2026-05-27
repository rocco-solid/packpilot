import { useState, useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { onAuthChange, firebaseClientEnabled } from "@/lib/firebaseClientStore";
import type { User } from "firebase/auth";

export function AuthGuard({ children }: { children: ReactNode }) {
  const [, setLocation] = useLocation();
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    if (!firebaseClientEnabled) {
      // Not using Firebase — allow access (local dev mode)
      setAuthed(true);
      return;
    }
    const unsub = onAuthChange((user: User | null) => {
      if (user) {
        setAuthed(true);
      } else {
        setAuthed(false);
        setLocation("/sign-in");
      }
    });
    return unsub;
  }, [setLocation]);

  if (authed === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground text-sm">Loading…</div>
      </div>
    );
  }

  if (!authed) {
    return null; // will redirect to /sign-in
  }

  return <>{children}</>;
}
