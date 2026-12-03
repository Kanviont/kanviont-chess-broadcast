"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import LiveBroadcastBoard from "@/components/LiveBroadcastBoard";
import {
  Copy,
  ExternalLink,
  Check,
  RefreshCw,
  Radio,
  Trophy,
  Search,
  ChevronDown,
  ChevronRight,
  CalendarDays,
  LayoutGrid,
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

function tournamentName(tournament: Tournament | undefined) {
  if (!tournament) return "Tournament";

  const possibleNames = [
    tournament.name,
    tournament.tournament_name,
    tournament.title,
  ];

  const name = possibleNames.find(
    (value) => typeof value === "string" && value.trim()
  );

  return typeof name === "string" ? name : "Tournament";
}

function isLive(game: Game) {
  return ["live", "in_progress", "ongoing", "started"].includes(
    (game.status || "").toLowerCase()
  );
}

function isCompleted(game: Game) {
  return (
    Boolean(game.result && game.result !== "*") ||
    ["completed", "finished"].includes(
      (game.status || "").toLowerCase()
    )
  );
}

export default function BroadcastPage() {
  const [games, setGames] = useState<Game[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);

  const [selectedTournament, setSelectedTournament] = useState("");
  const [selectedRound, setSelectedRound] = useState("");
  const [selectedGame, setSelectedGame] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [copiedGame, setCopiedGame] = useState("");

  const loadingRef = useRef(false);

  const loadGames = useCallback(async () => {
    if (loadingRef.current) return;

    loadingRef.current = true;
    setRefreshing(true);

    try {
      const [roundResult, gameResult] = await Promise.all([
        supabase
          .from("broadcast_rounds")
          .select("id, tournament_id, round_number, name")
          .order("round_number", { ascending: true }),

        supabase
          .from("broadcast_games")
          .select(
            "id, round_id, board_number, white_player, black_player, pgn, status, result, is_published"
          )
          .eq("is_published", true)
          .order("board_number", { ascending: true }),
      ]);

      if (roundResult.error) throw roundResult.error;
      if (gameResult.error) throw gameResult.error;

      const loadedRounds = (roundResult.data || []) as Round[];
      const loadedGames = (gameResult.data || []) as Game[];

      const tournamentIds = [
        ...new Set(loadedRounds.map((round) => round.tournament_id)),
      ];

      let loadedTournaments: Tournament[] = [];

      if (tournamentIds.length > 0) {
        const tournamentResult = await supabase
          .from("tournaments")
          .select("*")
          .in("id", tournamentIds);

        if (tournamentResult.error) {
          throw new Error(
            "Could not load tournament details: " +
              tournamentResult.error.message
          );
        }

        loadedTournaments = (tournamentResult.data || []) as Tournament[];
      }

      setRounds(loadedRounds);
      setGames(loadedGames);
      setTournaments(loadedTournaments);

      const validTournamentIds = new Set(
        loadedRounds
          .filter((round) =>
            loadedGames.some((game) => game.round_id === round.id)
          )
          .map((round) => round.tournament_id)
      );

      const availableTournaments = loadedTournaments.filter((tournament) =>
        validTournamentIds.has(tournament.id)
      );

      setSelectedTournament((current) =>
        availableTournaments.some((item) => item.id === current)
          ? current
          : availableTournaments[0]?.id || ""
      );

      setLastUpdated(new Date());
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load tournament broadcasts."
      );
    } finally {
      loadingRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadGames();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadGames();
      }
    }, 15000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadGames();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    const channel = supabase
      .channel("public-tournament-broadcasts")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "broadcast_games" },
        loadGames
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "broadcast_moves" },
        loadGames
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "broadcast_rounds" },
        loadGames
      )
      .subscribe();

    return () => {
      window.clearInterval(interval);
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
      supabase.removeChannel(channel);
    };
  }, [loadGames]);

  const availableTournaments = useMemo(() => {
    const ids = new Set(
      rounds
        .filter((round) =>
          games.some((game) => game.round_id === round.id)
        )
        .map((round) => round.tournament_id)
    );

    return tournaments
      .filter((tournament) => ids.has(tournament.id))
      .sort((a, b) =>
        tournamentName(a).localeCompare(tournamentName(b))
      );
  }, [rounds, games, tournaments]);

  const tournamentRounds = useMemo(() => {
    return rounds
      .filter((round) => round.tournament_id === selectedTournament)
      .filter((round) =>
        games.some((game) => game.round_id === round.id)
      )
      .sort((a, b) => a.round_number - b.round_number);
  }, [rounds, games, selectedTournament]);

  useEffect(() => {
    if (!tournamentRounds.length) {
      setSelectedRound("");
      return;
    }

    setSelectedRound((current) =>
      tournamentRounds.some((round) => round.id === current)
        ? current
        : tournamentRounds[tournamentRounds.length - 1].id
    );
  }, [tournamentRounds]);

  const roundGames = useMemo(() => {
    return games
      .filter((game) => game.round_id === selectedRound)
      .sort((a, b) => a.board_number - b.board_number);
  }, [games, selectedRound]);

  const filteredGames = useMemo(() => {
    const query = search.trim().toLowerCase();

    return roundGames.filter((game) => {
      const matchesSearch =
        !query ||
        String(game.board_number).includes(query) ||
        (game.white_player || "").toLowerCase().includes(query) ||
        (game.black_player || "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "live" && isLive(game)) ||
        (statusFilter === "completed" && isCompleted(game)) ||
        (statusFilter === "pending" &&
          !isLive(game) &&
          !isCompleted(game));

      return matchesSearch && matchesStatus;
    });
  }, [roundGames, search, statusFilter]);

  const activeGame = roundGames.find(
    (game) => game.id === selectedGame
  );

  const activeRound = tournamentRounds.find(
    (round) => round.id === selectedRound
  );

  const activeTournament = tournaments.find(
    (tournament) => tournament.id === selectedTournament
  );

  const liveCount = roundGames.filter(isLive).length;
  const completedCount = roundGames.filter(isCompleted).length;

  function changeTournament(tournamentId: string) {
    setSelectedTournament(tournamentId);
    setSelectedGame("");
    setSearch("");
    setStatusFilter("all");
  }

  function changeRound(roundId: string) {
    setSelectedRound(roundId);
    setSelectedGame("");
    setSearch("");
    setStatusFilter("all");
  }

  async function shareGame(gameId: string) {
    const url = `${window.location.origin}/broadcast/game/${gameId}`;

    try {
      await navigator.clipboard.writeText(url);
      setCopiedGame(gameId);

      window.setTimeout(() => {
        setCopiedGame((current) =>
          current === gameId ? "" : current
        );
      }, 2500);
    } catch {
      window.prompt("Copy this game link:", url);
    }
  }

  function selectGame(gameId: string) {
    setSelectedGame(gameId);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  return (
    <main className="min-h-screen bg-[#080f1c] px-4 py-10 text-white">
      <div className="mx-auto max-w-7xl space-y-8">
        <header>
          <p className="text-sm font-bold tracking-[0.25em] text-amber-400">
            KANVIONT CHESS
          </p>

          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
            Tournament Broadcasts
          </h1>

          <p className="mt-2 max-w-2xl text-gray-400">
            Choose a tournament, select a round and follow every
            published game across the boards.
          </p>

          {/* NEW: TOURNAMENT ARCHIVE */}
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/broadcast/archive"
              className="inline-flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-300 transition hover:border-amber-400 hover:bg-amber-500/20"
            >
              <Trophy size={17} />
              Tournament Archive
              <ExternalLink size={14} />
            </Link>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-500">
            <span className="flex items-center gap-2 text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Automatic updates enabled
            </span>

            <span>
              {lastUpdated
                ? `Updated ${lastUpdated.toLocaleTimeString()}`
                : "Waiting for updates"}
            </span>
          </div>
        </header>

        {loading && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center text-gray-400">
            <RefreshCw className="mx-auto mb-3 animate-spin" size={24} />
            Loading tournament broadcasts...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-5 text-red-300">
            <p className="font-semibold">Broadcast loading error</p>
            <p className="mt-1 text-sm">{error}</p>
            <button
              onClick={loadGames}
              className="mt-3 text-sm font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && availableTournaments.length === 0 && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-10 text-center">
            <Trophy className="mx-auto mb-4 text-amber-400" size={36} />
            <h2 className="text-xl font-bold">
              No published tournament games yet
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-gray-400">
              When organisers publish games in a tournament round,
              the tournament and its boards will appear here.
            </p>
            <button
              onClick={loadGames}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 font-semibold text-black hover:bg-amber-400"
            >
              <RefreshCw size={15} />
              Refresh broadcasts
            </button>
          </div>
        )}

        {!loading && !error && availableTournaments.length > 0 && (
          <>
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold tracking-widest text-amber-400">
                    STEP 1
                  </p>
                  <h2 className="text-xl font-bold">
                    Select a tournament
                  </h2>
                </div>

                <button
                  onClick={loadGames}
                  disabled={refreshing}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50"
                >
                  <RefreshCw
                    size={15}
                    className={refreshing ? "animate-spin" : ""}
                  />
                  Refresh
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {availableTournaments.map((tournament) => {
                  const selected =
                    selectedTournament === tournament.id;

                  const tournamentRoundCount = rounds.filter(
                    (round) =>
                      round.tournament_id === tournament.id &&
                      games.some((game) => game.round_id === round.id)
                  ).length;

                  const tournamentGameCount = rounds
                    .filter(
                      (round) => round.tournament_id === tournament.id
                    )
                    .reduce(
                      (total, round) =>
                        total +
                        games.filter(
                          (game) => game.round_id === round.id
                        ).length,
                      0
                    );

                  return (
                    <button
                      key={tournament.id}
                      onClick={() => changeTournament(tournament.id)}
                      className={`rounded-xl border p-5 text-left transition ${
                        selected
                          ? "border-amber-400 bg-amber-500/10"
                          : "border-white/10 bg-white/5 hover:border-white/30 hover:bg-white/[0.08]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <Trophy
                          size={23}
                          className={
                            selected ? "text-amber-400" : "text-gray-500"
                          }
                        />
                        {selected && (
                          <Check size={18} className="text-amber-400" />
                        )}
                      </div>

                      <h3 className="mt-4 font-bold">
                        {tournamentName(tournament)}
                      </h3>

                      <p className="mt-2 text-xs text-gray-400">
                        {tournamentRoundCount} rounds ·{" "}
                        {tournamentGameCount} published games
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-white/10 bg-white/5 p-5">
              <div>
                <p className="text-xs font-bold tracking-widest text-amber-400">
                  STEP 2
                </p>
                <h2 className="mt-1 text-xl font-bold">
                  {tournamentName(activeTournament)}
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                  Select a round to see all its published games.
                </p>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {tournamentRounds.map((round) => {
                  const selected = selectedRound === round.id;
                  const count = games.filter(
                    (game) => game.round_id === round.id
                  ).length;

                  return (
                    <button
                      key={round.id}
                      onClick={() => changeRound(round.id)}
                      className={`rounded-lg border px-4 py-3 text-left transition ${
                        selected
                          ? "border-amber-400 bg-amber-500 text-black"
                          : "border-white/10 bg-[#101c2e] text-white hover:bg-white/10"
                      }`}
                    >
                      <span className="block text-sm font-bold">
                        {round.name || `Round ${round.round_number}`}
                      </span>
                      <span
                        className={`mt-1 block text-xs ${
                          selected ? "text-black/70" : "text-gray-400"
                        }`}
                      >
                        {count} games
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {activeRound && (
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <LayoutGrid className="mb-2 text-amber-400" size={20} />
                  <p className="text-2xl font-bold">{roundGames.length}</p>
                  <p className="text-xs text-gray-400">
                    Published games
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <Radio className="mb-2 text-emerald-400" size={20} />
                  <p className="text-2xl font-bold">{liveCount}</p>
                  <p className="text-xs text-gray-400">Live games</p>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <Trophy className="mb-2 text-blue-400" size={20} />
                  <p className="text-2xl font-bold">{completedCount}</p>
                  <p className="text-xs text-gray-400">
                    Completed games
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <CalendarDays className="mb-2 text-purple-400" size={20} />
                  <p className="text-lg font-bold">
                    Round {activeRound.round_number}
                  </p>
                  <p className="text-xs text-gray-400">
                    Selected round
                  </p>
                </div>
              </section>
            )}

            {activeGame && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold tracking-widest text-amber-400">
                      NOW WATCHING
                    </p>
                    <h2 className="mt-1 text-xl font-bold">
                      Board {activeGame.board_number}
                    </h2>
                    <p className="text-sm text-gray-400">
                      {activeGame.white_player || "White"} vs{" "}
                      {activeGame.black_player || "Black"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => shareGame(activeGame.id)}
                      className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-black hover:bg-amber-400"
                    >
                      {copiedGame === activeGame.id ? (
                        <Check size={16} />
                      ) : (
                        <Copy size={16} />
                      )}
                      {copiedGame === activeGame.id
                        ? "Link copied"
                        : "Share game"}
                    </button>

                    <Link
                      href={`/broadcast/game/${activeGame.id}`}
                      target="_blank"
                      className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/10 px-4 py-2 text-sm hover:bg-white/20"
                    >
                      <ExternalLink size={16} />
                      Open game
                    </Link>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-3 sm:p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-gray-400">
                      {tournamentName(activeTournament)} · Round{" "}
                      {activeRound?.round_number}
                    </span>

                    <span
                      className={`font-semibold ${
                        isLive(activeGame)
                          ? "text-emerald-400"
                          : isCompleted(activeGame)
                            ? "text-blue-400"
                            : "text-gray-400"
                      }`}
                    >
                      {isLive(activeGame)
                        ? "LIVE"
                        : isCompleted(activeGame)
                          ? "COMPLETED"
                          : (activeGame.status || "SCHEDULED")
                              .replaceAll("_", " ")
                              .toUpperCase()}
                    </span>
                  </div>

                  <LiveBroadcastBoard
                    key={activeGame.id}
                    gameId={activeGame.id}
                    boardNumber={activeGame.board_number}
                    round={activeRound?.round_number ?? 1}
                    whiteName={activeGame.white_player || "White"}
                    blackName={activeGame.black_player || "Black"}
                    fallbackPgn={activeGame.pgn || ""}
                  />
                </div>
              </section>
            )}

            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold tracking-widest text-amber-400">
                    STEP 3
                  </p>
                  <h2 className="mt-1 text-2xl font-bold">
                    {activeRound?.name ||
                      `Round ${activeRound?.round_number ?? ""}`}{" "}
                    — All Games
                  </h2>
                  <p className="mt-1 text-sm text-gray-400">
                    Browse every published board in this round.
                  </p>
                </div>

                <span className="text-sm text-gray-400">
                  {filteredGames.length} of {roundGames.length} games
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
                <div className="relative">
                  <Search
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                  />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search player or board number..."
                    className="w-full rounded-lg border border-white/10 bg-[#101c2e] py-3 pl-10 pr-4 text-sm text-white outline-none focus:border-amber-400"
                  />
                </div>

                <div className="relative">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full appearance-none rounded-lg border border-white/10 bg-[#101c2e] px-4 py-3 pr-10 text-sm text-white outline-none focus:border-amber-400"
                  >
                    <option value="all">All games</option>
                    <option value="live">Live games</option>
                    <option value="completed">Completed</option>
                    <option value="pending">Not started</option>
                  </select>
                  <ChevronDown
                    size={16}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                  />
                </div>
              </div>

              {filteredGames.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center">
                  <p className="font-semibold">No games match your search</p>
                  <p className="mt-2 text-sm text-gray-400">
                    Try another player name, board number or status.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredGames.map((game) => {
                    const live = isLive(game);
                    const complete = isCompleted(game);
                    const selected = selectedGame === game.id;

                    return (
                      <div
                        key={game.id}
                        className={`rounded-xl border p-4 transition ${
                          selected
                            ? "border-amber-400 bg-amber-500/10"
                            : "border-white/10 bg-white/5 hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                            Board {game.board_number}
                          </span>

                          <span
                            className={`flex items-center gap-2 text-xs font-bold ${
                              live
                                ? "text-emerald-400"
                                : complete
                                  ? "text-blue-400"
                                  : "text-gray-400"
                            }`}
                          >
                            {live && (
                              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                            )}
                            {live
                              ? "LIVE"
                              : complete
                                ? "COMPLETED"
                                : (game.status || "SCHEDULED")
                                    .replaceAll("_", " ")
                                    .toUpperCase()}
                          </span>
                        </div>

                        <div className="my-4 space-y-2">
                          <p className="truncate font-semibold">
                            <span className="mr-2 text-xs text-gray-500">
                              W
                            </span>
                            {game.white_player || "White"}
                          </p>
                          <p className="truncate font-semibold">
                            <span className="mr-2 text-xs text-gray-500">
                              B
                            </span>
                            {game.black_player || "Black"}
                          </p>
                        </div>

                        <div className="flex items-center justify-between border-t border-white/10 pt-3">
                          <span className="text-sm font-bold text-amber-400">
                            {game.result || "—"}
                          </span>

                          <button
                            onClick={() => selectGame(game.id)}
                            className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold ${
                              selected
                                ? "bg-amber-500 text-black"
                                : "bg-white/10 text-white hover:bg-white/20"
                            }`}
                          >
                            {selected ? "Selected" : "Watch game"}
                            <ChevronRight size={14} />
                          </button>
                        </div>

                        <div className="mt-3 flex justify-between border-t border-white/5 pt-3">
                          <button
                            onClick={() => shareGame(game.id)}
                            className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-amber-400"
                          >
                            {copiedGame === game.id ? (
                              <Check size={13} />
                            ) : (
                              <Copy size={13} />
                            )}
                            {copiedGame === game.id ? "Copied" : "Share"}
                          </button>

                          <Link
                            href={`/broadcast/game/${game.id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-amber-400"
                          >
                            Open page
                            <ExternalLink size={13} />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}