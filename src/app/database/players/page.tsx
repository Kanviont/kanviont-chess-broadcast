
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Search,
  Users,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  AlertCircle,
  Loader2,
  UserRound,
} from "lucide-react";

type Player = {
  id: string;
  full_name: string;
  fide_id: string | null;
};

const PAGE_SIZE = 25;

export default function PlayerDirectoryPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [search, setSearch] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      let query = supabase
        .from("chess_players")
        .select("id,full_name,fide_id", { count: "exact" });

      if (activeSearch.trim()) {
        const term = activeSearch.trim().replace(/[,%()]/g, " ");

        query = query.or(
          `full_name.ilike.%${term}%,fide_id.ilike.%${term}%`
        );
      }

      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const { data, count, error: queryError } = await query
        .order("full_name", { ascending: true })
        .range(from, to);

      if (queryError) {
        throw queryError;
      }

      setPlayers((data || []) as Player[]);
      setTotal(count || 0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load the player directory."
      );
      setPlayers([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [activeSearch, page]);

  useEffect(() => {
    void loadPlayers();
  }, [loadPlayers]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(0);
    setActiveSearch(search.trim());
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="min-h-screen bg-[#080d18] px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/database"
          className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft size={16} />
          Back to Games Database
        </Link>

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-500/10 p-3 text-blue-400">
              <Users size={26} />
            </div>

            <div>
              <h1 className="text-2xl font-bold sm:text-3xl">
                Player Directory
              </h1>
              <p className="text-sm text-slate-400">
                Search registered chess players.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadPlayers()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        <section className="mb-6 rounded-2xl border border-white/10 bg-[#111a2b] p-5">
          <form
            onSubmit={handleSearch}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
              />

              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search player name or FIDE ID..."
                className="w-full rounded-xl border border-white/10 bg-[#080d18] py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold hover:bg-blue-500 disabled:opacity-50"
            >
              Search
            </button>
          </form>
        </section>

        <section className="mb-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/10 bg-[#111a2b] p-4">
            <p className="text-sm text-slate-400">Matching players</p>
            <p className="mt-1 text-2xl font-bold">
              {total.toLocaleString()}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#111a2b] p-4">
            <p className="text-sm text-slate-400">Current page</p>
            <p className="mt-1 text-2xl font-bold">
              {total === 0 ? 0 : page + 1} / {totalPages}
            </p>
          </div>
        </section>

        {error && (
          <div className="mb-5 flex gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            <AlertCircle size={18} className="shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111a2b]">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <h2 className="font-semibold">Chess Players</h2>
            <span className="text-xs text-slate-500">
              {PAGE_SIZE} per page
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-slate-400">
              <Loader2 size={20} className="animate-spin" />
              Loading players...
            </div>
          ) : players.length === 0 ? (
            <div className="py-16 text-center">
              <UserRound
                size={35}
                className="mx-auto mb-3 text-slate-600"
              />
              <p className="font-medium">No players found</p>
              <p className="mt-1 text-sm text-slate-500">
                Try another name or FIDE ID.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden grid-cols-[1fr_180px_100px] gap-4 border-b border-white/10 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid">
                <span>Player</span>
                <span>FIDE ID</span>
                <span>Profile</span>
              </div>

              <div className="divide-y divide-white/5">
                {players.map((player) => (
                  <div
                    key={player.id}
                    className="grid gap-3 px-5 py-4 transition hover:bg-white/[0.02] sm:grid-cols-[1fr_180px_100px] sm:items-center sm:gap-4"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-blue-400">
                        <UserRound size={19} />
                      </div>

                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {player.full_name || "Unnamed player"}
                        </p>
                        <p className="text-xs text-slate-500">
                          Chess player
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500 sm:hidden">
                        FIDE ID
                      </p>
                      <p className="font-mono text-sm text-slate-300">
                        {player.fide_id || "Not provided"}
                      </p>
                    </div>

                    <div>
                      {player.fide_id ? (
                        <a
                          href={`https://ratings.fide.com/profile/${encodeURIComponent(player.fide_id)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300"
                        >
                          FIDE Profile
                          <ExternalLink size={14} />
                        </a>
                      ) : (
                        <span className="text-sm text-slate-600">
                          Unavailable
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="flex flex-col gap-3 border-t border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Showing{" "}
              {total === 0 ? 0 : page * PAGE_SIZE + 1}–
              {Math.min((page + 1) * PAGE_SIZE, total)} of{" "}
              {total.toLocaleString()} players
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setPage((current) => Math.max(0, current - 1))
                }
                disabled={page === 0 || loading}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronLeft size={16} />
                Previous
              </button>

              <button
                type="button"
                onClick={() =>
                  setPage((current) =>
                    Math.min(totalPages - 1, current + 1)
                  )
                }
                disabled={page >= totalPages - 1 || loading}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
