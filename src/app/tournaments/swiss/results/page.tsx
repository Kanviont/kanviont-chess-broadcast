
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Tournament = {
  id: string;
  name: string;
};

type Round = {
  id: string;
  round_number: number;
};

type Game = {
  id: string;
  round_id: string;
  board_number: number;
  white_player: string;
  black_player: string;
  white_registration_id: string | null;
  black_registration_id: string | null;
  result: string;
  status: string;
};

type Bye = {
  id: string;
  round_id: string;
  board_number: number;
  white_registration_id: string | null;
  result: string;
  status: string;
};

const RESULTS = [
  { value: "*", label: "Not played" },
  { value: "1-0", label: "White wins (1-0)" },
  { value: "0-1", label: "Black wins (0-1)" },
  { value: "1/2-1/2", label: "Draw (½-½)" },
];

export default function TournamentResultsPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentId, setTournamentId] = useState("");
  const [rounds, setRounds] = useState<Round[]>([]);
  const [selectedRound, setSelectedRound] = useState("");
  const [games, setGames] = useState<Game[]>([]);
  const [byes, setByes] = useState<Bye[]>([]);
  const [draftResults, setDraftResults] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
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
    setSelectedRound("");
    setRounds([]);
    setGames([]);
    setByes([]);
    setDraftResults({});
    setMessage("");

    if (!id) return;

    setLoading(true);

    try {
      const { data, error } = await supabase
        .from("broadcast_rounds")
        .select("id,round_number")
        .eq("tournament_id", id)
        .order("round_number");

      if (error) throw error;

      setRounds(data || []);

      if (data?.length) {
        setSelectedRound(data[0].id);
        await loadRound(data[0].id);
      } else {
        setMessage("No rounds have been generated for this tournament.");
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not load rounds."
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadRound(roundId: string) {
    setSelectedRound(roundId);
    setGames([]);
    setByes([]);
    setDraftResults({});
    setMessage("");

    if (!roundId) return;

    setLoading(true);

    try {
      const { data: gameData, error: gamesError } = await supabase
        .from("broadcast_games")
        .select(
          "id,round_id,board_number,white_player,black_player,white_registration_id,black_registration_id,result,status"
        )
        .eq("round_id", roundId)
        .order("board_number");

      if (gamesError) throw gamesError;

      const { data: byeData, error: byeError } = await supabase
        .from("tournament_pairings")
        .select(
          "id,round_id,board_number,white_registration_id,result,status"
        )
        .eq("round_id", roundId)
        .eq("status", "bye");

      if (byeError) throw byeError;

      const loadedGames = (gameData || []) as Game[];
      const loadedByes = (byeData || []) as Bye[];

      setGames(loadedGames);
      setByes(loadedByes);

      const drafts: Record<string, string> = {};

      loadedGames.forEach((game) => {
        drafts[game.id] = game.result;
      });

      setDraftResults(drafts);

      setMessage(
        `Loaded ${loadedGames.length} games and ${loadedByes.length} byes.`
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not load round."
      );
    } finally {
      setLoading(false);
    }
  }

  async function saveResult(game: Game) {
    const result = draftResults[game.id];

    if (!result || result === game.result) {
      setMessage("No result changes to save.");
      return;
    }

    if (
      result !== "*" &&
      !window.confirm(
        `Save ${result} for Board ${game.board_number}?\n${game.white_player} vs ${game.black_player}`
      )
    ) {
      return;
    }

    setSaving(game.id);
    setMessage("");

    try {
      const completed = result !== "*";

      const { error: gameError } = await supabase
        .from("broadcast_games")
        .update({
          result,
          status: completed ? "completed" : "scheduled",
          completed_at: completed ? new Date().toISOString() : null,
        })
        .eq("id", game.id);

      if (gameError) throw gameError;

      const { error: pairingError } = await supabase
        .from("tournament_pairings")
        .update({
          result,
          status: completed ? "completed" : "paired",
        })
        .eq("round_id", game.round_id)
        .eq("board_number", game.board_number);

      if (pairingError) {
        throw new Error(
          `Game result saved, but pairing update failed: ${pairingError.message}`
        );
      }

      setMessage(`Board ${game.board_number} result saved.`);
      await loadRound(game.round_id);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not save result."
      );
    } finally {
      setSaving(null);
    }
  }

  const completedGames = games.filter(
    (game) => game.result !== "*"
  ).length;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-white">
      <header>
        <h1 className="text-3xl font-bold">Tournament Results</h1>
        <p className="mt-2 text-gray-400">
          Organiser result entry and round management.
        </p>
      </header>

      <section className="space-y-4 rounded-xl border border-gray-700 bg-gray-900 p-5">
        <div>
          <label className="mb-2 block text-sm font-medium">
            Tournament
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
        </div>

        {rounds.length > 0 && (
          <div>
            <label className="mb-2 block text-sm font-medium">
              Round
            </label>

            <select
              value={selectedRound}
              onChange={(event) => loadRound(event.target.value)}
              className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
            >
              {rounds.map((round) => (
                <option key={round.id} value={round.id}>
                  Round {round.round_number}
                </option>
              ))}
            </select>
          </div>
        )}

        {message && (
          <p className="rounded-lg bg-gray-800 p-3 text-sm">
            {message}
          </p>
        )}
      </section>

      {selectedRound && !loading && (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Total games</p>
              <p className="mt-2 text-2xl font-bold">{games.length}</p>
            </div>

            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Completed</p>
              <p className="mt-2 text-2xl font-bold">
                {completedGames}
              </p>
            </div>

            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Outstanding</p>
              <p className="mt-2 text-2xl font-bold">
                {games.length - completedGames}
              </p>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-gray-700 bg-gray-900">
            <div className="border-b border-gray-700 p-4">
              <h2 className="text-xl font-bold">Board Results</h2>
            </div>

            {games.length === 0 ? (
              <p className="p-5 text-gray-400">
                No games found in this round.
              </p>
            ) : (
              <div className="divide-y divide-gray-800">
                {games.map((game) => (
                  <div
                    key={game.id}
                    className="grid gap-4 p-4 md:grid-cols-[1fr_220px_140px] md:items-center"
                  >
                    <div>
                      <p className="mb-1 text-xs font-semibold uppercase text-gray-500">
                        Board {game.board_number}
                      </p>

                      <p className="font-semibold">
                        {game.white_player}
                      </p>

                      <p className="my-1 text-xs text-gray-500">
                        versus
                      </p>

                      <p className="font-semibold">
                        {game.black_player}
                      </p>
                    </div>

                    <select
                      value={draftResults[game.id] ?? game.result}
                      onChange={(event) =>
                        setDraftResults((current) => ({
                          ...current,
                          [game.id]: event.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
                    >
                      {RESULTS.map((result) => (
                        <option
                          key={result.value}
                          value={result.value}
                        >
                          {result.label}
                        </option>
                      ))}
                    </select>

                    <button
                      onClick={() => saveResult(game)}
                      disabled={
                        saving === game.id ||
                        draftResults[game.id] === game.result
                      }
                      className="rounded-lg bg-blue-600 px-4 py-3 font-semibold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {saving === game.id ? "Saving..." : "Save result"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {byes.length > 0 && (
            <section className="rounded-xl border border-gray-700 bg-gray-900 p-5">
              <h2 className="mb-3 text-xl font-bold">Round Byes</h2>
              {byes.map((bye) => {
                const player = bye.white_registration_id;

                return (
                  <p key={bye.id} className="border-t border-gray-800 py-3">
                    Registration: {player || "Unknown"} · Result: {bye.result}
                  </p>
                );
              })}
            </section>
          )}
        </>
      )}
    </main>
  );
}
