"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

interface LoginPopupProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
}

export default function LoginPopup({
  open,
  onClose,
  onSuccess,
  title = "Log in",
}: LoginPopupProps) {
  const supabase = createClient();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setPassword("");
      setError("");
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: process.env.NEXT_PUBLIC_AUTH_EMAIL ?? "",
      password,
    });

    setLoading(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }

    onSuccess();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="relative light rounded-xl w-full max-w-sm p-5 flex flex-col gap-y-3 text-base"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 w-7 h-7 flex items-center justify-center rounded-full text-lg opacity-70 hover:opacity-100"
          aria-label="Close"
        >
          ×
        </button>
        <h2 className="text-xl pr-8">{title}</h2>

        <label
          htmlFor="login-password"
          className="flex flex-col gap-y-1 text-sm"
        >
          Password
          <input
            id="login-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="rounded-md border border-(--dark-color) h-10 px-3 w-full bg-transparent text-base outline-none focus:ring-2 focus:ring-(--dark-color)/30"
            required
            autoFocus
          />
        </label>

        {error && <p className="text-red-500 text-sm">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="dark border-styles px-8 py-2 text-base"
        >
          {loading ? "Logging in..." : "Login"}
        </button>
      </form>
    </div>
  );
}
