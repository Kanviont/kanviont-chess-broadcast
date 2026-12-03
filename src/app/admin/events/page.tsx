
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  RefreshCw,
  Trophy,
  CalendarDays,
  Radio,
  Search,
  X,
  ExternalLink,
} from "lucide-react";

type Tournament = {
  id: string;
  name: string;
  tournament_year: number;
  start_date: string | null;
  end_date: string | null;
  status: string;
  created_at: string;
};

const STATUSES = ["draft", "registration", "active", "completed"];

function statusStyle(status: string) {
  switch (status?.toLowerCase()) {
    case "active":
      return "border-emerald-500/20 bg-emerald-500/10 text-emerald-400";
    case "registration":
      return "border-blue-500/20 bg-blue-500/10 text-blue-400";
    case "completed":
      return "border-purple-500/20 bg-purple-500/10 text-purple-400";
    default:
      return "border-gray-500/20 bg-gray-500/10 text-gray-400";
  }
}

export default function AdminEventsPage() {
  const [supabase, setSupabase] = useState<
    typeof import("@/lib/supabase").supabase | null
  >(null);

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState("");
  const [year, setYear] = useState(2026);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState("draft");

  useEffect(() => {
    import("@/lib/supabase")
      .then((module) => setSupabase(module.supabase))
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Supabase failed to initialise.");
        setLoading(false);
      });
  }, []);

  const loadTournaments = useCallback(async () => {
    if (!supabase) return;

    setLoading(true);
    setError("");

    try {
      const { data, error: queryError } = await supabase
        .from("tournaments")
        .select("id, name, tournament_year, start_date, end_date, status, created_at")
        .order("created_at", { ascending: false });

      if (queryError) throw queryError;

      setTournaments((data ?? []) as Tournament[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load tournaments.");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    if (supabase) void loadTournaments();
  }, [supabase, loadTournaments]);

  async function createTournament(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!supabase) {
      setError("Supabase is not ready.");
      return;
    }

    if (!name.trim()) {
      setError("Enter a tournament name.");
      return;
    }

    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      setError("Enter a valid tournament year.");
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      setError("End date cannot be before start date.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const { error: insertError } = await supabase
        .from("tournaments")
        .insert({
          name: name.trim(),
          tournament_year: year,
          start_date: startDate || null,
          end_date: endDate || null,
          status,
        });

      if (insertError) throw insertError;

      setName("");
      setYear(2026);
      setStartDate("");
      setEndDate("");
      setStatus("draft");
      setShowCreate(false);

      await loadTournaments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create tournament.");
    } finally {
      setSaving(false);
    }
  }

  const filteredTournaments = tournaments.filter((tournament) => {
    const query = search.toLowerCase().trim();

    return (
      tournament.name.toLowerCase().includes(query) ||
      String(tournament.tournament_year).includes(query)
    );
  });

  const count = (value: string) =>
    tournaments.filter(
      (tournament) => tournament.status?.toLowerCase() === value
    ).length;

  return (
    <main className="min-h-screen bg-[#080f1c] px-4 py-10 text-white">
      <div className="mx-auto max-w-7xl space-y-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold tracking-[0.25em] text-amber-400">
              KANVIONT CHESS
            </p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
              Tournament Management
            </h1>
            <p className="mt-2 text-gray-400">
              Create and manage tournaments from one place.
            </p>
          </div>

          <button
            onClick={() => {
              setError("");
              setShowCreate(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-bold text-black hover:bg-amber-400"
          >
            <Plus size={18} />
            Create Tournament
          </button>
        </header>

        {error && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
            <p>{error}</p>
            <button onClick={() => setError("")} aria-label="Dismiss error">
              <X size={18} />
            </button>
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "All tournaments", value: tournaments.length, icon: Trophy },
            { label: "Drafts", value: count("draft"), icon: CalendarDays },
            { label: "Registration", value: count("registration"), icon: Plus },
            { label: "Active", value: count("active"), icon: Radio },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-white/10 bg-white/5 p-5">
              <item.icon className="mb-3 text-amber-400" size={22} />
              <p className="text-2xl font-bold">{item.value}</p>
              <p className="mt-1 text-sm text-gray-400">{item.label}</p>
            </div>
          ))}
        </section>

        {showCreate && (
          <section className="rounded-xl border border-amber-400/30 bg-[#101c2e] p-5 sm:p-7">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold">Create tournament</h2>
              <button onClick={() => setShowCreate(false)} aria-label="Close form">
                <X className="text-gray-400 hover:text-white" />
              </button>
            </div>

            <form onSubmit={createTournament} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-2 block text-sm text-gray-300">Tournament name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kanviont Open Chess Championship"
                  className="w-full rounded-lg border border-white/10 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">Tournament year</label>
                <input
                  type="number"
                  min="2000"
                  max="2100"
                  required
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400"
                >
                  {STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {value.charAt(0).toUpperCase() + value.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">Start date</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#080f1c] px-4 py-3 text-white outline-none focus:border-amber-400" />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">End date</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#080f1c] px-4 py-3 text-white outline-none focus:border-amber-400" />
              </div>

              <div className="flex flex-wrap gap-3 pt-2 sm:col-span-2">
                <button type="submit" disabled={saving}
                  className="rounded-lg bg-amber-500 px-6 py-3 font-bold text-black hover:bg-amber-400 disabled:opacity-50">
                  {saving ? "Creating..." : "Create tournament"}
                </button>
                <button type="button" onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-white/10 px-6 py-3 text-gray-300 hover:bg-white/5">
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Your tournaments</h2>
              <p className="mt-1 text-sm text-gray-400">Tournaments stored in your database.</p>
            </div>
            <button onClick={() => void loadTournaments()} disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={17} />
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tournaments..."
              className="w-full rounded-lg border border-white/10 bg-[#101c2e] py-3 pl-10 pr-4 outline-none focus:border-amber-400" />
          </div>

          {loading ? (
            <p className="py-10 text-center text-gray-400">Loading tournaments...</p>
          ) : filteredTournaments.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-10 text-center">
              <Trophy className="mx-auto mb-4 text-gray-500" size={35} />
              <h3 className="font-bold">No tournaments found</h3>
              <p className="mt-2 text-sm text-gray-400">
                {search ? "Try another search." : "Create your first tournament to get started."}
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredTournaments.map((tournament) => (
                <article key={tournament.id} className="rounded-xl border border-white/10 bg-white/5 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold">{tournament.name}</h3>
                      <p className="mt-1 text-sm text-gray-400">{tournament.tournament_year}</p>
                    </div>
                    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusStyle(tournament.status)}`}>
                      {tournament.status}
                    </span>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-4 text-sm text-gray-400">
                    <span>Start: {tournament.start_date || "Not set"}</span>
                    <span>End: {tournament.end_date || "Not set"}</span>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-3 border-t border-white/10 pt-4">
                    <Link href={`/events/${tournament.id}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400">
                      Manage tournament <ExternalLink size={14} />
                    </Link>
                    <Link href="/broadcast"
                      className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-gray-300 hover:bg-white/10">
                      <Radio size={14} /> Broadcasts
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
