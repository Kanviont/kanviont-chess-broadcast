
"use client";

import { useEffect, useState } from "react";
import { pair } from "@echecs/swiss";
import { supabase } from "@/lib/supabase";

type TieBreakKey =
  | "BUCHHOLZ_CUT1"
  | "BUCHHOLZ"
  | "SONNEBORN_BERGER"
  | "DIRECT_ENCOUNTER"
  | "MOST_WINS"
  | "RATING";

const DEFAULT_TIE_BREAK_ORDER: TieBreakKey[] = [
  "BUCHHOLZ_CUT1",
  "BUCHHOLZ",
  "SONNEBORN_BERGER",
  "DIRECT_ENCOUNTER",
  "MOST_WINS",
  "RATING",
];

const TIE_BREAK_LABELS: Record<TieBreakKey, string> = {
  BUCHHOLZ_CUT1: "Buchholz Cut-1",
  BUCHHOLZ: "Buchholz",
  SONNEBORN_BERGER: "Sonneborn-Berger",
  DIRECT_ENCOUNTER: "Direct Encounter",
  MOST_WINS: "Most Wins",
  RATING: "Rating",
};

type Player = {
  id: string;
  name: string;
  rating: number;
  points: number;
  buchholzCut1: number;
  buchholz: number;
  sonnebornBerger: number;
  directEncounter: number;
  wins: number;
  rank: number;
};

type Pairing = {
  white: string;
  black: string;
  board_number: number;
};

type Bye = {
  player: string;
};

type Tournament = {
  id: string;
  name: string;
};

type Round = {
  id: string;
  round_number: number;
};

type SwissGame = {
  white: string;
  black: string;
  result: number;
  kind?: string;
};

