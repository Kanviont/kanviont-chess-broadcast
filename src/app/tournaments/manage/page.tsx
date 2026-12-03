
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  CirclePlus,
  ClipboardList,
  Radio,
  Settings,
  Trophy,
  Users,
  LayoutDashboard,
  Swords,
  Monitor,
} from "lucide-react";

const tabs = [
  { name: "Overview", href: "/tournaments/manage", icon: LayoutDashboard },
  { name: "Players", href: "/tournaments/manage/players", icon: Users },
  { name: "Pairings", href: "/tournaments/manage/pairings", icon: Swords },
  { name: "Boards", href: "/tournaments/manage/devices", icon: Monitor },
  { name: "Results", href: "/tournaments/swiss/results", icon: ClipboardList },
  { name: "Broadcast", href: "/broadcast/rounds", icon: Radio },
];

type Tournament = {
  id: string;
  name: string;
  tournament_year: number;
  start_date: string | null;
  status: string;
};

export default function ManageTournaments() {
  const [showForm, setShowForm] = useState(false);

  const [tournamentName, setTournamentName] = useState("");
  const [tournamentYear, setTournamentYear] = useState("2026");
  const [startDate, setStartDate] = useState("");

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [access, setAccess] = useState<
    "checking" | "signed_out" | "not_approved" | "ready" | "error"
  >("checking");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function initialise() {
      setLoading(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (authError || !user) {
        setAccess("signed_out");
        setLoading(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("organizer_profiles")
        .select("is_active")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!active) return;

      if (profileError) {
        setAccess("error");
        setMessage(profileError.message);
        setLoading(false);
        return;
      }

      if (!profile?.is_active) {
        setAccess("not_approved");
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("tournaments")
        .select("id, name, tournament_year, start_date, status")
        .order("created_at", { ascending: false });

      if (!active) return;

      if (error) {
        setAccess("error");
        setMessage(error.message);
      } else {
        setTournaments(data ?? []);
        setAccess("ready");
      }

      setLoading(false);
    }

    initialise();

    return () => {
      active = false;
    };
  }, []);

  async function createTournament(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!tournamentName.trim()) return;

    const year = Number(tournamentYear);

    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      setMessage("Enter a valid tournament year.");
      return;
    }

    setSaving(true);
    setMessage("");

    const { data, error } = await supabase
      .from("tournaments")
      .insert({
        name: tournamentName.trim(),
        tournament_year: year,
        start_date: startDate || null,
        status: "draft",
      })
      .select("id, name, tournament_year, start_date, status")
      .single();

    if (error) {
      setMessage(error.message);
      setSaving(false);
      return;
    }

    setTournaments((previous) => [data, ...previous]);
    setTournamentName("");
    setTournamentYear("2026");
    setStartDate("");
    setShowForm(false);
    setSaving(false);
    setMessage("Tournament saved.");
  }

  if (access === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080f1c] text-white">
        <p className="text-sm text-[#d8ad58]">
          Verifying organiser access...
        </p>
      </main>
    );
  }

  if (access === "signed_out") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080f1c] px-5 text-white">
        <div className="max-w-md text-center">
          <Settings size={40} className="mx-auto text-[#d8ad58]" />
          <h1 className="mt-5 text-2xl font-black">Sign in required</h1>
          <p className="mt-3 text-sm text-gray-400">
            Sign in to access the Kanviont Chess organiser dashboard.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex rounded-xl bg-[#d8ad58] px-6 py-3 font-bold text-[#080f1c]"
          >
            Sign in
          </Link>
        </div>
      </main>
    );
  }

  if (access === "not_approved" || access === "error") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080f1c] px-5 text-white">
        <div className="max-w-md text-center">
          <Settings size={40} className="mx-auto text-[#d8ad58]" />
          <h1 className="mt-5 text-2xl font-black">
            {access === "not_approved"
              ? "Organiser approval required"
              : "Unable to load dashboard"}
          </h1>
          <p className="mt-3 text-sm text-gray-400">
            {message ||
              "Your account does not currently have organiser access."}
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex rounded-xl border border-white/10 px-6 py-3 text-sm"
          >
            Return home
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080f1c] text-white">
      <div className="mx-auto max-w-7xl px-5 py-10">
        <Link
          href="/tournaments"
          className="mb-8 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"
        >
          <ArrowLeft size={16} />
          Back to tournaments
        </Link>

        <div className="mb-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[#d8ad58]">
              <Settings size={15} />
              Tournament administration
            </div>

            <h1 className="text-3xl font-black tracking-tight md:text-5xl">
              Organiser Dashboard
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-6 text-gray-400">
              Manage tournaments, players, pairings, results and live chess
              broadcasts.
            </p>
          </div>

          <button
            onClick={() => {
              setMessage("");
              setShowForm(!showForm);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#d8ad58] px-5 py-3 text-sm font-bold text-[#080f1c] hover:bg-[#edc777]"
          >
            <CirclePlus size={18} />
            Create tournament
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={createTournament}
            className="mb-8 rounded-2xl border border-[#d8ad58]/30 bg-[#111c2d] p-6"
          >
            <h2 className="mb-5 text-lg font-bold">New tournament</h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <label className="mb-2 block text-sm text-gray-400">
                  Tournament name
                </label>
                <input
                  required
                  value={tournamentName}
                  onChange={(e) => setTournamentName(e.target.value)}
                  placeholder="Enter tournament name"
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  Tournament year
                </label>
                <input
                  type="number"
                  required
                  min="2000"
                  max="2100"
                  value={tournamentYear}
                  onChange={(e) => setTournamentYear(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  Start date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#d8ad58] px-6 py-3 text-sm font-bold text-[#080f1c] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save tournament"}
              </button>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-300"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {message && (
          <div className="mb-6 rounded-xl border border-[#d8ad58]/20 bg-[#d8ad58]/5 p-4 text-sm text-[#e6c783]">
            {message}
          </div>
        )}

        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "My tournaments",
              value: String(tournaments.length),
              icon: Trophy,
            },
            { label: "Registered players", value: "—", icon: Users },
            { label: "Rounds completed", value: "—", icon: Swords },
            { label: "Live broadcasts", value: "—", icon: Radio },
          ].map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.label}
                className="rounded-2xl border border-white/10 bg-[#101a2a] p-5"
              >
                <div className="mb-5 flex items-center justify-between">
                  <span className="text-sm text-gray-400">{stat.label}</span>
                  <Icon size={19} className="text-[#d8ad58]" />
                </div>
                <div className="text-3xl font-black">{stat.value}</div>
              </div>
            );
          })}
        </div>

        <div className="mb-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isOverview = tab.name === "Overview";

            return (
              <Link
                key={tab.name}
                href={tab.href}
                aria-current={isOverview ? "page" : undefined}
                className={`flex items-center justify-between rounded-xl border p-4 transition ${
                  isOverview
                    ? "border-[#d8ad58]/40 bg-[#d8ad58] text-[#080f1c]"
                    : "border-white/10 bg-[#101a2a] text-gray-300 hover:border-[#d8ad58]/50 hover:bg-[#172438] hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon size={19} />
                  <span className="text-sm font-semibold">
                    {tab.name}
                  </span>
                </span>
                {!isOverview && <ChevronRight size={17} />}
              </Link>
            );
          })}
        </div>

        <section className="rounded-2xl border border-white/10 bg-[#101a2a] p-6 md:p-8">
          <div className="mb-6 flex items-center gap-3">
            <LayoutDashboard className="text-[#d8ad58]" />
            <h2 className="text-xl font-bold">Tournament overview</h2>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-gray-400">
              Loading tournaments...
            </p>
          ) : tournaments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 px-6 py-14 text-center">
              <Trophy size={36} className="mx-auto mb-4 text-[#d8ad58]" />
              <h3 className="text-lg font-bold">No tournaments yet</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-400">
                Create your first tournament to begin managing registrations,
                rounds, pairings and broadcasts.
              </p>
              <button
                onClick={() => setShowForm(true)}
                className="mt-6 rounded-xl bg-[#d8ad58] px-5 py-3 text-sm font-bold text-[#080f1c]"
              >
                Create your first tournament
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {tournaments.map((tournament) => (
                <div
                  key={tournament.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#080f1c] p-5 sm:flex-row sm:items-center"
                >
                  <div>
                    <h3 className="font-bold">{tournament.name}</h3>
                    <p className="mt-1 text-xs text-gray-500">
                      {tournament.tournament_year}
                      {" · "}
                      {tournament.start_date || "Date not set"}
                    </p>
                  </div>

                  <span className="w-fit rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-semibold text-yellow-400">
                    {tournament.status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Link
            href="/tournaments/manage/players"
            className="rounded-2xl border border-white/10 bg-[#101a2a] p-5 transition hover:border-[#d8ad58]/40"
          >
            <div className="mb-3 flex items-center gap-3">
              <Users className="text-[#d8ad58]" size={20} />
              <h3 className="font-bold">Player management</h3>
            </div>
            <p className="text-sm leading-6 text-gray-400">
              Open the player management page to manage tournament competitors.
            </p>
          </Link>

          <Link
            href="/broadcast/rounds"
            className="rounded-2xl border border-white/10 bg-[#101a2a] p-5 transition hover:border-[#d8ad58]/40"
          >
            <div className="mb-3 flex items-center gap-3">
              <Radio className="text-[#d8ad58]" size={20} />
              <h3 className="font-bold">Broadcast control</h3>
            </div>
            <p className="text-sm leading-6 text-gray-400">
              Open round management and control which games are broadcast.
            </p>
          </Link>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-gray-500">
          <span>KANVIONT CHESS · ORGANISER TOOLS</span>
          <Link
            href="/tournaments"
            className="inline-flex items-center gap-1 hover:text-[#d8ad58]"
          >
            View tournaments <ChevronRight size={14} />
          </Link>
        </div>
      </div>
    </main>
  );
}
