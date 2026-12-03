
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Tournament = {
  id: string;
  name: string;
};

type Standing = {
  id: string;
  name: string;
  rating: number;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  buchholz: number;
  sonnebornBerger: number;
  played: number;
};

type Game = {
  round_id: string;
  white_registration_id: string | null;
  black_registration_id: string | null;
  result: string;
};

type Bye = {
  white_registration_id: string | null;
  result: string;
  status: string;
};

export default function SwissStandingsPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentId, setTournamentId] = useState("");
  const [standings, setStandings] = useState<Standing[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadTournaments();
  }, []);

  async function loadTournaments() {
    const { data, error } = await supabase
      .from("tournaments")
      .select("id,name")
      .order("name");

    if (error) {
      setMessage(error.message);
      return;
    }

    setTournaments(data || []);
  }

  async function loadStandings(id: string) {
    setTournamentId(id);
    setStandings([]);
    setMessage("");

    if (!id) return;

    setLoading(true);

    try {
      const { data: selected, error: selectedError } = await supabase
        .from("tournament_swiss_participants")
        .select("registration_id")
        .eq("tournament_id", id);

      if (selectedError) throw selectedError;

      const registrationIds = (selected || []).map(
        (item) => item.registration_id
      );

      if (!registrationIds.length) {
        throw new Error("No Swiss participants have been selected.");
      }

      const { data: registrations, error: registrationsError } =
        await supabase
          .from("tournament_registrations")
          .select("id,player_id,rating")
          .in("id", registrationIds);

      if (registrationsError) throw registrationsError;

      const playerIds = (registrations || []).map(
        (item) => item.player_id
      );

      const { data: chessPlayers, error: playersError } =
        await supabase
          .from("chess_players")
          .select("id,full_name")
          .in("id", playerIds);

      if (playersError) throw playersError;

      const nameMap = new Map(
        (chessPlayers || []).map((player) => [
          player.id,
          player.full_name,
        ])
      );

      const rows = new Map<string, Standing>();

      for (const registration of registrations || []) {
        rows.set(registration.id, {
          id: registration.id,
          name:
            nameMap.get(registration.player_id) || "Unknown player",
          rating: registration.rating ?? 0,
          points: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          buchholz: 0,
          sonnebornBerger: 0,
          played: 0,
        });
      }

      const { data: rounds, error: roundsError } = await supabase
        .from("broadcast_rounds")
        .select("id")
        .eq("tournament_id", id);

      if (roundsError) throw roundsError;

      const roundIds = (rounds || []).map((round) => round.id);

      let games: Game[] = [];

      if (roundIds.length) {
        const { data, error } = await supabase
          .from("broadcast_games")
          .select(
            "round_id,white_registration_id,black_registration_id,result"
          )
          .in("round_id", roundIds);

        if (error) throw error;
        games = data || [];
      }

      const { data: byeRows, error: byeError } = await supabase
        .from("tournament_pairings")
        .select("white_registration_id,result,status")
        .eq("tournament_id", id)
        .eq("status", "bye");

      if (byeError) throw byeError;

      const opponents = new Map<string, string[]>();

      function addOpponent(playerId: string, opponentId: string) {
        const existing = opponents.get(playerId) || [];
        existing.push(opponentId);
        opponents.set(playerId, existing);
      }

      for (const game of games) {
        const whiteId = game.white_registration_id;
        const blackId = game.black_registration_id;

        if (!whiteId || !blackId) continue;
        if (!rows.has(whiteId) || !rows.has(blackId)) continue;

        const white = rows.get(whiteId)!;
        const black = rows.get(blackId)!;

        if (game.result === "*") continue;

        white.played++;
        black.played++;

        addOpponent(whiteId, blackId);
        addOpponent(blackId, whiteId);

        if (game.result === "1-0") {
          white.points += 1;
          white.wins++;
          black.losses++;
        } else if (game.result === "0-1") {
          black.points += 1;
          black.wins++;
          white.losses++;
        } else if (game.result === "1/2-1/2") {
          white.points += 0.5;
          black.points += 0.5;
          white.draws++;
          black.draws++;
        } else {
          throw new Error(`Unrecognised game result: ${game.result}`);
        }
      }

      for (const bye of (byeRows || []) as Bye[]) {
        const playerId = bye.white_registration_id;

        if (!playerId || !rows.has(playerId)) continue;

        if (bye.result === "1-0") {
          rows.get(playerId)!.points += 1;
        }
      }

      const allStandings = Array.from(rows.values());

      const scoreMap = new Map(
        allStandings.map((player) => [player.id, player.points])
      );

      for (const player of allStandings) {
        const playerOpponents = opponents.get(player.id) || [];

        for (const opponentId of playerOpponents) {
          const opponentScore = scoreMap.get(opponentId) || 0;

          player.buchholz += opponentScore;

          const result = games.find(
            (game) =>
              (game.white_registration_id === player.id &&
                game.black_registration_id === opponentId) ||
              (game.black_registration_id === player.id &&
                game.white_registration_id === opponentId)
          );

          if (!result) continue;

          if (result.result === "1/2-1/2") {
            player.sonnebornBerger += opponentScore * 0.5;
          } else if (
            (result.white_registration_id === player.id &&
              result.result === "1-0") ||
            (result.black_registration_id === player.id &&
              result.result === "0-1")
          ) {
            player.sonnebornBerger += opponentScore;
          }
        }
      }

      allStandings.sort(
        (a, b) =>
          b.points - a.points ||
          b.buchholz - a.buchholz ||
          b.sonnebornBerger - a.sonnebornBerger ||
          b.rating - a.rating ||
          a.name.localeCompare(b.name)
      );

      setStandings(allStandings);
      setMessage(
        `Standings calculated for ${allStandings.length} participants.`
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not calculate standings."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6 text-white">
      <header>
        <h1 className="text-3xl font-bold">Swiss Standings</h1>
        <p className="mt-2 text-gray-400">
          Tournament scores and tie-break calculations.
        </p>
      </header>

      <section className="rounded-xl border border-gray-700 bg-gray-900 p-5">
        <label className="mb-2 block text-sm font-medium">
          Select tournament
        </label>

        <select
          value={tournamentId}
          onChange={(event) => loadStandings(event.target.value)}
          className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
        >
          <option value="">Choose tournament</option>
          {tournaments.map((tournament) => (
            <option key={tournament.id} value={tournament.id}>
              {tournament.name}
            </option>
          ))}
        </select>

        {loading && (
          <p className="mt-4 text-gray-400">Calculating standings...</p>
        )}

        {message && (
          <p className="mt-4 rounded-lg bg-gray-800 p-3 text-sm">
            {message}
          </p>
        )}
      </section>

      {standings.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-gray-700 bg-gray-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-700 p-4">
            <h2 className="text-xl font-bold">Tournament Ranking</h2>

            <button
              onClick={() => loadStandings(tournamentId)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500"
            >
              Refresh
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="bg-gray-800 text-gray-300">
                <tr>
                  <th className="p-3">Rank</th>
                  <th className="p-3">Player</th>
                  <th className="p-3">Rating</th>
                  <th className="p-3">Played</th>
                  <th className="p-3">Wins</th>
                  <th className="p-3">Draws</th>
                  <th className="p-3">Losses</th>
                  <th className="p-3">Points</th>
                  <th className="p-3">Buchholz</th>
                  <th className="p-3">Sonneborn-Berger</th>
                </tr>
              </thead>

              <tbody>
                {standings.map((player, index) => (
                  <tr
                    key={player.id}
                    className="border-t border-gray-800 hover:bg-gray-800/60"
                  >
                    <td className="p-3 font-bold">{index + 1}</td>
                    <td className="p-3 font-medium">{player.name}</td>
                    <td className="p-3">{player.rating || "—"}</td>
                    <td className="p-3">{player.played}</td>
                    <td className="p-3">{player.wins}</td>
                    <td className="p-3">{player.draws}</td>
                    <td className="p-3">{player.losses}</td>
                    <td className="p-3 font-bold">{player.points}</td>
                    <td className="p-3">
                      {player.buchholz.toFixed(2)}
                    </td>
                    <td className="p-3">
                      {player.sonnebornBerger.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
