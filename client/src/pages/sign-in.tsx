import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/logo";
import { useToast } from "@/hooks/use-toast";
import {
  signInWithEmail,
  signUpWithEmail,
  onAuthChange,
  firebaseClientEnabled,
} from "@/lib/firebaseClientStore";
import type { User } from "firebase/auth";

export default function SignInPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");

  // Check if already signed in
  useEffect(() => {
    if (!firebaseClientEnabled) {
      setLoading(false);
      return;
    }
    const unsub = onAuthChange((user: User | null) => {
      if (user) {
        setLocation("/");
      } else {
        setLoading(false);
      }
    });
    return unsub;
  }, [setLocation]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) return;
    setSubmitting(true);
    try {
      if (mode === "signin") {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password);
      }
      // onAuthChange will redirect to /
    } catch (err: any) {
      const code = err?.code ?? "";
      const msg =
        code === "auth/user-not-found" || code === "auth/invalid-credential"
          ? "No account found with this email. Try signing up."
          : code === "auth/email-already-in-use"
          ? "An account with this email already exists. Sign in instead."
          : code === "auth/weak-password"
          ? "Password should be at least 6 characters."
          : code === "auth/invalid-email"
          ? "Please enter a valid email address."
          : code === "auth/too-many-requests"
          ? "Too many attempts. Please try again later."
          : err?.message ?? "Something went wrong. Please try again.";
      toast({ title: mode === "signin" ? "Sign in failed" : "Sign up failed", description: msg, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground text-sm">Loading…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <Logo size={48} withWordmark className="mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">
            {mode === "signin" ? "Sign in to your account" : "Create a new account"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
              autoFocus
              data-testid="input-email"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              placeholder="At least 6 characters"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              data-testid="input-password"
            />
          </div>
          <Button
            type="submit"
            className="w-full"
            disabled={submitting || !email || !password}
            data-testid="button-submit-auth"
          >
            {submitting
              ? "Please wait…"
              : mode === "signin"
              ? "Sign in"
              : "Create account"}
          </Button>
        </form>

        <div className="text-center text-sm text-muted-foreground">
          {mode === "signin" ? (
            <span>
              Don't have an account?{" "}
              <button
                type="button"
                className="underline hover:text-foreground"
                onClick={() => { setMode("signup"); setPassword(""); }}
                data-testid="link-switch-to-signup"
              >
                Sign up
              </button>
            </span>
          ) : (
            <span>
              Already have an account?{" "}
              <button
                type="button"
                className="underline hover:text-foreground"
                onClick={() => { setMode("signin"); setPassword(""); }}
                data-testid="link-switch-to-signin"
              >
                Sign in
              </button>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
