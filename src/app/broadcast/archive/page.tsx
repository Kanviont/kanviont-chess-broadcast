
"use client";

import ArchivePlayerHistory from "@/components/ArchivePlayerHistory";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import LiveBroadcastBoard from "@/components/LiveBroadcastBoard";
import {
  Trophy,
  Search,
  RefreshCw,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  Archive,
  History,
  Download,
  Users,
  FileText,
  X,
  BarChart3,
} from "lucide-react";

type Tournament = {
  id: string;
  name: string;
  tournament_year: number | null;
  start_date: string | null;
  end_date: string | null;
  status: string | null;
};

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

function isCompleted(game: Game) {
  return (
    Boolean(game.result && game.result !== "*") ||
    ["completed", "finished"].includes(
      (game.status || "").toLowerCase()
    )
  );
}

function formatDate(date: string | null) {
  if (!date) return "Date not recorded";

  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return "Date not recorded";

  return parsed.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function safeFilename(value: string) {
  return value
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

function downloadTextFile(
  content: string,
  filename: string,
  mimeType = "application/x-chess-pgn"
) {
  if (!content.trim()) {
    window.alert("There is no PGN data available to download.");
    return;
  }

  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function getResultLabel(result: string | null) {
  if (result === "1-0") return "White won";
  if (result === "0-1") return "Black won";
  if (result === "1/2-1/2") return "Draw";
  return result || "Result unavailable";
}

export default function TournamentArchivePage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [games, setGames] = useState<Game[]>([]);

  const [selectedTournament, setSelectedTournament] = useState("");
  const [selectedRound, setSelectedRound] = useState("");
  const [selectedGame, setSelectedGame] = useState("");

  const [search, setSearch] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadArchive = useCallback(async () => {
    setRefreshing(true);

    try {
      const [tournamentResult, roundResult, gameResult] =
        await Promise.all([
          supabase
            .from("tournaments")
            .select(
              "id, name, tournament_year, start_date, end_date, status"
            )
            .order("tournament_year", { ascending: false }),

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

      if (tournamentResult.error) throw tournamentResult.error;
      if (roundResult.error) throw roundResult.error;
      if (gameResult.error) throw gameResult.error;

      const loadedTournaments =
        (tournamentResult.data || []) as Tournament[];
      const loadedRounds = (roundResult.data || []) as Round[];
      const loadedGames = (gameResult.data || []) as Game[];

      setTournaments(loadedTournaments);
      setRounds(loadedRounds);
      setGames(loadedGames);

      const completedIds = new Set(
        loadedRounds
          .filter((round) =>
            loadedGames.some(
              (game) =>
                game.round_id === round.id && isCompleted(game)
            )
          )
          .map((round) => round.tournament_id)
      );

      setSelectedTournament((current) =>
        completedIds.has(current)
          ? current
          : loadedTournaments.find((item) =>
              completedIds.has(item.id)
            )?.id || ""
      );

      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load tournament archive."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadArchive();
  }, [loadArchive]);

  const archivedTournaments = useMemo(() => {
    const completedIds = new Set(
      rounds
        .filter((round) =>
          games.some(
            (game) =>
              game.round_id === round.id && isCompleted(game)
          )
        )
        .map((round) => round.tournament_id)
    );

    return tournaments
      .filter((tournament) => completedIds.has(tournament.id))
      .sort((a, b) => {
        const yearDifference =
          (b.tournament_year || 0) - (a.tournament_year || 0);

        if (yearDifference !== 0) return yearDifference;

        return (b.start_date || "").localeCompare(a.start_date || "");
      });
  }, [tournaments, rounds, games]);

  const archivedGames = useMemo(() => {
    const completedRoundIds = new Set(
      rounds
        .filter((round) =>
          archivedTournaments.some(
            (tournament) => tournament.id === round.tournament_id
          )
        )
        .map((round) => round.id)
    );

    return games.filter(
      (game) =>
        completedRoundIds.has(game.round_id) && isCompleted(game)
    );
  }, [games, rounds, archivedTournaments]);

  const tournamentRounds = useMemo(
    () =>
      rounds
        .filter(
          (round) => round.tournament_id === selectedTournament
        )
        .filter((round) =>
          games.some(
            (game) =>
              game.round_id === round.id && isCompleted(game)
          )
        )
        .sort((a, b) => a.round_number - b.round_number),
    [rounds, games, selectedTournament]
  );

  useEffect(() => {
    if (!tournamentRounds.length) {
      setSelectedRound("");
      setSelectedGame("");
      return;
    }

    setSelectedRound((current) =>
      tournamentRounds.some((round) => round.id === current)
        ? current
        : tournamentRounds[tournamentRounds.length - 1].id
    );
  }, [tournamentRounds]);

  const roundGames = useMemo(
    () =>
      games
        .filter(
          (game) =>
            game.round_id === selectedRound && isCompleted(game)
        )
        .sort((a, b) => a.board_number - b.board_number),
    [games, selectedRound]
  );

  const filteredGames = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return roundGames;

    return roundGames.filter(
      (game) =>
        String(game.board_number).includes(query) ||
        (game.white_player || "").toLowerCase().includes(query) ||
        (game.black_player || "").toLowerCase().includes(query) ||
        (game.result || "").toLowerCase().includes(query)
    );
  }, [roundGames, search]);

  const globalSearchResults = useMemo(() => {
    const query = globalSearch.trim().toLowerCase();

    if (!query) return [];

    return archivedGames
      .filter((game) => {
        const round = rounds.find((item) => item.id === game.round_id);
        const tournament = tournaments.find(
          (item) => item.id === round?.tournament_id
        );

        return (
          (game.white_player || "").toLowerCase().includes(query) ||
          (game.black_player || "").toLowerCase().includes(query) ||
          String(game.board_number).includes(query) ||
          (game.result || "").toLowerCase().includes(query) ||
          (tournament?.name || "").toLowerCase().includes(query) ||
          String(tournament?.tournament_year || "").includes(query) ||
          String(round?.round_number || "").includes(query)
        );
      })
      .slice(0, 100);
  }, [globalSearch, archivedGames, rounds, tournaments]);

  const activeTournament = archivedTournaments.find(
    (tournament) => tournament.id === selectedTournament
  );

  const activeRound = tournamentRounds.find(
    (round) => round.id === selectedRound
  );

  const activeGame = roundGames.find(
    (game) => game.id === selectedGame
  );

  const totalArchivedGames = archivedGames.length;

  const uniquePlayers = useMemo(() => {
    const players = new Set<string>();

    archivedGames.forEach((game) => {
      if (game.white_player?.trim()) {
        players.add(game.white_player.trim().toLowerCase());
      }

      if (game.black_player?.trim()) {
        players.add(game.black_player.trim().toLowerCase());
      }
    });

    return players.size;
  }, [archivedGames]);

  const resultStatistics = useMemo(() => {
    return {
      whiteWins: archivedGames.filter((game) => game.result === "1-0").length,
      blackWins: archivedGames.filter((game) => game.result === "0-1").length,
      draws: archivedGames.filter(
        (game) => game.result === "1/2-1/2"
      ).length,
    };
  }, [archivedGames]);

  const tournamentGames = useMemo(() => {
    if (!selectedTournament) return [];

    const tournamentRoundIds = new Set(
      rounds
        .filter((round) => round.tournament_id === selectedTournament)
        .map((round) => round.id)
    );

    return games
      .filter(
        (game) =>
          tournamentRoundIds.has(game.round_id) && isCompleted(game)
      )
      .sort((a, b) => {
        const roundA = rounds.find((round) => round.id === a.round_id);
        const roundB = rounds.find((round) => round.id === b.round_id);

        if ((roundA?.round_number || 0) !== (roundB?.round_number || 0)) {
          return (roundA?.round_number || 0) - (roundB?.round_number || 0);
        }

        return a.board_number - b.board_number;
      });
  }, [games, rounds, selectedTournament]);

  const gamesWithPgn = useMemo(
    () => tournamentGames.filter((game) => game.pgn?.trim()),
    [tournamentGames]
  );

  function chooseTournament(id: string) {
    setSelectedTournament(id);
    setSelectedRound("");
    setSelectedGame("");
    setSearch("");
    setGlobalSearch("");
  }

  function chooseRound(id: string) {
    setSelectedRound(id);
    setSelectedGame("");
    setSearch("");
  }

  function downloadGamePgn(game: Game) {
    if (!game.pgn?.trim()) {
      window.alert(
        "This game does not have recorded PGN moves available."
      );
      return;
    }

    const filename = safeFilename(
      `${game.white_player || "White"}-vs-${game.black_player || "Black"}-board-${game.board_number}`
    );

    downloadTextFile(
      game.pgn.trim() + "\n",
      `${filename || "chess-game"}.pgn`
    );
  }

  function downloadTournamentPgn() {
    if (!activeTournament) return;

    if (!gamesWithPgn.length) {
      window.alert(
        "This tournament has no recorded PGN games available to download."
      );
      return;
    }

    const combinedPgn = gamesWithPgn
      .map((game) => game.pgn?.trim())
      .filter(Boolean)
      .join("\n\n");

    const filename = safeFilename(
      `${activeTournament.name}-${activeTournament.tournament_year || "archive"}`
    );

    downloadTextFile(
      combinedPgn + "\n",
      `${filename || "tournament-archive"}.pgn`
    );

    if (gamesWithPgn.length < tournamentGames.length) {
      window.alert(
        `Downloaded ${gamesWithPgn.length} games. ${tournamentGames.length - gamesWithPgn.length} completed games do not currently have PGN data.`
      );
    }
  }

  function openGlobalSearchGame(game: Game) {
    const round = rounds.find((item) => item.id === game.round_id);

    if (!round) return;

    setSelectedTournament(round.tournament_id);
    setSelectedRound(round.id);
    setSelectedGame(game.id);
    setSearch("");
    setGlobalSearch("");
  }

  return (
    <main className="min-h-screen bg-[#080f1c] px-4 py-10 text-white">
      <div className="mx-auto max-w-7xl space-y-8">
        <header>
          <p className="text-sm font-bold tracking-[0.25em] text-amber-400">
            KANVIONT CHESS
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Archive className="text-amber-400" size={30} />
            <h1 className="text-3xl font-bold sm:text-4xl">
              Tournament Archive
            </h1>
          </div>

          <p className="mt-2 max-w-2xl text-gray-400">
            Explore completed tournament games, search historical
            matches, download PGN files and replay recorded games.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/broadcast"
              className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
            >
              Live broadcasts
            </Link>

            <button
              onClick={loadArchive}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-black hover:bg-amber-400 disabled:opacity-50"
            >
              <RefreshCw
                size={15}
                className={refreshing ? "animate-spin" : ""}
              />
              Refresh archive
            </button>
          </div>
        </header>

        {error && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-5 text-red-300">
            <p className="font-semibold">Archive loading error</p>
            <p className="mt-1 text-sm">{error}</p>
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-10 text-center text-gray-400">
            <RefreshCw
              className="mx-auto mb-3 animate-spin"
              size={25}
            />
            Loading tournament history...
          </div>
        ) : !error && archivedTournaments.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-10 text-center">
            <Trophy
              className="mx-auto mb-4 text-amber-400"
              size={38}
            />
            <h2 className="text-xl font-bold">
              No completed tournaments in the archive yet
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-gray-400">
              Completed published games will automatically make
              their tournaments available here.
            </p>
          </div>
        ) : (
          <>
            {/* ARCHIVE STATISTICS */}
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-white/5 p-5">
                <Trophy className="mb-3 text-amber-400" size={22} />
                <p className="text-2xl font-bold">
                  {archivedTournaments.length}
                </p>
                <p className="text-sm text-gray-400">
                  Archived tournaments
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-5">
                <History className="mb-3 text-blue-400" size={22} />
                <p className="text-2xl font-bold">
                  {totalArchivedGames}
                </p>
                <p className="text-sm text-gray-400">
                  Completed recorded games
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-5">
                <Users className="mb-3 text-purple-400" size={22} />
                <p className="text-2xl font-bold">{uniquePlayers}</p>
                <p className="text-sm text-gray-400">
                  Unique recorded players
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-5">
                <CalendarDays
                  className="mb-3 text-green-400"
                  size={22}
                />
                <p className="text-2xl font-bold">
                  {
                    new Set(
                      archivedTournaments
                        .map((item) => item.tournament_year)
                        .filter(Boolean)
                    ).size
                  }
                </p>
                <p className="text-sm text-gray-400">
                  Tournament years
                </p>
              </div>
            </section>

            {/* RESULT STATISTICS */}
            <section className="rounded-xl border border-white/10 bg-white/5 p-5">
              <div className="mb-4 flex items-center gap-2">
                <BarChart3 className="text-amber-400" size={20} />
                <h2 className="font-bold">Recorded game results</h2>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-[#101c2e] p-3">
                  <p className="text-xl font-bold text-green-400">
                    {resultStatistics.whiteWins}
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    White wins
                  </p>
                </div>

                <div className="rounded-lg bg-[#101c2e] p-3">
                  <p className="text-xl font-bold text-red-400">
                    {resultStatistics.blackWins}
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    Black wins
                  </p>
                </div>

                <div className="rounded-lg bg-[#101c2e] p-3">
                  <p className="text-xl font-bold text-amber-400">
                    {resultStatistics.draws}
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    Draws
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs text-gray-500">
                Results are calculated from recorded game results. Games
                without a recognised result are not included in these
                three categories.
              </p>
            </section>

            {/* GLOBAL SEARCH */}
            <section className="space-y-4 rounded-xl border border-amber-400/20 bg-amber-500/5 p-5">
              <div>
                <p className="text-xs font-bold tracking-widest text-amber-400">
                  ARCHIVE SEARCH
                </p>
                <h2 className="mt-1 text-xl font-bold">
                  Search all historical games
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                  Search players, tournament names, years, board numbers
                  and results across the loaded archive.
                </p>
              </div>

              <div className="relative">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                />
                <input
                  value={globalSearch}
                  onChange={(event) =>
                    setGlobalSearch(event.target.value)
                  }
                  placeholder="Search all tournaments and players..."
                  className="w-full rounded-lg border border-white/10 bg-[#101c2e] py-3 pl-10 pr-10 text-sm outline-none focus:border-amber-400"
                />

                {globalSearch && (
                  <button
                    onClick={() => setGlobalSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                    aria-label="Clear archive search"
                  >
                    <X size={17} />
                  </button>
                )}
              </div>

              {globalSearch.trim() && (
                <div className="space-y-3">
                  <p className="text-sm text-gray-400">
                    {globalSearchResults.length} matching games
                    {globalSearchResults.length === 100
                      ? " (showing the first 100)"
                      : ""}
                  </p>

                  {globalSearchResults.length === 0 ? (
                    <p className="rounded-lg bg-[#101c2e] p-4 text-sm text-gray-400">
                      No games match that search.
                    </p>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {globalSearchResults.map((game) => {
                        const round = rounds.find(
                          (item) => item.id === game.round_id
                        );
                        const tournament = tournaments.find(
                          (item) =>
                            item.id === round?.tournament_id
                        );

                        return (
                          <div
                            key={game.id}
                            className="rounded-lg border border-white/10 bg-[#101c2e] p-4"
                          >
                            <p className="text-xs text-amber-400">
                              {tournament?.name || "Tournament"} ·{" "}
                              {round?.name ||
                                `Round ${round?.round_number || "?"}`}
                            </p>

                            <div className="my-3 space-y-1">
                              <p className="truncate text-sm font-semibold">
                                {game.white_player || "White"}
                              </p>
                              <p className="truncate text-sm font-semibold">
                                {game.black_player || "Black"}
                              </p>
                            </div>

                            <div className="flex items-center justify-between">
                              <span className="text-sm font-bold text-amber-400">
                                {game.result || "No result"}
                              </span>

                              <button
                                onClick={() =>
                                  openGlobalSearchGame(game)
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-black hover:bg-amber-400"
                              >
                                Open game
                                <ChevronRight size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* TOURNAMENT LIST */}
            <section className="space-y-4">
              <div>
                <p className="text-xs font-bold tracking-widest text-amber-400">
                  STEP 1
                </p>
                <h2 className="mt-1 text-xl font-bold">
                  Archived tournaments
                </h2>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {archivedTournaments.map((tournament) => {
                  const selected =
                    selectedTournament === tournament.id;

                  const roundIds = rounds
                    .filter(
                      (round) =>
                        round.tournament_id === tournament.id
                    )
                    .map((round) => round.id);

                  const completedGames = games.filter(
                    (game) =>
                      roundIds.includes(game.round_id) &&
                      isCompleted(game)
                  ).length;

                  const completedRounds = rounds.filter(
                    (round) =>
                      round.tournament_id === tournament.id &&
                      games.some(
                        (game) =>
                          game.round_id === round.id &&
                          isCompleted(game)
                      )
                  ).length;

                  return (
                    <button
                      key={tournament.id}
                      onClick={() =>
                        chooseTournament(tournament.id)
                      }
                      className={`rounded-xl border p-5 text-left transition ${
                        selected
                          ? "border-amber-400 bg-amber-500/10"
                          : "border-white/10 bg-white/5 hover:border-white/30"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Trophy
                          size={23}
                          className={
                            selected
                              ? "text-amber-400"
                              : "text-gray-500"
                          }
                        />
                        <span className="text-xs text-gray-400">
                          {tournament.tournament_year || "Year unknown"}
                        </span>
                      </div>

                      <h3 className="mt-4 font-bold">
                        {tournament.name}
                      </h3>

                      <p className="mt-2 text-xs text-gray-400">
                        {completedRounds} rounds · {completedGames} completed games
                      </p>

                      <p className="mt-2 text-xs text-gray-500">
                        {formatDate(tournament.start_date)}
                        {tournament.end_date
                          ? ` – ${formatDate(tournament.end_date)}`
                          : ""}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {activeTournament && (
              <>
                {/* TOURNAMENT EXPORT */}
                <section className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-white/5 p-5 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileText
                        size={20}
                        className="text-amber-400"
                      />
                      <h2 className="font-bold">
                        Tournament PGN archive
                      </h2>
                    </div>

                    <p className="mt-1 text-sm text-gray-400">
                      {gamesWithPgn.length} of {tournamentGames.length} completed games have PGN data.
                    </p>
                  </div>

                  <button
                    onClick={downloadTournamentPgn}
                    disabled={gamesWithPgn.length === 0}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-3 text-sm font-bold text-black hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download size={17} />
                    Download tournament PGN
                  </button>
                </section>

                {/* ROUND SELECTION */}
                <section className="rounded-xl border border-white/10 bg-white/5 p-5">
                  <p className="text-xs font-bold tracking-widest text-amber-400">
                    STEP 2
                  </p>
                  <h2 className="mt-1 text-xl font-bold">
                    {activeTournament.name}
                  </h2>
                  <p className="mt-1 text-sm text-gray-400">
                    Choose a round to browse its completed games.
                  </p>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {tournamentRounds.map((round) => {
                      const selected = selectedRound === round.id;
                      const count = games.filter(
                        (game) =>
                          game.round_id === round.id &&
                          isCompleted(game)
                      ).length;

                      return (
                        <button
                          key={round.id}
                          onClick={() => chooseRound(round.id)}
                          className={`rounded-lg border px-4 py-3 text-left ${
                            selected
                              ? "border-amber-400 bg-amber-500 text-black"
                              : "border-white/10 bg-[#101c2e] hover:bg-white/10"
                          }`}
                        >
                          <span className="block text-sm font-bold">
                            {round.name || `Round ${round.round_number}`}
                          </span>
                          <span className="mt-1 block text-xs opacity-70">
                            {count} completed games
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* ROUND GAME LIST */}
                {activeRound && (
                  <section className="space-y-4">
                    <div>
                      <p className="text-xs font-bold tracking-widest text-amber-400">
                        STEP 3
                      </p>
                      <h2 className="mt-1 text-2xl font-bold">
                        {activeRound.name ||
                          `Round ${activeRound.round_number}`} — Game history
                      </h2>
                      <p className="mt-1 text-sm text-gray-400">
                        {roundGames.length} completed games recorded
                      </p>
                    </div>

                    <div className="relative">
                      <Search
                        size={17}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                      />
                      <input
                        value={search}
                        onChange={(event) =>
                          setSearch(event.target.value)
                        }
                        placeholder="Search player, result or board number..."
                        className="w-full rounded-lg border border-white/10 bg-[#101c2e] py-3 pl-10 pr-4 text-sm outline-none focus:border-amber-400"
                      />
                    </div>

                    {filteredGames.length === 0 ? (
                      <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center text-gray-400">
                        No completed games match your search.
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {filteredGames.map((game) => (
                          <div
                            key={game.id}
                            className="rounded-xl border border-white/10 bg-white/5 p-4"
                          >
                            <div className="flex justify-between text-xs text-gray-400">
                              <span>Board {game.board_number}</span>
                              <span className="text-blue-400">
                                COMPLETED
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
                              <div>
                                <span className="block font-bold text-amber-400">
                                  {game.result || "Result unavailable"}
                                </span>
                                <span className="text-xs text-gray-500">
                                  {getResultLabel(game.result)}
                                </span>
                              </div>

                              <button
                                onClick={() =>
                                  setSelectedGame(
                                    selectedGame === game.id
                                      ? ""
                                      : game.id
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20"
                              >
                                {selectedGame === game.id
                                  ? "Close replay"
                                  : "Replay game"}
                                <ChevronRight size={14} />
                              </button>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                              <Link
                                href={`/broadcast/game/${game.id}`}
                                target="_blank"
                                className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-amber-400"
                              >
                                Open game page
                                <ExternalLink size={13} />
                              </Link>

                              <button
                                onClick={() => downloadGamePgn(game)}
                                disabled={!game.pgn?.trim()}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300 disabled:cursor-not-allowed disabled:text-gray-600"
                              >
                                <Download size={13} />
                                Download PGN
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* GAME REPLAY */}
                {activeGame && activeRound && (
                  <section className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-4 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold tracking-widest text-amber-400">
                          GAME REPLAY
                        </p>
                        <h2 className="mt-1 text-xl font-bold">
                          Board {activeGame.board_number}
                        </h2>
                        <p className="text-sm text-gray-400">
                          {activeGame.white_player || "White"} vs{" "}
                          {activeGame.black_player || "Black"}
                        </p>
                      </div>

                      <button
                        onClick={() => downloadGamePgn(activeGame)}
                        disabled={!activeGame.pgn?.trim()}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Download size={15} />
                        Download PGN
                      </button>
                    </div>

                    <LiveBroadcastBoard
                      key={activeGame.id}
                      gameId={activeGame.id}
                      boardNumber={activeGame.board_number}
                      round={activeRound.round_number}
                      whiteName={activeGame.white_player || "White"}
                      blackName={activeGame.black_player || "Black"}
                      fallbackPgn={activeGame.pgn || ""}
                    />
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
