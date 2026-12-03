
"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldCheck, Send } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function OrganiserApplicationPage() {
  const [fullName, setFullName] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function submitApplication(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    const { data: authData } = await supabase.auth.getUser();

    if (!authData.user) {
      setMessage("Please sign in before applying.");
      setLoading(false);
      return;
    }

    const { error } = await supabase
      .from("organizer_applications")
      .insert({
        user_id: authData.user.id,
        full_name: fullName.trim(),
        organisation_name: organisation.trim() || null,
        reason: reason.trim() || null,
      });

    if (error) {
      setMessage(
        error.code === "23505"
          ? "You have already submitted an application."
          : error.message
      );
    } else {
      setSubmitted(true);
    }

    setLoading(false);
  }

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-16 text-white">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/"
          className="mb-8 inline-block text-sm text-gray-400 hover:text-white"
        >
          ← Back to Kanviont Chess
        </Link>

        <div className="mb-8">
          <div className="mb-4 inline-flex rounded-xl border border-[#d6ad60]/20 bg-[#d6ad60]/10 p-3">
            <ShieldCheck className="h-7 w-7 text-[#d6ad60]" />
          </div>

          <h1 className="text-4xl font-bold">Become a tournament organiser</h1>
          <p className="mt-3 text-gray-400">
            Apply for permission to create and manage tournaments on Kanviont Chess.
            Applications are reviewed by our platform team.
          </p>
        </div>

        {submitted ? (
          <div className="rounded-2xl border border-green-500/20 bg-[#101827] p-8">
            <h2 className="text-2xl font-bold text-green-400">
              Application received
            </h2>
            <p className="mt-3 text-gray-400">
              Thank you. Your application is now pending review.
              You will receive organiser access only after approval.
            </p>
            <Link
              href="/tournaments"
              className="mt-6 inline-block rounded-xl bg-[#d6ad60] px-5 py-3 font-semibold text-black"
            >
              Return to tournaments
            </Link>
          </div>
        ) : (
          <form
            onSubmit={submitApplication}
            className="space-y-6 rounded-2xl border border-white/10 bg-[#101827] p-7"
          >
            <label className="block">
              <span className="mb-2 block text-sm text-gray-300">
                Your full name
              </span>
              <input
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#d6ad60]"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm text-gray-300">
                Club, school or organisation
              </span>
              <input
                maxLength={160}
                value={organisation}
                onChange={(e) => setOrganisation(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#d6ad60]"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm text-gray-300">
                Why would you like to organise tournaments on Kanviont?
              </span>
              <textarea
                rows={4}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Tell us about your tournaments or organising experience."
                className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#d6ad60]"
              />
            </label>

            {message && (
              <p className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-300">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#d6ad60] px-5 py-4 font-bold text-black hover:bg-[#e7c27d] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {loading ? "Submitting..." : "Submit application"}
            </button>

            <p className="text-center text-xs text-gray-500">
              You must be signed in. Approval is required before you can manage tournaments.
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
