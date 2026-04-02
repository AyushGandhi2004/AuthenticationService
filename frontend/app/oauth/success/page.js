"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export default function OAuthSuccessPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("accessToken") || "";
  const router = useRouter();
  const { setAccessToken } = useAuth();

  useEffect(() => {
    if (token) {
      setAccessToken(token);
      router.replace("/");
    }
  }, [token, setAccessToken, router]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center px-4">
      <p className="text-sm text-slate-700">Completing OAuth sign-in...</p>
    </main>
  );
}
