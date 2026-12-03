
"use client";

import { useCallback, useEffect, useState } from "react";
import { Chess } from "chess.js";
import { supabase } from "@/lib/supabase";
import BroadcastBoard from "@/components/BroadcastBoard";
import { Radio } from "lucide-react";

type Props = {
  gameId: string;
  boardNumber: number;
  round: number;
  whiteName: string;
  blackName: string;
  fallbackPgn: string;
};

type Move = {
  ply: number;
  san: string | null;
};

export default function LiveBroadcastBoard({
  gameId,
  boardNumber,
  round,
  whiteName,
  blackName,
  fallbackPgn,
}: Props) {
  const [pgn, setPgn] = useState(fallbackPgn);
  const [moveCount, setMoveCount] = useState(0);
  const [syncing, setSyncing] = useState(true);
  const [syncError, setSyncError] = useState("");

  const loadMoves = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("broadcast_moves")
        .select("ply, san")
        .eq("game_id", gameId)
        .order("ply", { ascending: true });

      if (error) throw error;

      const moves = (data || []) as Move[];
      const chess = new Chess();

      for (const move of moves) {
        if (!move.san) continue;

        try {
          chess.move(move.san);
        } catch {
          // Stop at the first invalid move.
          break;
        }
      }

      const history = chess.history();

      setMoveCount(history.length);
      setPgn(history.length > 0 ? chess.pgn() : fallbackPgn);
      setSyncError("");
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : "Could not sync moves."
      );
    } finally {
      setSyncing(false);
    }
  }, [gameId, fallbackPgn]);

  useEffect(() => {
    setPgn(fallbackPgn);
    setMoveCount(0);
    setSyncing(true);

    loadMoves();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadMoves();
      }
    }, 15000);

    const channel = supabase
      .channel(`live-moves-${gameId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "broadcast_moves",
          filter: `game_id=eq.${gameId}`,
        },
        loadMoves
      )
      .subscribe();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        loadMoves();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
      supabase.removeChannel(channel);
    };
  }, [gameId, fallbackPgn, loadMoves]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3">
        <div className="flex items-center gap-2">
          <Radio
            size={17}
            className={moveCount > 0 ? "text-emerald-400" : "text-gray-500"}
          />
          <span className="text-sm font-semibold">
            {moveCount > 0 ? "Live move feed" : "Waiting for moves"}
          </span>
          {moveCount > 0 && (
            <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs text-emerald-400">
              {moveCount} moves
            </span>
          )}
        </div>

        <span className="text-xs text-gray-500">
          {syncing
            ? "Synchronising..."
            : syncError
              ? "Sync issue"
              : "Move sync active"}
        </span>
      </div>

      {syncError && (
        <p className="text-xs text-amber-400">
          Move synchronisation issue: {syncError}
        </p>
      )}

      <BroadcastBoard
        boardNumber={boardNumber}
        round={round}
        whiteName={whiteName}
        blackName={blackName}
        pgn={pgn}
      />
    </div>
  );
}
