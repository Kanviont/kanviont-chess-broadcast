
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  Search,
  Users,
  Trophy,
  History,
  TrendingUp,
  ChevronRight,
  RefreshCw,
} from "lucide-react";

type Round = {
  id: string;
  tournament_id: string;
  round_number: number;
  name: string | null;
};

type Tournament = {
  id: string;
  name: string;
  tournament_year: number | null;
};

type Game = {
  id: string;
  round_id: string;
  board_number: number;
  white_player: string | null;
  black_player: string | null;
  result: string | null;
  status: string | null;
  is_published: boolean;
};

type PlayerStats = {
  name: string;
  games: Game[];
  wins: number;
  losses: number;
  draws: number;
};

function isCompleted(game: Game) {
  return (
    Boolean(game.result && game.result !== "*") ||
    ["completed", "finished"].includes(
      (game.status || "").toLowerCase()
    )
  );
}

export default function ArchivePlayerHistory() {
  const [games, setGames] = useState<Game[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [gameResult, roundResult, tournamentResult] =
        await Promise.all([
          supabase
            .from("broadcast_games")
            .select(
              "id, round_id, board_number, white_player, black_player, result, status, is_published"
            )
            .eq("is_published", true),

          supabase
            .from("broadcast_rounds")
            .select("id, tournament_id, round_number, name"),

          supabase
            .from("tournaments")
            .select("id, name, tournament_year"),
        ]);

      if (gameResult.error) throw gameResult.error;
      if (roundResult.error) throw roundResult.error;
      if (tournamentResult.error) throw tournamentResult.error;

      setGames(
        ((gameResult.data || []) as Game[]).filter(isCompleted)
      );
      setRounds((roundResult.data || []) as Round[]);
      setTournaments((tournamentResult.data || []) as Tournament[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load player history."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const playerStats = useMemo(() => {
    const players = new Map<string, PlayerStats>();

    function getPlayer(name: string) {
      const key = name.trim().toLowerCase();

      if (!players.has(key)) {
        players.set(key, {
          name: name.trim(),
          games: [],
          wins: 0,
          losses: 0,
          draws: 0,
        });
      }

      return players.get(key)!;
    }

    games.forEach((game) => {
      const white = game.white_player?.trim();
      const black = game.black_player?.trim();

      if (!white || !black) return;

      const whiteStats = getPlayer(white);
      const blackStats = getPlayer(black);

      whiteStats.games.push(game);
      blackStats.games.push(game);

      if (game.result === "1-0") {
        whiteStats.wins++;
        blackStats.losses++;
      } else if (game.result === "0-1") {
        blackStats.wins++;
        whiteStats.losses++;
      } else if (game.result === "1/2-1/2") {
        whiteStats.draws++;
        blackStats.draws++;
      }
    });

    return Array.from(players.values()).sort(
      (a, b) =>
        b.games.length - a.games.length ||
        b.wins - a.wins ||
        a.name.localeCompare(b.name)
    );
  }, [games]);

  const filteredPlayers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return playerStats.filter((player) =>
      player.name.toLowerCase().includes(query)
    );
  }, [playerStats, search]);

  const activePlayer = playerStats.find(
    (player) =>
      player.name.toLowerCase() === selectedPlayer.toLowerCase()
  );

  const playerGames = useMemo(() => {
    if (!activePlayer) return [];

    return [...activePlayer.games].sort((a, b) => {
      const roundA = rounds.find((r) => r.id === a.round_id);
      const roundB = rounds.find((r) => r.id === b.round_id);

      if (
        (roundA?.round_number || 0) !==
        (roundB?.round_number || 0)
      ) {
        return (roundB?.round_number || 0) -
          (roundA?.round_number || 0);
      }

      return a.board_number - b.board_number;
    });
  }, [activePlayer, rounds]);

  function getPlayerResult(game: Game, playerName: string) {
    const isWhite =
      game.white_player?.toLowerCase() === playerName.toLowerCase();

    if (game.result === "1/2-1/2") return "Draw";
    if (game.result === "1-0") return isWhite ? "Win" : "Loss";
    if (game.result === "0-1") return isWhite ? "Loss" : "Win";

    return "Unknown";
  }

  function getWinPercentage(player: PlayerStats) {
    if (!player.games.length) return 0;

    return Math.round(
      (player.wins / player.games.length) * 100
    );
  }

  return (
    <section className="space-y-5 rounded-xl border border-white/10 bg-white/5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-widest text-amber-400">
            PLAYER DATABASE
          </p>
          <h2 className="mt-1 text-2xl font-bold">
            Player History & Statistics
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Explore player performances across archived tournaments.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw
            size={15}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-gray-400">
          <RefreshCw className="mx-auto mb-3 animate-spin" />
          Loading player statistics...
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-[#101c2e] p-4">
              <Users className="mb-2 text-amber-400" size={20} />
              <p className="text-2xl font-bold">
                {playerStats.length}
              </p>
              <p className="text-xs text-gray-400">Players recorded</p>
            </div>

            <div className="rounded-lg bg-[#101c2e] p-4">
              <History className="mb-2 text-blue-400" size={20} />
              <p className="text-2xl font-bold">{games.length}</p>
              <p className="text-xs text-gray-400">Completed games</p>
            </div>

            <div className="rounded-lg bg-[#101c2e] p-4">
              <TrendingUp className="mb-2 text-green-400" size={20} />
              <p className="text-2xl font-bold">
                {playerStats[0]?.name || "—"}
              </p>
              <p className="text-xs text-gray-400">
                Most active player
              </p>
            </div>
          </div>

          <div className="relative">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find a player..."
              className="w-full rounded-lg border border-white/10 bg-[#101c2e] py-3 pl-10 pr-4 text-sm outline-none focus:border-amber-400"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-3">
              <h3 className="font-bold">Player leaderboard</h3>

              {filteredPlayers.length === 0 ? (
                <p className="rounded-lg bg-[#101c2e] p-5 text-sm text-gray-400">
                  No players found.
                </p>
              ) : (
                <div className="max-h-[520px] space-y-2 overflow-y-auto">
                  {filteredPlayers.map((player, index) => {
                    const selected =
                      selectedPlayer.toLowerCase() ===
                      player.name.toLowerCase();

                    return (
                      <button
                        key={player.name.toLowerCase()}
                        onClick={() =>
                          setSelectedPlayer(
                            selected ? "" : player.name
                          )
                        }
                        className={`w-full rounded-lg border p-4 text-left transition ${
                          selected
                            ? "border-amber-400 bg-amber-500/10"
                            : "border-white/10 bg-[#101c2e] hover:border-white/30"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-amber-400">
                              {index + 1}
                            </span>

                            <div className="min-w-0">
                              <p className="truncate font-semibold">
                                {player.name}
                              </p>
                              <p className="text-xs text-gray-400">
                                {player.games.length} games
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="font-bold text-green-400">
                              {getWinPercentage(player)}%
                            </p>
                            <p className="text-xs text-gray-500">
                              Win rate
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-4">
              {!activePlayer ? (
                <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 p-8 text-center">
                  <Trophy
                    size={34}
                    className="mb-3 text-amber-400"
                  />
                  <h3 className="font-bold">Select a player</h3>
                  <p className="mt-2 text-sm text-gray-400">
                    Choose a player from the leaderboard to view their
                    statistics and archived games.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <p className="text-xs font-bold tracking-widest text-amber-400">
                      PLAYER PROFILE
                    </p>
                    <h3 className="mt-1 break-words text-2xl font-bold">
                      {activePlayer.name}
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-[#101c2e] p-3">
                      <p className="text-xl font-bold">
                        {activePlayer.games.length}
                      </p>
                      <p className="text-xs text-gray-400">Games</p>
                    </div>

                    <div className="rounded-lg bg-[#101c2e] p-3">
                      <p className="text-xl font-bold text-green-400">
                        {activePlayer.wins}
                      </p>
                      <p className="text-xs text-gray-400">Wins</p>
                    </div>

                    <div className="rounded-lg bg-[#101c2e] p-3">
                      <p className="text-xl font-bold text-red-400">
                        {activePlayer.losses}
                      </p>
                      <p className="text-xs text-gray-400">Losses</p>
                    </div>

                    <div className="rounded-lg bg-[#101c2e] p-3">
                      <p className="text-xl font-bold text-amber-400">
                        {activePlayer.draws}
                      </p>
                      <p className="text-xs text-gray-400">Draws</p>
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#101c2e] p-4">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">Win percentage</span>
                      <span className="font-bold text-green-400">
                        {getWinPercentage(activePlayer)}%
                      </span>
                    </div>

                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-green-500"
                        style={{
                          width: `${getWinPercentage(activePlayer)}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="font-bold">Archived games</h4>

                    {playerGames.length === 0 ? (
                      <p className="text-sm text-gray-400">
                        No recorded games.
                      </p>
                    ) : (
                      <div className="max-h-[350px] space-y-2 overflow-y-auto">
                        {playerGames.map((game) => {
                          const round = rounds.find(
                            (item) => item.id === game.round_id
                          );
                          const tournament = tournaments.find(
                            (item) =>
                              item.id === round?.tournament_id
                          );
                          const result = getPlayerResult(
                            game,
                            activePlayer.name
                          );

                          return (
                            <div
                              key={game.id}
                              className="rounded-lg border border-white/10 bg-[#101c2e] p-3"
                            >
                              <p className="text-xs text-amber-400">
                                {tournament?.name || "Tournament"}
                              </p>

                              <p className="mt-1 text-xs text-gray-400">
                                {round?.name ||
                                  `Round ${round?.round_number || "?"}`}
                                {" · "}Board {game.board_number}
                              </p>

                              <div className="my-2 text-sm">
                                <p className="truncate">
                                  {game.white_player || "White"}
                                </p>
                                <p className="truncate">
                                  {game.black_player || "Black"}
                                </p>
                              </div>

                              <div className="flex items-center justify-between border-t border-white/10 pt-2">
                                <span
                                  className={`text-xs font-bold ${
                                    result === "Win"
                                      ? "text-green-400"
                                      : result === "Loss"
                                        ? "text-red-400"
                                        : result === "Draw"
                                          ? "text-amber-400"
                                          : "text-gray-400"
                                  }`}
                                >
                                  {result}
                                </span>

                                <Link
                                  href={`/broadcast/game/${game.id}`}
                                  target="_blank"
                                  className="inline-flex items-center gap-1 text-xs text-gray-300 hover:text-amber-400"
                                >
                                  View game
                                  <ChevronRight size={14} />
                                </Link>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <p className="text-xs text-gray-500">
            Statistics are calculated from published completed games
            currently available in the archive. Win percentage uses
            total games played, including draws and games with
            unrecognised results.
          </p>
        </>
      )}
    </section>
  );
}
