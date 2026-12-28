"use client";

import { FormEvent, useState } from "react";

import ThemeToggle from "@/components/ThemeToggle";

type LoginFormProps = {
  allowSignup: boolean;
  allowDevLogin: boolean;
};

type AuthMode = "login" | "signup";

export default function LoginForm({ allowSignup, allowDevLogin }: LoginFormProps) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [devLoading, setDevLoading] = useState(false);
  const [error, setError] = useState("");

  const submitLabel = mode === "login" ? "Sign In" : "Create Account";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!username.trim() || !password) {
      setError("Username and password are required.");
      return;
    }

    if (mode === "signup" && !allowSignup) {
      setError("Sign up is disabled.");
      return;
    }

    setLoading(true);
    setError("");

    const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username,
          password,
        }),
      });

      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        setError(payload?.error ?? "Authentication failed.");
        return;
      }

      location.replace("/budget");
    } catch {
      setError("Unable to reach the server.");
    } finally {
      setLoading(false);
    }
  };

  const handleDevLogin = async () => {
    setDevLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/dev-login", {
        method: "POST",
      });

      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        setError(payload?.error ?? "Development login failed.");
        return;
      }

      location.replace("/budget");
    } catch {
      setError("Unable to reach the server.");
    } finally {
      setDevLoading(false);
    }
  };

  return (
    <section className="login">
      <div className="brand">
        <span className="mark" />
        Budget
      </div>
      <h1>{mode === "login" ? "Sign in" : "Create account"}</h1>
      <form className="stack" onSubmit={handleSubmit}>
        <label>
          Username
          <input
            name="username"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {mode === "signup" && (
          <small>
            Use 3–32 letters, numbers, hyphens or underscores for your username and 8–128 characters
            for your password.
          </small>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={loading || devLoading}>
          {loading ? "Please wait…" : submitLabel}
        </button>
      </form>
      {allowSignup && (
        <button
          className="text-button"
          onClick={() => {
            setError("");
            setMode(mode === "login" ? "signup" : "login");
          }}
        >
          {mode === "login" ? "Create an account" : "Back to sign in"}
        </button>
      )}
      {allowDevLogin && (
        <button className="text-button" disabled={loading || devLoading} onClick={handleDevLogin}>
          Development login
        </button>
      )}
      <ThemeToggle />
    </section>
  );
}
