"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AuthCard } from "@/components/AuthCard";

export default function VerifyEmailPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [status, setStatus] = useState("Verifying token...");

  useEffect(() => {
    async function verify() {
      if (!token) {
        setStatus("Verification token missing.");
        return;
      }

      try {
        const data = await apiFetch("/auth/verify-email", {
          method: "POST",
          body: { token }
        });
        setStatus(data.message || "Email verified successfully.");
      } catch (err) {
        setStatus(err.message);
      }
    }

    verify();
  }, [token]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center px-4">
      <AuthCard title="Email verification" subtitle={status}>
        <Link className="text-sm text-sky-700" href="/login">Go to login</Link>
      </AuthCard>
    </main>
  );
}
