"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { AuthCard } from "@/components/AuthCard";
import { buttonClass, fieldClass } from "@/components/AuthFormStyles";

export default function LoginPage() {
  const { setAccessToken } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await apiFetch("/auth/login", {
        method: "POST",
        body: {
          email,
          password,
          deviceFingerprint: `${navigator.platform}-${navigator.userAgent}`
        }
      });

      if (data.mfaRequired) {
        router.push(`/mfa?tempToken=${encodeURIComponent(data.tempToken)}`);
        return;
      }

      setAccessToken(data.accessToken || "");
      router.push("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center px-4">
      <AuthCard title="Sign in" subtitle="Access token lives in memory. Refresh token is HTTPOnly cookie.">
        <form onSubmit={onSubmit} className="space-y-4">
          <input
            className={fieldClass}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email"
            required
          />
          <input
            className={fieldClass}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Password"
            required
          />
          <button className={buttonClass} type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Login"}
          </button>
        </form>

        <a
          className="mt-4 block rounded-lg border border-slate-300 px-4 py-2 text-center text-sm text-slate-900"
          href={`${process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api"}/auth/oauth/google`}
        >
          Continue with Google
        </a>

        {error ? <p className="mt-4 text-sm text-rose-600">{error}</p> : null}

        <div className="mt-6 flex items-center justify-between text-sm text-slate-600">
          <Link className="text-sky-700" href="/register">Create account</Link>
          <Link className="text-sky-700" href="/forgot-password">Forgot password</Link>
        </div>
      </AuthCard>
    </main>
  );
}
