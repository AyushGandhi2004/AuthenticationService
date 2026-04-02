"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/api";

export default function SessionsPage() {
  const { accessToken, refreshAccessToken } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const token = accessToken || (await refreshAccessToken());
      const data = await apiFetch("/auth/sessions", { accessToken: token });
      setSessions(data.sessions || []);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [accessToken, refreshAccessToken]);

  async function revoke(sessionId) {
    try {
      const token = accessToken || (await refreshAccessToken());
      await apiFetch(`/auth/sessions/${sessionId}`, {
        method: "DELETE",
        accessToken: token
      });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      load();
    }, 0);

    return () => clearTimeout(timer);
  }, [load]);

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-slate-900">Active sessions</h1>
      <p className="mt-2 text-sm text-slate-600">Review and revoke suspicious devices.</p>
      {error ? <p className="mt-4 text-sm text-rose-600">{error}</p> : null}
      {loading ? <p className="mt-4 text-sm text-slate-600">Loading sessions...</p> : null}
      <div className="mt-6 space-y-3">
        {sessions.map((session) => (
          <article key={session.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="font-medium text-slate-900">{session.device_name || "Unknown device"}</p>
            <p className="text-sm text-slate-600">{session.ip_address} • {session.country || "Unknown country"}</p>
            <p className="text-xs text-slate-500">{session.user_agent}</p>
            <div className="mt-3 flex items-center gap-3">
              {session.isCurrent ? <span className="text-xs text-emerald-700">Current session</span> : null}
              {!session.isCurrent ? (
                <button
                  className="rounded-md bg-rose-600 px-3 py-1 text-xs text-white"
                  onClick={() => revoke(session.id)}
                  type="button"
                >
                  Revoke
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
