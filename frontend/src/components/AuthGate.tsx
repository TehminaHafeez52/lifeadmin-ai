import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import ProfileWizard from "./ProfileWizard";
import "./AuthGate.css";

interface AuthGateProps {
  children: ReactNode;
}

type ProfileStatus = "checking" | "incomplete" | "complete" | "error";

export default function AuthGate({ children }: AuthGateProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileStatus, setProfileStatus] =
    useState<ProfileStatus>("checking");

  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [retryProfileCheck, setRetryProfileCheck] = useState(0);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setError(error.message);
      setSession(data.session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;

    async function checkProfile() {
      if (!session || !supabase) {
        setProfileStatus("checking");
        return;
      }

      setProfileStatus("checking");

      const { data, error } = await supabase
        .from("profiles")
        .select("onboarding_completed")
        .eq("id", session.user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        setError(error.message);
        setProfileStatus("error");
        return;
      }

      setProfileStatus(
        data?.onboarding_completed === true ? "complete" : "incomplete"
      );
    }

    checkProfile();

    return () => {
      active = false;
    };
  }, [session?.user.id, retryProfileCheck]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!supabase) return;

    setLoading(true);

    try {
      if (isRegistering) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        if (!data.session) {
          setMessage(
            "Registration successful. Please check your email to confirm your account."
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    if (!supabase) return;

    const { error } = await supabase.auth.signOut();

    if (error) setError(error.message);
  }

  if (loading) {
    return <div className="auth-loading">Loading your account...</div>;
  }

  if (!supabase) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h2>Supabase configuration missing</h2>
          <p>Please check your frontend/.env.local credentials.</p>
        </div>
      </div>
    );
  }

  if (session && profileStatus === "checking") {
    return (
      <div className="auth-loading">
        Preparing your personal workspace...
      </div>
    );
  }

  if (session && profileStatus === "error") {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h2>Unable to load your profile</h2>
          <p className="auth-error">{error}</p>
          <button
            type="button"
            onClick={() => {
              setError("");
              setRetryProfileCheck((current) => current + 1);
            }}
          >
            Try again
          </button>
          <button type="button" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (session && profileStatus === "incomplete") {
    return (
      <ProfileWizard
        userId={session.user.id}
        onComplete={() => setProfileStatus("complete")}
      />
    );
  }

  if (session && profileStatus === "complete") {
    return (
      <>
        <div className="auth-user-bar">
          <span>{session.user.email}</span>
          <button onClick={handleSignOut}>Sign out</button>
        </div>
        {children}
      </>
    );
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h1>LifeAdmin AI</h1>
        <p className="auth-subtitle">
          Your personal AI-powered life assistant
        </p>

        <h2>{isRegistering ? "Create your account" : "Welcome back"}</h2>

        <form onSubmit={handleSubmit}>
          <label htmlFor="auth-email">Email address</label>
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email"
            autoComplete="email"
            required
          />

          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            autoComplete={
              isRegistering ? "new-password" : "current-password"
            }
            minLength={6}
            required
          />

          {error && <p className="auth-error">{error}</p>}
          {message && <p className="auth-message">{message}</p>}

          <button type="submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : isRegistering
                ? "Create Account"
                : "Sign In"}
          </button>
        </form>

        <p className="auth-switch">
          {isRegistering
            ? "Already have an account?"
            : "Don't have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setIsRegistering(!isRegistering);
              setError("");
              setMessage("");
            }}
          >
            {isRegistering ? "Sign In" : "Register"}
          </button>
        </p>
      </div>
    </div>
  );
}
