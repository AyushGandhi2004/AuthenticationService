"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { AuthCard } from "@/components/AuthCard";
import { buttonClass, fieldClass } from "@/components/AuthFormStyles";

export default function MfaChallengePage() {
  const searchParams = useSearchParams();
  const tempToken = searchParams.get("tempToken") || "";
  const [code, setCode] = useState("");
  const [backupCode, setBackupCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { setAccessToken } = useAuth();
  const router = useRouter();

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const data = await apiFetch("/auth/mfa/challenge", {
        method: "POST",
        body: { tempToken, code: code || undefined, backupCode: backupCode || undefined }
      });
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
      <AuthCard title="MFA Challenge" subtitle="Enter TOTP code or backup code.">
        <form className="space-y-4" onSubmit={submit}>
          <input
            className={fieldClass}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="6-digit TOTP code"
            inputMode="numeric"
          />
          <input
            className={fieldClass}
            value={backupCode}
            onChange={(event) => setBackupCode(event.target.value)}
            placeholder="Backup code (optional)"
          />
          <button className={buttonClass} disabled={loading} type="submit">
            {loading ? "Verifying..." : "Verify MFA"}
          </button>
        </form>
        {error ? <p className="mt-4 text-sm text-rose-600">{error}</p> : null}
      </AuthCard>
    </main>
  );
}
