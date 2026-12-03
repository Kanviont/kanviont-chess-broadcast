
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  Search,
  Database,
  RefreshCw,
  Download,
  Copy,
  ExternalLink,
  Filter,
  FileText,
  AlertCircle,
  Upload,
  Users,
} from "lucide-react";

type Round = {
  id: string;
  tournament_id: string;
  round_number: number;
  name: string | null;
};

type Game = {
  id: string;
  round_id: string;
  board_number: number;
  white_player: string | null;
  black_player: string | null;
  pgn: string | null;
  status: string | null;
  result: string | null;
  is_published: boolean;
};

type Tournament = {
  id: string;
  [key: string]: unknown;
};

function getTournamentName(tournament?: Tournament) {
  if (!tournament) return "Unknown tournament";

  for (const key of ["name", "tournament_name", "title"]) {
    const value = tournament[key];

    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }

  return "Tournament";
}

function getStatus(game: Game) {
  const status = (game.status || "").toLowerCase();

  if (
    (game.result && game.result !== "*") ||
    ["completed", "finished"].includes(status)
  ) {
    return "Completed";
  }

  if (
    ["live", "in_progress", "ongoing", "started"].includes(status)
  ) {
    return "Live";
  }

  if (status === "paused") return "Paused";

  return "Unfinished";
}

