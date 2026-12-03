
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Crown, LockKeyhole, Mail, ArrowRight } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    router.replace("/tournaments/manage");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080f1c] px-5 py-12 text-white">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-10 flex items-center justify-center gap-3">
          <div className="rounded-xl bg-[#D6AD63] p-3 text-[#080f1c]">
            <Crown size={27} />
          </div>
          <div>
            <p className="text-lg font-black tracking-wider">KANVIONT CHESS</p>
            <p className="text-[10px] font-bold tracking-[0.25em] text-[#D6AD63]">
              THE FUTURE OF CHESS
            </p>
          </div>
        </Link>

        <div className="rounded-2xl border border-white/10 bg-[#101a2a] p-7 sm:p-9">
          <p className="text-xs font-bold tracking-[0.2em] text-[#D6AD63]">
            ORGANISER ACCESS
          </p>

          <h1 className="mt-3 text-3xl font-black">Welcome back.</h1>

          <p className="mt-3 text-sm leading-6 text-gray-400">
            Sign in to access your Kanviont Chess organiser dashboard.
          </p>

          <form onSubmit={handleLogin} className="mt-8 space-y-5">
            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-300">
                Email address
              </label>
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#080f1c] px-4">
                <Mail size={18} className="text-gray-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-transparent py-4 text-sm outline-none placeholder:text-gray-600"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-300">
                Password
              </label>
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#080f1c] px-4">
                <LockKeyhole size={18} className="text-gray-500" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full bg-transparent py-4 text-sm outline-none placeholder:text-gray-600"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D6AD63] px-5 py-4 font-bold text-[#080f1c] transition hover:bg-[#E7C17D] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign in"}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>
        </div>

        <p className="mt-7 text-center text-xs text-gray-500">
          KANVIONT CHESS · INNOVATING AFRICA. TOGETHER.
        </p>
      </div>
    </main>
  );
}
