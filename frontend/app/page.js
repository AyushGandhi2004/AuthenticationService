"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/api";

export default function HomePage() {
  const { accessToken, setAccessToken, refreshAccessToken, logout } = useAuth();
  const [status, setStatus] = useState("Not authenticated");

  async function tryRefresh() {
    try {
      const token = await refreshAccessToken();
      if (token) {
        setStatus("Session refreshed using HTTPOnly refresh token");
      }
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function setupMfa() {
    try {
      let token = accessToken;
      if (!token) {
        token = await refreshAccessToken();
        setAccessToken(token);
      }
      const data = await apiFetch("/auth/mfa/setup", { method: "POST", accessToken: token });
      setStatus(`Scan TOTP: ${data.otpauthUrl}`);
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function doLogout() {
    try {
      await logout();
      setStatus("Logged out");
    } catch (error) {
      setStatus(error.message);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-10">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-3xl font-semibold text-slate-900">Secure Authentication Service</h1>
        <p className="mt-2 text-sm text-slate-600">
          Implemented: registration, email verification, login, MFA, token refresh, session listing and revocation.
        </p>
        <p className="mt-3 text-sm text-sky-800">Status: {status}</p>
      </header>

      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link className="rounded-xl bg-slate-900 px-4 py-3 text-sm text-white" href="/register">Register</Link>
        <Link className="rounded-xl bg-slate-900 px-4 py-3 text-sm text-white" href="/login">Login</Link>
        <Link className="rounded-xl bg-slate-900 px-4 py-3 text-sm text-white" href="/forgot-password">Forgot Password</Link>
        <Link className="rounded-xl bg-slate-900 px-4 py-3 text-sm text-white" href="/sessions">Manage Sessions</Link>
      </section>

      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        <button className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm" type="button" onClick={tryRefresh}>
          Refresh Access Token
        </button>
        <button className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm" type="button" onClick={setupMfa}>
          Start MFA Setup
        </button>
        <button className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" type="button" onClick={doLogout}>
          Logout
        </button>
      </section>
    </main>
  );
}
