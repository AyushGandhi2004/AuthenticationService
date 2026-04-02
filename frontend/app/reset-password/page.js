"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { apiFetch } from "@/lib/api";
import { AuthCard } from "@/components/AuthCard";
import { buttonClass, fieldClass } from "@/components/AuthFormStyles";

export default function ResetPasswordPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    setError("");

    try {
      const data = await apiFetch("/auth/reset-password", {
        method: "POST",
        body: { token, newPassword }
      });
      setMessage(data.message || "Password reset successful.");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center px-4">
      <AuthCard title="Reset password" subtitle="Choose a new strong password.">
        <form onSubmit={submit} className="space-y-4">
          <input
            className={fieldClass}
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            placeholder="New password"
            required
          />
          <button className={buttonClass} type="submit">Reset password</button>
        </form>
        {message ? <p className="mt-4 text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="mt-4 text-sm text-rose-600">{error}</p> : null}
      </AuthCard>
    </main>
  );
}
