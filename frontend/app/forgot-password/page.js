"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api";
import { AuthCard } from "@/components/AuthCard";
import { buttonClass, fieldClass } from "@/components/AuthFormStyles";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    setError("");

    try {
      const data = await apiFetch("/auth/forgot-password", {
        method: "POST",
        body: { email }
      });
      setMessage(data.message || "If account exists, reset link sent.");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center px-4">
      <AuthCard title="Forgot password" subtitle="A reset link expires in 10 minutes.">
        <form onSubmit={submit} className="space-y-4">
          <input
            className={fieldClass}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email"
            required
          />
          <button className={buttonClass} type="submit">Send reset link</button>
        </form>
        {message ? <p className="mt-4 text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="mt-4 text-sm text-rose-600">{error}</p> : null}
      </AuthCard>
    </main>
  );
}
