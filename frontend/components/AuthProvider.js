"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState("");

  const value = useMemo(() => ({
    accessToken,
    setAccessToken,
    async refreshAccessToken() {
      const data = await apiFetch("/auth/refresh", { method: "POST" });
      setAccessToken(data.accessToken || "");
      return data.accessToken || "";
    },
    async logout() {
      if (accessToken) {
        await apiFetch("/auth/logout", { method: "POST", accessToken });
      }
      setAccessToken("");
    }
  }), [accessToken]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
