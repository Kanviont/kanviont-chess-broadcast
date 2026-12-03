
"use client";

import { useCallback, useEffect, useState } from "react";
import { Chess } from "chess.js";
import { supabase } from "@/lib/supabase";
import Link from "next/link";
import {
  ArrowLeft,
  Radio,
  RefreshCw,
  Send,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

type Game = {
  id: string;
  round_id: string;
  board_number: number;
  white_player: string | null;
  black_player: string | null;
  pgn: string | null;
  is_published: boolean;
};

type Round = {
  id: string;
  round_number: number;
  name: string | null;
};

type Move = {
  ply: number;
  san: string;
};

export default function LiveMoveEntryPage() {
  const [games, setGames] = useState<Game[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [selectedGame, setSelectedGame] = useState("");
  const [moveInput, setMoveInput] = useState("");
  const [moves, setMoves] = useState<Move[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const activeGame = games.find((game) => game.id === selectedGame);

  const activeRound = rounds.find(
    (round) => round.id === activeGame?.round_id
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [gameResult, roundResult] = await Promise.all([
        supabase
          .from("broadcast_games")
          .select(
            "id, round_id, board_number, white_player, black_player, pgn, is_published"
          )
          .order("board_number"),
        supabase
          .from("broadcast_rounds")
          .select("id, round_number, name")
          .order("round_number"),
      ]);

      if (gameResult.error) throw gameResult.error;
      if (roundResult.error) throw roundResult.error;

      setGames(gameResult.data || []);
      setRounds(roundResult.data || []);

      if (!selectedGame && gameResult.data?.length) {
        setSelectedGame(gameResult.data[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load broadcast games."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedGame]);

  const loadMoves = useCallback(async () => {
    if (!selectedGame) {
      setMoves([]);
      return;
    }

    const { data, error } = await supabase
      .from("broadcast_moves")
      .select("ply, san")
      .eq("game_id", selectedGame)
      .order("ply", { ascending: true });

    if (error) {
      setError(error.message);
      return;
    }

    setMoves((data || []) as Move[]);
  }, [selectedGame]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    loadMoves();
  }, [loadMoves]);

  async function submitMove() {
    if (!activeGame || !moveInput.trim()) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      // Load the latest move list before validating.
      const { data: existingMoves, error: fetchError } = await supabase
        .from("broadcast_moves")
        .select("ply, san")
        .eq("game_id", activeGame.id)
        .order("ply", { ascending: true });

      if (fetchError) throw fetchError;

      const chess = new Chess();

      for (const item of existingMoves || []) {
        chess.move(item.san);
      }

      const move = chess.move(moveInput.trim());

      if (!move) {
        throw new Error("That move is not legal in the current position.");
      }

      const ply = chess.history().length;
      const pgn = chess.pgn();
      const fen = chess.fen();
      const uci = `${move.from}${move.to}${move.promotion || ""}`;

      const { error: insertError } = await supabase
        .from("broadcast_moves")
        .insert({
          game_id: activeGame.id,
          ply,
          move_number: Math.ceil(ply / 2),
          san: move.san,
          uci,
          fen_after: fen,
          source: "manual",
          is_verified: true,
        });

      if (insertError) throw insertError;

      const { error: updateError } = await supabase
        .from("broadcast_games")
        .update({
          pgn,
          current_fen: fen,
        })
        .eq("id", activeGame.id);

      if (updateError) throw updateError;

      setMoveInput("");
      setMoves((existing) => [
        ...existing,
        { ply, san: move.san },
      ]);
      setMessage(`Move ${ply}: ${move.san} saved successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save the move."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#080f1c] px-4 py-8 text-white">
      <div className="mx-auto max-w-5xl space-y-7">
        <Link
          href="/broadcast"
          className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"
        >
          <ArrowLeft size={16} />
          Back to broadcast
        </Link>

        <header>
          <p className="text-sm font-bold tracking-[0.25em] text-amber-400">
            KANVIONT CHESS
          </p>
          <h1 className="mt-2 text-3xl font-bold">
            Live Move Entry
          </h1>
          <p className="mt-2 text-gray-400">
            Enter legal chess moves to update the public broadcast.
          </p>
        </header>

        <section className="rounded-xl border border-white/10 bg-white/[0.04] p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Select a game</h2>
            <button
              onClick={() => {
                loadData();
                loadMoves();
              }}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/20"
            >
              <RefreshCw
                size={15}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>

          <select
            value={selectedGame}
            onChange={(event) => {
              setSelectedGame(event.target.value);
              setMoveInput("");
              setMessage("");
              setError("");
            }}
            className="mt-4 w-full rounded-lg border border-white/10 bg-[#101c2e] p-3 text-white"
          >
            <option value="">Choose a game</option>

            {games.map((game) => {
              const round = rounds.find(
                (item) => item.id === game.round_id
              );

              return (
                <option key={game.id} value={game.id}>
                  Round {round?.round_number ?? "?"} · Board{" "}
                  {game.board_number} · {game.white_player || "White"} vs{" "}
                  {game.black_player || "Black"}
                </option>
              );
            })}
          </select>

          {activeGame && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-white/5 p-3">
                <p className="text-xs text-gray-500">WHITE</p>
                <p className="font-semibold">
                  {activeGame.white_player || "White"}
                </p>
              </div>
              <div className="rounded-lg bg-white/5 p-3">
                <p className="text-xs text-gray-500">BLACK</p>
                <p className="font-semibold">
                  {activeGame.black_player || "Black"}
                </p>
              </div>
            </div>
          )}

          {activeGame && (
            <p className="mt-3 text-xs text-gray-500">
              {activeRound?.name || `Round ${activeRound?.round_number ?? "?"}`}
              {" · "}Board {activeGame.board_number}
              {" · "}
              {activeGame.is_published ? "Published" : "Not published"}
            </p>
          )}
        </section>

        {activeGame && (
          <>
            <section className="rounded-xl border border-white/10 bg-white/[0.04] p-5">
              <div className="flex items-center gap-2">
                <Radio className="text-emerald-400" size={20} />
                <h2 className="font-semibold">Record next move</h2>
              </div>

              <p className="mt-2 text-sm text-gray-400">
                Enter a move in standard algebraic notation (SAN), for
                example e4, Nf3, Bxc6 or O-O.
              </p>

              <form
                className="mt-4 flex flex-col gap-3 sm:flex-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitMove();
                }}
              >
                <input
                  value={moveInput}
                  onChange={(event) => setMoveInput(event.target.value)}
                  placeholder="Enter move, e.g. e4"
                  autoComplete="off"
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#101c2e] px-4 py-3 text-white outline-none focus:border-amber-400"
                />

                <button
                  type="submit"
                  disabled={saving || !moveInput.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-semibold text-black hover:bg-amber-400 disabled:opacity-50"
                >
                  <Send size={16} />
                  {saving ? "Saving..." : "Save Move"}
                </button>
              </form>

              {message && (
                <p className="mt-4 flex items-center gap-2 text-sm text-emerald-400">
                  <CheckCircle2 size={17} />
                  {message}
                </p>
              )}

              {error && (
                <p className="mt-4 flex items-center gap-2 text-sm text-red-400">
                  <AlertCircle size={17} />
                  {error}
                </p>
              )}
            </section>

            <section className="rounded-xl border border-white/10 bg-white/[0.04] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">Recorded moves</h2>
                <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                  {moves.length} plies recorded
                </span>
              </div>

              {moves.length === 0 ? (
                <p className="mt-4 text-sm text-gray-500">
                  No moves recorded yet.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {moves.map((move) => (
                    <div
                      key={move.ply}
                      className="rounded-lg border border-white/5 bg-white/5 px-3 py-2 text-sm"
                    >
                      <span className="mr-2 text-gray-500">
                        {Math.ceil(move.ply / 2)}
                        {move.ply % 2 === 0 ? "..." : "."}
                      </span>
                      <span className="font-semibold">{move.san}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {!loading && games.length === 0 && (
          <p className="rounded-xl border border-white/10 p-6 text-center text-gray-400">
            No games are available. Check your organiser permissions and
            broadcast games.
          </p>
        )}
      </div>
    </main>
  );
}