export default function SwissGeneratePage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentId, setTournamentId] = useState("");
  const [players, setPlayers] = useState<Player[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [roundCount, setRoundCount] = useState(0);
  const [tieBreakOrder, setTieBreakOrder] =
    useState<TieBreakKey[]>(DEFAULT_TIE_BREAK_ORDER);

  const [pairings, setPairings] = useState<Pairing[]>([]);
  const [byes, setByes] = useState<Bye[]>([]);
  const [nextRound, setNextRound] = useState(1);
  const [history, setHistory] = useState<SwissGame[][]>([]);
  const [previousByeIds, setPreviousByeIds] = useState<string[]>([]);
  const [withdrawnCount, setWithdrawnCount] = useState(0);

  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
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

  async function loadTournament(id: string) {
    setTournamentId(id);
    setPlayers([]);
    setRounds([]);
    setPairings([]);
    setByes([]);
    setHistory([]);
    setPreviousByeIds([]);
    setWithdrawnCount(0);
    setRoundCount(0);
    setNextRound(1);
    setTieBreakOrder(DEFAULT_TIE_BREAK_ORDER);
    setMessage("");

    if (!id) return;

    setLoading(true);

    try {
      // Load Swiss settings, including saved tie-break order.
      const { data: settings, error: settingsError } = await supabase
        .from("tournament_swiss_settings")
        .select("player_count,round_count,tie_break_order")
        .eq("tournament_id", id)
        .single();

      if (settingsError) throw settingsError;

      setRoundCount(settings.round_count);

      const validTieBreaks = new Set<TieBreakKey>(
        DEFAULT_TIE_BREAK_ORDER
      );

      const savedOrder = Array.isArray(settings.tie_break_order)
        ? settings.tie_break_order.filter(
            (item): item is TieBreakKey =>
              validTieBreaks.has(item as TieBreakKey)
          )
        : [];

      const configuredOrder = [...new Set(savedOrder)];

      const activeTieBreakOrder =
        configuredOrder.length > 0
          ? configuredOrder
          : DEFAULT_TIE_BREAK_ORDER;

      setTieBreakOrder(activeTieBreakOrder);

      // Load selected participants.
      const { data: selected, error: selectedError } = await supabase
        .from("tournament_swiss_participants")
        .select("registration_id")
        .eq("tournament_id", id);

      if (selectedError) throw selectedError;

      const registrationIds = (selected || []).map(
        (item) => item.registration_id
      );

      if (registrationIds.length !== settings.player_count) {
        throw new Error(
          "Selected participant count does not match Swiss settings."
        );
      }

      if (!registrationIds.length) {
        throw new Error("No Swiss participants have been selected.");
      }

      // Load registrations.
      const { data: registrations, error: registrationError } =
        await supabase
          .from("tournament_registrations")
          .select("id,player_id,rating")
          .in("id", registrationIds);

      if (registrationError) throw registrationError;

      // Load withdrawals.
      const { data: withdrawals, error: withdrawalsError } =
        await supabase
          .from("tournament_withdrawals")
          .select("registration_id")
          .eq("tournament_id", id);

      if (withdrawalsError) throw withdrawalsError;

      const withdrawnIds = new Set(
        (withdrawals || []).map((item) => item.registration_id)
      );

      setWithdrawnCount(withdrawnIds.size);

      // Load player names.
      const playerIds = (registrations || []).map(
        (item) => item.player_id
      );

      const { data: chessPlayers, error: playersError } = await supabase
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

      const allPlayers: Player[] = (registrations || []).map(
        (registration) => ({
          id: registration.id,
          name: nameMap.get(registration.player_id) || "Unknown player",
          rating: registration.rating ?? 0,
          points: 0,
          buchholzCut1: 0,
          buchholz: 0,
          sonnebornBerger: 0,
          directEncounter: 0,
          wins: 0,
          rank: 0,
        })
      );

      const activePlayers = allPlayers.filter(
        (player) => !withdrawnIds.has(player.id)
      );

      if (!activePlayers.length) {
        throw new Error("There are no active Swiss participants.");
      }

      // Load tournament rounds.
      const { data: loadedRounds, error: roundsError } = await supabase
        .from("broadcast_rounds")
        .select("id,round_number")
        .eq("tournament_id", id)
        .order("round_number");

      if (roundsError) throw roundsError;

      setRounds(loadedRounds || []);

      const lastRound = loadedRounds?.length
        ? Math.max(...loadedRounds.map((round) => round.round_number))
        : 0;

      setNextRound(lastRound + 1);

      const roundIds = (loadedRounds || []).map((round) => round.id);

      let games: {
        round_id: string;
        white_registration_id: string | null;
        black_registration_id: string | null;
        result: string;
      }[] = [];

      let savedPairings: {
        round_id: string;
        white_registration_id: string | null;
        black_registration_id: string | null;
        result: string;
        status: string;
      }[] = [];

      if (roundIds.length) {
        const { data: gameData, error: gamesError } = await supabase
          .from("broadcast_games")
          .select(
            "round_id,white_registration_id,black_registration_id,result"
          )
          .in("round_id", roundIds);

        if (gamesError) throw gamesError;

        games = gameData || [];

        const { data: pairingData, error: pairingsError } =
          await supabase
            .from("tournament_pairings")
            .select(
              "round_id,white_registration_id,black_registration_id,result,status"
            )
            .eq("tournament_id", id)
            .in("round_id", roundIds);

        if (pairingsError) throw pairingsError;

        savedPairings = pairingData || [];
      }

      // Identify previous byes.
      const byeIds = savedPairings
        .filter(
          (item) =>
            item.status === "bye" && item.white_registration_id
        )
        .map((item) => item.white_registration_id as string);

      setPreviousByeIds([...new Set(byeIds)]);

      // Build round history.
      const gamesByRound: SwissGame[][] = [];

      for (const round of loadedRounds || []) {
        const roundGames = games.filter(
          (game) => game.round_id === round.id
        );

        const roundByes = savedPairings.filter(
          (item) =>
            item.round_id === round.id && item.status === "bye"
        );

        const historyForRound: SwissGame[] = [];

        for (const game of roundGames) {
          if (
            !game.white_registration_id ||
            !game.black_registration_id
          ) {
            throw new Error(
              `Round ${round.round_number} contains a game with missing player IDs.`
            );
          }

          if (game.result === "*") {
            throw new Error(
              `Round ${round.round_number} still has unfinished games. Enter all results first.`
            );
          }

          const result =
            game.result === "1-0"
              ? 1
              : game.result === "0-1"
                ? 0
                : game.result === "1/2-1/2"
                  ? 0.5
                  : null;

          if (result === null) {
            throw new Error(
              `Invalid result in Round ${round.round_number}.`
            );
          }

          historyForRound.push({
            white: game.white_registration_id,
            black: game.black_registration_id,
            result,
          });
        }

        for (const bye of roundByes) {
          if (!bye.white_registration_id) {
            throw new Error(
              `Round ${round.round_number} has a bye without a player ID.`
            );
          }

          historyForRound.push({
            white: bye.white_registration_id,
            black: "",
            result: 1,
            kind: "pairing-bye",
          });
        }

        gamesByRound.push(historyForRound);
      }

      // Calculate tournament points.
      const pointsMap = new Map<string, number>();

      allPlayers.forEach((player) => {
        pointsMap.set(player.id, 0);
      });

      for (const roundGames of gamesByRound) {
        for (const game of roundGames) {
          if (!pointsMap.has(game.white)) {
            pointsMap.set(game.white, 0);
          }

          if (game.black && !pointsMap.has(game.black)) {
            pointsMap.set(game.black, 0);
          }

          pointsMap.set(
            game.white,
            (pointsMap.get(game.white) || 0) + game.result
          );

          if (game.black) {
            pointsMap.set(
              game.black,
              (pointsMap.get(game.black) || 0) + (1 - game.result)
            );
          }
        }
      }

      // Prepare tie-break calculations.
      const opponentScores = new Map<string, number[]>();
      const sonnebornMap = new Map<string, number>();
      const winsMap = new Map<string, number>();
      const directEncounterMap = new Map<string, number>();

      allPlayers.forEach((player) => {
        opponentScores.set(player.id, []);
        sonnebornMap.set(player.id, 0);
        winsMap.set(player.id, 0);
        directEncounterMap.set(player.id, 0);
      });

      const activeIds = new Set(activePlayers.map((player) => player.id));
      const activePointsGroups = new Map<number, Set<string>>();

      for (const player of activePlayers) {
        const score = pointsMap.get(player.id) || 0;

        if (!activePointsGroups.has(score)) {
          activePointsGroups.set(score, new Set());
        }

        activePointsGroups.get(score)!.add(player.id);
      }

      for (const roundGames of gamesByRound) {
        for (const game of roundGames) {
          // Byes have no opponent.
          if (!game.black) continue;

          const whiteOpponentScore = pointsMap.get(game.black) || 0;
          const blackOpponentScore = pointsMap.get(game.white) || 0;

          opponentScores.get(game.white)?.push(whiteOpponentScore);
          opponentScores.get(game.black)?.push(blackOpponentScore);

          // Sonneborn-Berger.
          sonnebornMap.set(
            game.white,
            (sonnebornMap.get(game.white) || 0) +
              whiteOpponentScore * game.result
          );

          sonnebornMap.set(
            game.black,
            (sonnebornMap.get(game.black) || 0) +
              blackOpponentScore * (1 - game.result)
          );

          // Decisive wins only.
          if (game.result === 1) {
            winsMap.set(
              game.white,
              (winsMap.get(game.white) || 0) + 1
            );
          } else if (game.result === 0) {
            winsMap.set(
              game.black,
              (winsMap.get(game.black) || 0) + 1
            );
          }

          // Direct encounter between players tied on final points.
          const whiteScore = pointsMap.get(game.white) || 0;
          const blackScore = pointsMap.get(game.black) || 0;

          if (
            activeIds.has(game.white) &&
            activeIds.has(game.black) &&
            whiteScore === blackScore &&
            activePointsGroups.get(whiteScore)?.has(game.white) &&
            activePointsGroups.get(whiteScore)?.has(game.black)
          ) {
            directEncounterMap.set(
              game.white,
              (directEncounterMap.get(game.white) || 0) +
                game.result
            );

            directEncounterMap.set(
              game.black,
              (directEncounterMap.get(game.black) || 0) +
                (1 - game.result)
            );
          }
        }
      }

      // Build standings with tie-break values.
      const rankedPlayersWithTieBreaks = activePlayers.map((player) => {
        const opponents = opponentScores.get(player.id) || [];

        const buchholz = opponents.reduce(
          (total, score) => total + score,
          0
        );

        const lowestOpponentScore =
          opponents.length > 0 ? Math.min(...opponents) : 0;

        const buchholzCut1 =
          opponents.length > 0
            ? buchholz - lowestOpponentScore
            : 0;

        return {
          ...player,
          points: pointsMap.get(player.id) || 0,
          buchholz,
          buchholzCut1,
          sonnebornBerger: sonnebornMap.get(player.id) || 0,
          directEncounter: directEncounterMap.get(player.id) || 0,
          wins: winsMap.get(player.id) || 0,
          rank: 0,
        };
      });

      // Configurable ranking: points first, then saved tournament order.
      const tieBreakValues: Record<
        TieBreakKey,
        (player: Player) => number
      > = {
        BUCHHOLZ_CUT1: (player) => player.buchholzCut1,
        BUCHHOLZ: (player) => player.buchholz,
        SONNEBORN_BERGER: (player) => player.sonnebornBerger,
        DIRECT_ENCOUNTER: (player) => player.directEncounter,
        MOST_WINS: (player) => player.wins,
        RATING: (player) => player.rating,
      };

      rankedPlayersWithTieBreaks.sort((a, b) => {
        if (a.points !== b.points) {
          return b.points - a.points;
        }

        for (const criterion of activeTieBreakOrder) {
          const difference =
            tieBreakValues[criterion](b) -
            tieBreakValues[criterion](a);

          if (difference !== 0) {
            return difference;
          }
        }

        return a.name.localeCompare(b.name);
      });

      const rankedPlayers = rankedPlayersWithTieBreaks.map(
        (player, index) => ({
          ...player,
          rank: index + 1,
        })
      );

      setPlayers(rankedPlayers);
      setHistory(gamesByRound);

      if (lastRound >= settings.round_count) {
        setMessage("All configured rounds have been generated.");
        return;
      }

      setMessage(
        `Loaded ${rankedPlayers.length} active players, ${withdrawnIds.size} withdrawn players, ${byeIds.length} previous bye awards and ${loadedRounds?.length || 0} previous rounds.`
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not load tournament."
      );
    } finally {
      setLoading(false);
    }
  }

  function generatePairings() {
    setMessage("");
    setPairings([]);
    setByes([]);

    if (!players.length) {
      setMessage("No active participants found.");
      return;
    }

    if (nextRound > roundCount) {
      setMessage("All configured rounds have already been generated.");
      return;
    }

    try {
      const result = pair(
        players.map((player) => ({
          id: player.id,
          rating: player.rating,
          points: player.points,
          rank: player.rank,
        })),
        history as never
      );

      const generatedByes = result.byes as Bye[];

      const byeFreePlayers = players.filter(
        (player) => !previousByeIds.includes(player.id)
      );

      const repeatedByes = generatedByes.filter(
        (bye) => previousByeIds.includes(bye.player)
      );

      if (repeatedByes.length > 0 && byeFreePlayers.length > 0) {
        const names = repeatedByes
          .map(
            (bye) =>
              players.find((p) => p.id === bye.player)?.name ||
              bye.player
          )
          .join(", ");

        throw new Error(
          `Pairing rejected: ${names} already received a bye. ${byeFreePlayers.length} active player(s) have not received one.`
        );
      }

      const generatedPairings: Pairing[] = (
        result.games as { white: string; black: string }[]
      ).map((game, index) => ({
        white: game.white,
        black: game.black,
        board_number: index + 1,
      }));

      setPairings(generatedPairings);
      setByes(generatedByes);

      setMessage(`Round ${nextRound} pairing preview generated.`);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Pairing generation failed."
      );
    }
  }

  async function savePairings() {
    if (!tournamentId || (!pairings.length && !byes.length)) return;

    if (
      !window.confirm(
        `Save Round ${nextRound} pairings? This will create the round and its broadcast games.`
      )
    ) {
      return;
    }

    setGenerating(true);
    setMessage("");

    try {
      const { error } = await supabase.rpc(
        nextRound === 1
          ? "generate_swiss_round_one"
          : "generate_swiss_next_round",
        {
          p_tournament_id: tournamentId,
          p_pairings: pairings,
          p_byes: byes,
        }
      );

      if (error) throw error;

      setPairings([]);
      setByes([]);
      setMessage(`Round ${nextRound} saved successfully.`);
      await loadTournament(tournamentId);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not save pairings."
      );
    } finally {
      setGenerating(false);
    }
  }

  function playerName(id: string) {
    return (
      players.find((player) => player.id === id)?.name ||
      "Unknown player"
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6 text-white">
      <div>
        <h1 className="text-3xl font-bold">
          Swiss Pairing Generator
        </h1>
        <p className="mt-2 text-gray-400">
          Generate tournament rounds using active players, previous results
          and configurable tie-break standings.
        </p>
      </div>

      <section className="rounded-xl border border-gray-700 bg-gray-900 p-5">
        <label className="mb-2 block text-sm font-medium">
          Select tournament
        </label>

        <select
          value={tournamentId}
          onChange={(event) => loadTournament(event.target.value)}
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
          <p className="mt-4 text-gray-400">Loading tournament...</p>
        )}

        {message && (
          <p className="mt-4 rounded-lg bg-gray-800 p-3 text-sm">
            {message}
          </p>
        )}
      </section>

      {tournamentId && !loading && (
        <>
          <section className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Active players</p>
              <p className="mt-2 text-2xl font-bold">{players.length}</p>
            </div>

            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Withdrawn</p>
              <p className="mt-2 text-2xl font-bold">{withdrawnCount}</p>
            </div>

            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Previous byes</p>
              <p className="mt-2 text-2xl font-bold">
                {previousByeIds.length}
              </p>
            </div>

            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Next round</p>
              <p className="mt-2 text-2xl font-bold">
                {nextRound > roundCount
                  ? "Complete"
                  : `${nextRound} / ${roundCount}`}
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-gray-700 bg-gray-900 p-5">
            <h2 className="font-bold">Tournament tie-break order</h2>
            <p className="mt-2 text-sm text-gray-400">
              Loaded from this tournament's Swiss settings.
            </p>

            <ol className="mt-3 space-y-2">
              <li className="rounded-lg bg-gray-800 p-3">
                1. Points
              </li>
              {tieBreakOrder.map((criterion, index) => (
                <li
                  key={criterion}
                  className="rounded-lg bg-gray-800 p-3"
                >
                  {index + 2}. {TIE_BREAK_LABELS[criterion]}
                </li>
              ))}
            </ol>
          </section>

          {players.length > 0 && nextRound <= roundCount && (
            <section className="flex flex-wrap gap-3">
              <button
                onClick={generatePairings}
                className="rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-500"
              >
                Generate Round {nextRound}
              </button>

              <button
                onClick={savePairings}
                disabled={
                  (!pairings.length && !byes.length) || generating
                }
                className="rounded-lg bg-green-600 px-5 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                {generating ? "Saving..." : `Save Round ${nextRound}`}
              </button>
            </section>
          )}

          <section className="overflow-hidden rounded-xl border border-gray-700 bg-gray-900">
            <div className="border-b border-gray-700 p-4">
              <h2 className="text-xl font-bold">Current standings</h2>
              <p className="mt-1 text-xs text-gray-400">
                Ranking follows the saved tournament tie-break configuration.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-800 text-gray-300">
                  <tr>
                    <th className="p-3">Rank</th>
                    <th className="p-3">Player</th>
                    <th className="p-3">Rating</th>
                    <th className="p-3">Points</th>
                    <th className="p-3">BH-C1</th>
                    <th className="p-3">Buchholz</th>
                    <th className="p-3">S-B</th>
                    <th className="p-3">Direct</th>
                    <th className="p-3">Wins</th>
                  </tr>
                </thead>

                <tbody>
                  {players.map((player) => (
                    <tr
                      key={player.id}
                      className="border-t border-gray-800"
                    >
                      <td className="p-3">{player.rank}</td>
                      <td className="p-3 font-medium">{player.name}</td>
                      <td className="p-3">{player.rating}</td>
                      <td className="p-3 font-semibold">
                        {player.points.toFixed(1)}
                      </td>
                      <td className="p-3">
                        {player.buchholzCut1.toFixed(1)}
                      </td>
                      <td className="p-3">
                        {player.buchholz.toFixed(1)}
                      </td>
                      <td className="p-3">
                        {player.sonnebornBerger.toFixed(1)}
                      </td>
                      <td className="p-3">
                        {player.directEncounter.toFixed(1)}
                      </td>
                      <td className="p-3">{player.wins}</td>
                    </tr>
                  ))}

                  {players.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="p-6 text-center text-gray-400"
                      >
                        No active players found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {(pairings.length > 0 || byes.length > 0) && (
            <section className="overflow-hidden rounded-xl border border-gray-700 bg-gray-900">
              <div className="border-b border-gray-700 p-4">
                <h2 className="text-xl font-bold">
                  Round {nextRound} Preview
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-800 text-gray-300">
                    <tr>
                      <th className="p-3">Board</th>
                      <th className="p-3">White</th>
                      <th className="p-3">Black</th>
                    </tr>
                  </thead>

                  <tbody>
                    {pairings.map((item) => (
                      <tr
                        key={item.board_number}
                        className="border-t border-gray-800"
                      >
                        <td className="p-3">{item.board_number}</td>
                        <td className="p-3">{playerName(item.white)}</td>
                        <td className="p-3">{playerName(item.black)}</td>
                      </tr>
                    ))}

                    {byes.map((item, index) => (
                      <tr
                        key={`bye-${index}`}
                        className="border-t border-gray-800"
                      >
                        <td className="p-3">Bye</td>
                        <td className="p-3">{playerName(item.player)}</td>
                        <td className="p-3 text-gray-500">No opponent</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