function downloadFile(
  filename: string,
  content: string,
  type: string
) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DatabasePage() {
  const [games, setGames] = useState<Game[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);

  const [search, setSearch] = useState("");
  const [tournamentFilter, setTournamentFilter] = useState("all");
  const [roundFilter, setRoundFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDatabase = useCallback(async () => {
    setRefreshing(true);
    setError("");

    try {
      const [roundResponse, gameResponse] = await Promise.all([
        supabase
          .from("broadcast_rounds")
          .select("id, tournament_id, round_number, name")
          .order("round_number", { ascending: true }),

        supabase
          .from("broadcast_games")
          .select(
            "id, round_id, board_number, white_player, black_player, pgn, status, result, is_published"
          )
          .order("board_number", { ascending: true }),
      ]);

      if (roundResponse.error) throw roundResponse.error;
      if (gameResponse.error) throw gameResponse.error;

      const loadedRounds = (roundResponse.data || []) as Round[];
      const loadedGames = (gameResponse.data || []) as Game[];

      const tournamentIds = [
        ...new Set(
          loadedRounds.map((round) => round.tournament_id)
        ),
      ];

      let loadedTournaments: Tournament[] = [];

      if (tournamentIds.length > 0) {
        const tournamentResponse = await supabase
          .from("tournaments")
          .select("*")
          .in("id", tournamentIds);

        if (tournamentResponse.error) {
          throw tournamentResponse.error;
        }

        loadedTournaments = (tournamentResponse.data ||
          []) as Tournament[];
      }

      setRounds(loadedRounds);
      setGames(loadedGames);
      setTournaments(loadedTournaments);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load the games database."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDatabase();

    const channel = supabase
      .channel("games-database-updates")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "broadcast_games",
        },
        loadDatabase
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "broadcast_rounds",
        },
        loadDatabase
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadDatabase]);

  const tournamentMap = useMemo(
    () =>
      new Map(
        tournaments.map((tournament) => [
          tournament.id,
          tournament,
        ])
      ),
    [tournaments]
  );

  const roundMap = useMemo(
    () =>
      new Map(rounds.map((round) => [round.id, round])),
    [rounds]
  );

  const filteredGames = useMemo(() => {
    const term = search.trim().toLowerCase();

    return games.filter((game) => {
      const round = roundMap.get(game.round_id);

      const tournament = round
        ? tournamentMap.get(round.tournament_id)
        : undefined;

      const tournamentName = getTournamentName(tournament);
      const roundName =
        round?.name || `Round ${round?.round_number ?? ""}`;

      const status = getStatus(game);

      const matchesSearch =
        !term ||
        (game.white_player || "").toLowerCase().includes(term) ||
        (game.black_player || "").toLowerCase().includes(term) ||
        tournamentName.toLowerCase().includes(term) ||
        roundName.toLowerCase().includes(term) ||
        (game.pgn || "").toLowerCase().includes(term) ||
        String(game.board_number).includes(term);

      const matchesTournament =
        tournamentFilter === "all" ||
        round?.tournament_id === tournamentFilter;

      const matchesRound =
        roundFilter === "all" ||
        game.round_id === roundFilter;

      const matchesStatus =
        statusFilter === "all" ||
        status.toLowerCase() === statusFilter;

      return (
        matchesSearch &&
        matchesTournament &&
        matchesRound &&
        matchesStatus
      );
    });
  }, [
    games,
    roundMap,
    tournamentMap,
    search,
    tournamentFilter,
    roundFilter,
    statusFilter,
  ]);

  const availableRounds = useMemo(() => {
    if (tournamentFilter === "all") return rounds;

    return rounds.filter(
      (round) => round.tournament_id === tournamentFilter
    );
  }, [rounds, tournamentFilter]);

  const completedCount = games.filter(
    (game) => getStatus(game) === "Completed"
  ).length;

  const liveCount = games.filter(
    (game) => getStatus(game) === "Live"
  ).length;

  const exportGame = (game: Game) => {
    if (!game.pgn?.trim()) {
      setNotice("This game does not have PGN notation yet.");
      return;
    }

    downloadFile(
      `kanviont-game-board-${game.board_number}.pgn`,
      game.pgn,
      "application/x-chess-pgn"
    );

    setNotice("PGN downloaded.");
  };

  const exportAll = () => {
    const available = filteredGames.filter(
      (game) => game.pgn?.trim()
    );

    if (available.length === 0) {
      setNotice("There are no PGN games in the current results.");
      return;
    }

    const combined = available
      .map((game) => game.pgn?.trim())
      .filter(Boolean)
      .join("\n\n");

    downloadFile(
      "kanviont-games-database.pgn",
      combined,
      "application/x-chess-pgn"
    );

    setNotice(`${available.length} games exported.`);
  };

  const copyPGN = async (game: Game) => {
    if (!game.pgn?.trim()) {
      setNotice("This game has no PGN notation.");
      return;
    }

    try {
      await navigator.clipboard.writeText(game.pgn);
      setNotice("PGN copied to clipboard.");
    } catch {
      setNotice("Could not access the clipboard.");
    }
  };

  const resetFilters = () => {
    setSearch("");
    setTournamentFilter("all");
    setRoundFilter("all");
    setStatusFilter("all");
  };

  return (
    <main className="min-h-screen bg-[#080d18] px-4 py-8 text-white md:px-8">
      <div className="mx-auto max-w-7xl space-y-8">

        <header className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div>
            <div className="mb-3 flex items-center gap-2 text-sm text-blue-400">
              <Database size={17} />
              KANVIONT CHESS
            </div>

            <h1 className="text-3xl font-bold md:text-4xl">
              Games Database
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Search, explore, import and export recorded chess games.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
  href="/database/players"
  className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-3 text-sm hover:bg-slate-800"
>
  <Users size={16} />
  Player Directory
</Link>
            <Link
              href="/database/import"
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-3 text-sm hover:bg-slate-800"
            >
              <Upload size={16} />
              Import PGN
            </Link>

            <button
              onClick={loadDatabase}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-3 text-sm hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              onClick={exportAll}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold hover:bg-blue-500"
            >
              <Download size={16} />
              Export PGNs
            </button>
          </div>
        </header>

        {notice && (
          <div className="flex items-center justify-between rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-200">
            <span>{notice}</span>
            <button onClick={() => setNotice("")}>
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">
                Database loading failed
              </p>
              <p className="mt-1">{error}</p>
              <button
                onClick={loadDatabase}
                className="mt-3 underline"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Total games" value={games.length} />
          <StatCard
            label="Completed games"
            value={completedCount}
          />
          <StatCard label="Live games" value={liveCount} />
        </section>

        <section className="space-y-4 rounded-xl border border-slate-800 bg-[#101827] p-4 md:p-6">
          <div className="flex items-center gap-2">
            <Filter size={18} className="text-blue-400" />
            <h2 className="font-semibold">Search and filters</h2>
          </div>

          <div className="relative">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
            />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search players, tournaments, rounds, board numbers or PGN..."
              className="w-full rounded-lg border border-slate-700 bg-[#080d18] py-3 pl-11 pr-4 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <select
              value={tournamentFilter}
              onChange={(event) => {
                setTournamentFilter(event.target.value);
                setRoundFilter("all");
              }}
              className="rounded-lg border border-slate-700 bg-[#080d18] p-3 text-sm"
            >
              <option value="all">All tournaments</option>

              {tournaments.map((tournament) => (
                <option
                  key={tournament.id}
                  value={tournament.id}
                >
                  {getTournamentName(tournament)}
                </option>
              ))}
            </select>

            <select
              value={roundFilter}
              onChange={(event) =>
                setRoundFilter(event.target.value)
              }
              className="rounded-lg border border-slate-700 bg-[#080d18] p-3 text-sm"
            >
              <option value="all">All rounds</option>

              {availableRounds.map((round) => (
                <option key={round.id} value={round.id}>
                  {round.name || `Round ${round.round_number}`}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              className="rounded-lg border border-slate-700 bg-[#080d18] p-3 text-sm"
            >
              <option value="all">All statuses</option>
              <option value="live">Live</option>
              <option value="completed">Completed</option>
              <option value="unfinished">Unfinished</option>
              <option value="paused">Paused</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
            <span>
              Showing {filteredGames.length} of {games.length} games
            </span>

            <button
              onClick={resetFilters}
              className="text-blue-400 hover:text-blue-300"
            >
              Clear filters
            </button>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#101827]">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <h2 className="font-semibold">Recorded games</h2>

            <span className="text-xs text-slate-500">
              Live database records
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-3 py-20 text-slate-400">
              <RefreshCw size={18} className="animate-spin" />
              Loading games...
            </div>
          ) : filteredGames.length === 0 ? (
            <div className="px-5 py-20 text-center">
              <Database
                size={35}
                className="mx-auto mb-4 text-slate-600"
              />

              <h3 className="font-semibold">No games found</h3>

              <p className="mt-2 text-sm text-slate-400">
                Try changing your search or filters. Games will appear
                here when they are recorded in the broadcast database.
              </p>

              <Link
                href="/database/import"
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm hover:bg-blue-500"
              >
                <Upload size={16} />
                Import games
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {filteredGames.map((game) => {
                const round = roundMap.get(game.round_id);

                const tournament = round
                  ? tournamentMap.get(round.tournament_id)
                  : undefined;

                const status = getStatus(game);
                const hasPGN = Boolean(game.pgn?.trim());

                return (
                  <article
                    key={game.id}
                    className="flex flex-col gap-4 px-5 py-5 transition hover:bg-white/[0.02] lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded bg-slate-800 px-2 py-1 text-slate-300">
                          Board {game.board_number}
                        </span>

                        <span className="text-slate-400">
                          {getTournamentName(tournament)}
                        </span>

                        <span className="text-slate-600">/</span>

                        <span className="text-slate-400">
                          {round?.name ||
                            `Round ${round?.round_number ?? "?"}`}
                        </span>

                        <span
                          className={`rounded px-2 py-1 ${
                            status === "Live"
                              ? "bg-green-500/10 text-green-400"
                              : status === "Completed"
                                ? "bg-blue-500/10 text-blue-400"
                                : "bg-slate-700 text-slate-300"
                          }`}
                        >
                          {status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-base font-semibold">
                        <span>
                          {game.white_player || "White player"}
                        </span>

                        <span className="rounded bg-slate-800 px-3 py-1 text-sm text-blue-300">
                          {game.result || "*"}
                        </span>

                        <span>
                          {game.black_player || "Black player"}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                        <FileText size={14} />

                        {hasPGN
                          ? "PGN available"
                          : "No PGN recorded"}

                        <span>·</span>

                        {game.is_published
                          ? "Published"
                          : "Not published"}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/broadcast/game/${game.id}`}
                        className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
                      >
                        <ExternalLink size={15} />
                        View game
                      </Link>

                      <button
                        onClick={() => copyPGN(game)}
                        disabled={!hasPGN}
                        className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Copy size={15} />
                        Copy PGN
                      </button>

                      <button
                        onClick={() => exportGame(game)}
                        disabled={!hasPGN}
                        className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Download size={15} />
                        PGN
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>Kanviont Chess Games Database</span>

          <Link
            href="/broadcast"
            className="text-blue-400 hover:text-blue-300"
          >
            Open live broadcasts
          </Link>
        </footer>
      </div>
    </main>
  );
}

function StatCard({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#101827] p-5">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-3xl font-bold">{value}</p>
    </div>
  );
}
