"use client";

import Link from "next/link";
import { useState } from "react";
import { apiFetch } from "@/lib/api";
import { AuthCard } from "@/components/AuthCard";
import { buttonClass, fieldClass } from "@/components/AuthFormStyles";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const data = await apiFetch("/auth/register", {
        method: "POST",
        body: { email, password }
      });
      setMessage(data.message || "Registration successful.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center px-4">
      <AuthCard
        title="Create account"
        subtitle="Use a strong password. Verification link expires in 10 minutes."
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <input
            className={fieldClass}
            type="email"
            placeholder="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <input
            className={fieldClass}
            type="password"
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <button className={buttonClass} disabled={loading} type="submit">
            {loading ? "Creating account..." : "Register"}
          </button>
        </form>

        {error ? <p className="mt-4 text-sm text-rose-600">{error}</p> : null}
        {message ? <p className="mt-4 text-sm text-emerald-700">{message}</p> : null}

        <p className="mt-6 text-sm text-slate-600">
          Already registered? <Link className="text-sky-700" href="/login">Login</Link>
        </p>
      </AuthCard>
    </main>
  );
}
