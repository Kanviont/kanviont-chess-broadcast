
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Radio,
  CheckCircle2,
  Loader2,
  Clock,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type Package = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  max_rounds: number | null;
  max_boards: number | null;
  price_usd: number | null;
};

export default function HostTournamentPage() {
  const [packages, setPackages] = useState<Package[]>([]);
  const [packageId, setPackageId] = useState("");
  const [name, setName] = useState("");
  const [year, setYear] = useState("2026");
  const [date, setDate] = useState("");
  const [rounds, setRounds] = useState("5");
  const [boards, setBoards] = useState("10");

  const [organiserMessage, setOrganiserMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const [earlyAccess, setEarlyAccess] = useState(true);
  const [earlyAccessEndsAt, setEarlyAccessEndsAt] = useState(
    "2027-02-01T00:00:00+02:00"
  );

  useEffect(() => {
    async function loadPage() {
      setLoading(true);

      // Load billing settings
      const { data: billingSettings, error: billingError } =
        await supabase
          .from("platform_billing_settings")
          .select("early_access_ends_at, billing_enabled")
          .eq("id", true)
          .single();

      if (billingError) {
        setErrorMessage(
          `Could not load billing settings: ${billingError.message}`
        );
        setEarlyAccess(true);
      } else {
        setEarlyAccessEndsAt(
          billingSettings.early_access_ends_at
        );

        const launchDate = new Date(
          billingSettings.early_access_ends_at
        );

        setEarlyAccess(
          !billingSettings.billing_enabled ||
            new Date() < launchDate
        );
      }

      // Load broadcasting packages
      const { data, error } = await supabase
        .from("broadcast_packages")
        .select("*")
        .eq("is_active", true)
        .order("price_usd", {
          ascending: true,
          nullsFirst: false,
        });

      if (error) {
        setErrorMessage((previous) =>
          previous
            ? `${previous} | ${error.message}`
            : error.message
        );
      } else {
        setPackages(data || []);

        if (data?.length) {
          setPackageId(data[0].id);
          setRounds(
            String(Math.min(5, data[0].max_rounds || 5))
          );
          setBoards(
            String(Math.min(10, data[0].max_boards || 10))
          );
        }
      }

      setLoading(false);
    }

    loadPage();
  }, []);

  const selectedPackage = packages.find(
    (item) => item.id === packageId
  );

  const isCustomPackage = selectedPackage?.slug === "custom";

  const pricingConfigured =
    !!selectedPackage &&
    (isCustomPackage ||
      (selectedPackage.price_usd !== null &&
        selectedPackage.price_usd > 0));

  const displayedPrice = earlyAccess
    ? "FREE"
    : !selectedPackage
      ? "Select a package"
      : isCustomPackage
        ? "Custom quotation"
        : selectedPackage.price_usd === null
          ? "Contact Kanviont"
          : selectedPackage.price_usd > 0
            ? `$${Number(selectedPackage.price_usd).toFixed(2)}`
            : "Pricing to be announced";

  async function submitApplication(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setErrorMessage("");

    const { data: authData } = await supabase.auth.getUser();

    if (!authData.user) {
      setErrorMessage(
        "Please sign in before submitting a hosting application."
      );
      return;
    }

    const selectedRounds = Number(rounds);
    const selectedBoards = Number(boards);

    if (!selectedPackage) {
      setErrorMessage(
        "Please select a broadcasting package."
      );
      return;
    }

    if (
      selectedRounds < 1 ||
      selectedBoards < 1 ||
      !Number.isInteger(selectedRounds) ||
      !Number.isInteger(selectedBoards) ||
      (selectedPackage.max_rounds !== null &&
        selectedRounds > selectedPackage.max_rounds) ||
      (selectedPackage.max_boards !== null &&
        selectedBoards > selectedPackage.max_boards)
    ) {
      setErrorMessage(
        "Your requested rounds or boards exceed this package's limits."
      );
      return;
    }

    if (!earlyAccess && !pricingConfigured) {
      setErrorMessage(
        "Paid broadcasting prices have not yet been configured. Please contact Kanviont."
      );
      return;
    }

    setSubmitting(true);

    // Create tournament
    const { data: tournament, error: tournamentError } =
      await supabase
        .from("tournaments")
        .insert({
          name,
          tournament_year: Number(year),
          start_date: date || null,
          status: "draft",
          created_by: authData.user.id,
        })
        .select("id")
        .single();

    if (tournamentError || !tournament) {
      setErrorMessage(
        tournamentError?.message ||
          "Could not create tournament."
      );
      setSubmitting(false);
      return;
    }

    // Submit hosting request
    const { error: requestError } = await supabase
      .from("tournament_hosting_requests")
      .insert({
        tournament_id: tournament.id,
        organiser_user_id: authData.user.id,
        package_id: selectedPackage.id,
        requested_rounds: selectedRounds,
        requested_boards: selectedBoards,
        quoted_price_usd: earlyAccess
          ? 0
          : selectedPackage.price_usd,
        organiser_message:
          organiserMessage.trim() || null,
        status: "pending",
        payment_status: earlyAccess
          ? "not_required"
          : "pending",
      });

    if (requestError) {
      setErrorMessage(
        `The hosting request could not be created: ${requestError.message}`
      );
      setSubmitting(false);
      return;
    }

    setSuccess(true);
    setSubmitting(false);
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#080d18] p-10 text-center text-gray-400">
        Loading broadcasting packages...
      </main>
    );
  }

  if (success) {
    return (
      <main className="min-h-screen bg-[#080d18] px-5 py-20 text-white">
        <div className="mx-auto max-w-xl rounded-3xl border border-green-500/20 bg-[#101827] p-10 text-center">
          <CheckCircle2 className="mx-auto mb-5 h-14 w-14 text-green-400" />

          <h1 className="text-3xl font-bold">
            Application submitted!
          </h1>

          <p className="mt-4 text-gray-400">
            Your tournament has been submitted for Kanviont approval.
            You will need approval before broadcasting can be activated.
          </p>

          {earlyAccess && (
            <p className="mt-4 text-sm font-semibold text-green-400">
              Your early-access broadcasting application is free.
              No payment is required.
            </p>
          )}

          <Link
            href="/tournaments"
            className="mt-8 inline-block rounded-xl bg-[#d6ad60] px-6 py-3 font-semibold text-black"
          >
            View tournaments
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-12 text-white">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/tournaments"
          className="mb-8 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to tournaments
        </Link>

        <div className="mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#d6ad60]/20 bg-[#d6ad60]/10 px-4 py-2 text-sm text-[#d6ad60]">
            <Radio className="h-4 w-4" />
            Tournament hosting
          </div>

          <h1 className="text-4xl font-bold">
            Host your tournament
          </h1>

          <p className="mt-3 text-gray-400">
            Apply to host and broadcast your chess tournament on Kanviont Chess.
          </p>
        </div>

        <div className="mb-8 rounded-2xl border border-green-500/20 bg-green-500/5 p-5">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-green-400" />
            <h2 className="font-bold text-green-400">
              {earlyAccess
                ? "Free early access"
                : "Paid broadcasting"}
            </h2>
          </div>

          {earlyAccess ? (
            <p className="mt-2 text-sm text-gray-300">
              Kanviont Chess broadcasting is currently free.
              All active packages are available at no charge during
              early access. No payment is required.
            </p>
          ) : (
            <p className="mt-2 text-sm text-gray-300">
              Kanviont Chess has entered its paid broadcasting phase.
              Package prices are displayed below.
            </p>
          )}

          <p className="mt-2 text-xs text-gray-500">
            {earlyAccess
              ? `Early access ends on ${new Date(
                  earlyAccessEndsAt
                ).toLocaleDateString()}.`
              : "All hosting applications remain subject to Kanviont approval."}
          </p>
        </div>

        <form
          onSubmit={submitApplication}
          className="space-y-8 rounded-3xl border border-white/10 bg-[#101827] p-6 sm:p-9"
        >
          <section>
            <h2 className="mb-5 text-xl font-bold">
              Tournament details
            </h2>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className="mb-2 block text-sm text-gray-300">
                  Tournament name
                </span>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Bulawayo Open Chess Championship"
                  className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#d6ad60]"
                />
              </label>

              <label>
                <span className="mb-2 block text-sm text-gray-300">
                  Tournament year
                </span>
                <input
                  required
                  type="number"
                  min="2026"
                  max="2100"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#d6ad60]"
                />
              </label>

              <label>
                <span className="mb-2 block text-sm text-gray-300">
                  Start date
                </span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#d6ad60]"
                />
              </label>
            </div>
          </section>

          <div className="border-t border-white/10" />

          <section>
            <h2 className="mb-2 text-xl font-bold">
              Broadcasting package
            </h2>

            <p className="mb-5 text-sm text-gray-400">
              Select the package that matches your tournament.
            </p>

            {packages.length === 0 ? (
              <p className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4 text-sm text-yellow-300">
                No broadcasting packages are currently available.
                Please contact Kanviont.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {packages.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPackageId(item.id);

                      if (item.max_rounds !== null) {
                        setRounds(
                          String(
                            Math.min(
                              Number(rounds),
                              item.max_rounds
                            )
                          )
                        );
                      }

                      if (item.max_boards !== null) {
                        setBoards(
                          String(
                            Math.min(
                              Number(boards),
                              item.max_boards
                            )
                          )
                        );
                      }
                    }}
                    className={`rounded-2xl border p-5 text-left transition ${
                      packageId === item.id
                        ? "border-[#d6ad60] bg-[#d6ad60]/10"
                        : "border-white/10 bg-[#080d18] hover:border-white/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-bold">{item.name}</h3>

                      <span className="text-lg font-bold text-[#d6ad60]">
                        {earlyAccess
                          ? "FREE"
                          : item.slug === "custom"
                            ? "Custom"
                            : item.price_usd && item.price_usd > 0
                              ? `$${Number(
                                  item.price_usd
                                ).toFixed(2)}`
                              : "Coming soon"}
                      </span>
                    </div>

                    <p className="mt-2 text-sm text-gray-400">
                      {item.description}
                    </p>

                    <p className="mt-3 text-xs text-gray-500">
                      {item.max_rounds ?? "Custom"} rounds ·{" "}
                      {item.max_boards ?? "Custom"} boards
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          <div className="border-t border-white/10" />

          <section>
            <h2 className="mb-5 text-xl font-bold">
              Broadcast requirements
            </h2>

            <div className="grid gap-5 sm:grid-cols-2">
              <label>
                <span className="mb-2 block text-sm text-gray-300">
                  Number of rounds
                </span>
                <input
                  type="number"
                  min="1"
                  max={selectedPackage?.max_rounds ?? 100}
                  required
                  value={rounds}
                  onChange={(e) => setRounds(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#d6ad60]"
                />
              </label>

              <label>
                <span className="mb-2 block text-sm text-gray-300">
                  Number of boards
                </span>
                <input
                  type="number"
                  min="1"
                  max={selectedPackage?.max_boards ?? 500}
                  required
                  value={boards}
                  onChange={(e) => setBoards(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#d6ad60]"
                />
              </label>
            </div>

            <label className="mt-5 block">
              <span className="mb-2 block text-sm text-gray-300">
                Additional information (optional)
              </span>
              <textarea
                rows={4}
                value={organiserMessage}
                onChange={(e) =>
                  setOrganiserMessage(e.target.value)
                }
                placeholder="Tell us about your tournament or any special broadcasting requirements."
                className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#d6ad60]"
              />
            </label>
          </section>

          <div className="rounded-2xl border border-[#d6ad60]/20 bg-[#d6ad60]/5 p-5">
            <p className="text-sm text-gray-400">
              {earlyAccess
                ? "Early-access price"
                : "Package price"}
            </p>

            <p className="mt-1 text-3xl font-bold text-[#d6ad60]">
              {displayedPrice}
            </p>

            <p className="mt-2 text-xs text-gray-500">
              {earlyAccess
                ? "No payment is required during early access. Your application must still be approved by Kanviont."
                : "Payment instructions will be provided after your hosting application is reviewed."}
            </p>
          </div>

          {errorMessage && (
            <p className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-300">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={
              submitting ||
              packages.length === 0 ||
              (!earlyAccess && !pricingConfigured)
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#d6ad60] px-6 py-4 font-bold text-black transition hover:bg-[#e7c27d] disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Submitting...
              </>
            ) : (
              "Submit hosting application"
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
