
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import LiveBroadcastBoard from "@/components/LiveBroadcastBoard";
import { RefreshCw, ArrowLeft, AlertCircle } from "lucide-react";

type Game = {
  id: string;
  round_id: string;
  board_number: number;
  white_player: string;
  black_player: string;
  pgn: string | null;
  status: string;
  result: string | null;
};

type Round = {
  round_number: number;
  tournament_id: string;
};

export default function PublicGameClient({ id }: { id: string }) {
  const [game, setGame] = useState<Game | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadGame = useCallback(async () => {
    if (!id) return;

    setLoading(true);
    setError("");

    const { data: gameData, error: gameError } = await supabase
      .from("broadcast_games")
      .select(
        "id, round_id, board_number, white_player, black_player, pgn, status, result"
      )
      .eq("id", id)
      .eq("is_published", true)
      .single();

    if (gameError || !gameData) {
      setError("This game does not exist or has not been published.");
      setGame(null);
      setRound(null);
      setLoading(false);
      return;
    }

    const { data: roundData, error: roundError } = await supabase
      .from("broadcast_rounds")
      .select("round_number, tournament_id")
      .eq("id", gameData.round_id)
      .single();

    if (roundError || !roundData) {
      setError("The tournament round could not be loaded.");
      setGame(null);
      setRound(null);
      setLoading(false);
      return;
    }

    setGame(gameData as Game);
    setRound(roundData as Round);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadGame();

    const channel = supabase
      .channel(`public-game-${id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "broadcast_games",
          filter: `id=eq.${id}`,
        },
        () => {
          void loadGame();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [id, loadGame]);

  return (
    <main className="min-h-screen bg-[#080f1c] px-4 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/broadcast"
          className="mb-8 inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-white"
        >
          <ArrowLeft size={16} />
          All live games
        </Link>

        {loading ? (
          <div className="py-20 text-center text-gray-400">
            <RefreshCw className="mx-auto mb-3 animate-spin" />
            Loading game...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-6 text-center">
            <AlertCircle className="mx-auto mb-3 text-red-400" size={28} />
            <p className="font-semibold">{error}</p>
            <button
              onClick={() => void loadGame()}
              className="mt-4 rounded-lg bg-white/10 px-4 py-2 text-sm hover:bg-white/20"
            >
              Try again
            </button>
          </div>
        ) : game && round ? (
          <>
            <div className="mb-6">
              <p className="text-sm font-bold tracking-[0.25em] text-amber-400">
                KANVIONT CHESS
              </p>

              <h1 className="mt-2 text-3xl font-bold">
                Board {game.board_number}
              </h1>

              <p className="mt-2 text-gray-400">
                Round {round.round_number}
              </p>
            </div>

            <div className="mb-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <p className="text-xs uppercase tracking-wider text-gray-500">
                  White
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {game.white_player}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <p className="text-xs uppercase tracking-wider text-gray-500">
                  Black
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {game.black_player}
                </p>
              </div>
            </div>

            <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
              <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-emerald-400">
                {game.status.replaceAll("_", " ")}
              </span>

              {game.result && (
                <span className="rounded-full bg-amber-500/10 px-3 py-1 text-amber-400">
                  Result: {game.result}
                </span>
              )}
            </div>

            <LiveBroadcastBoard
              gameId={game.id}
              boardNumber={game.board_number}
              round={round.round_number}
              whiteName={game.white_player || "White"}
              blackName={game.black_player || "Black"}
              fallbackPgn={game.pgn || ""}
            />

            <div className="mt-8 border-t border-white/10 pt-5 text-center text-sm text-gray-500">
              Powered by Kanviont Chess
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}
