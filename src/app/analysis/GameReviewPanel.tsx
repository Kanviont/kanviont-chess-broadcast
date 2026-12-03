
"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  reviewGame,
  type GameReview,
  type MoveClassification,
  type ReviewProgress,
} from "@/lib/game-review";
import type { StockfishEngine } from "@/lib/stockfish";

type Props = {
  engine: StockfishEngine | null;
  engineReady: boolean;
  positions: string[];
  moves: { san: string; color: "w" | "b" }[];
  onSelectMove: (index: number) => void;
  onReviewStateChange: (running: boolean) => void;
};

const classificationStyles: Record<MoveClassification, string> = {
  Best: "bg-green-500/15 text-green-300 border-green-500/30",
  Excellent: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  Good: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  Inaccuracy: "bg-yellow-500/15 text-yellow-300 border-yellow-500/30",
  Mistake: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  Blunder: "bg-red-500/15 text-red-300 border-red-500/30",
};

const classificationIcons: Record<MoveClassification, string> = {
  Best: "★",
  Excellent: "✓",
  Good: "●",
  Inaccuracy: "?!",
  Mistake: "?",
  Blunder: "??",
};

export default function GameReviewPanel({
  engine,
  engineReady,
  positions,
  moves,
  onSelectMove,
  onReviewStateChange,
}: Props) {
  const [review, setReview] = useState<GameReview | null>(null);
  const [progress, setProgress] = useState<ReviewProgress | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [depth, setDepth] = useState(14);

  const cancelRef = useRef(false);

  const startReview = async () => {
    if (!engine || !engineReady || loading || moves.length === 0) return;

    cancelRef.current = false;
    setLoading(true);
    setError("");
    setReview(null);
    setProgress(null);

    onReviewStateChange(true);

    try {
      const result = await reviewGame(engine, positions, moves, {
        depth,
        shouldCancel: () => cancelRef.current,
        onProgress: setProgress,
      });

      if (!cancelRef.current) {
        setReview(result);
      }
    } catch (err) {
      if (!cancelRef.current) {
        setError(
          err instanceof Error ? err.message : "Game review failed."
        );
      }
    } finally {
      setLoading(false);
      setProgress(null);
      onReviewStateChange(false);
    }
  };

  const cancelReview = () => {
    cancelRef.current = true;
    engine?.stop();
    setError("Cancelling review...");
  };

  const accuracyColor = (accuracy: number) => {
    if (accuracy >= 90) return "text-green-300";
    if (accuracy >= 75) return "text-blue-300";
    if (accuracy >= 60) return "text-yellow-300";
    return "text-red-300";
  };

  return (
    <section className="rounded-xl border border-slate-700/80 bg-[#111d30] p-3 sm:p-4">
      <div className="mb-3 flex items-center gap-2">
        <Sparkles size={18} className="text-purple-400" />
        <div>
          <h2 className="text-base font-bold">Game review</h2>
          <p className="text-[10px] text-slate-400">
            Automatic move-by-move evaluation
          </p>
        </div>
      </div>

      {!review && (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-700/70 bg-[#19283d] p-3">
            <p className="text-xs leading-5 text-slate-300">
              Stockfish will analyse every position, compare the moves
              played with its recommendations and estimate each player's
              accuracy.
            </p>

            <p className="mt-2 text-[10px] text-slate-500">
              {moves.length} moves · {positions.length} positions
            </p>
          </div>

          <label className="block text-xs font-medium text-slate-300">
            Review depth
          </label>

          <select
            value={depth}
            disabled={loading}
            onChange={(event) => setDepth(Number(event.target.value))}
            className="w-full rounded-lg border border-slate-700 bg-[#19283d] p-2.5 text-sm text-white outline-none focus:border-blue-500"
          >
            <option value={10}>Depth 10 — Faster</option>
            <option value={12}>Depth 12</option>
            <option value={14}>Depth 14 — Recommended</option>
            <option value={16}>Depth 16 — Deeper</option>
            <option value={18}>Depth 18 — Intensive</option>
          </select>

          {loading && progress && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">
                  Reviewing positions...
                </span>
                <span className="font-semibold tabular-nums text-blue-300">
                  {progress.percentage}%
                </span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-slate-700">
                <div
                  className="h-full rounded-full bg-blue-500 transition-all"
                  style={{ width: `${progress.percentage}%` }}
                />
              </div>

              <p className="text-[10px] text-slate-500">
                {progress.completed} of {progress.total} positions analysed
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-300">
              <div className="flex items-center gap-2">
                <AlertTriangle size={14} />
                {error}
              </div>
            </div>
          )}

          {loading ? (
            <button
              onClick={cancelReview}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 p-2.5 text-sm font-semibold hover:bg-red-500"
            >
              <RotateCcw size={15} />
              Cancel review
            </button>
          ) : (
            <button
              onClick={startReview}
              disabled={!engineReady || moves.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 p-2.5 text-sm font-semibold transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Sparkles size={16} />
              {moves.length === 0
                ? "Import a game first"
                : !engineReady
                  ? "Waiting for Stockfish"
                  : "Start game review"}
            </button>
          )}
        </div>
      )}

      {review && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-700/70 bg-[#19283d] p-3">
              <p className="text-[10px] font-semibold text-slate-400">
                WHITE ACCURACY
              </p>
              <p className={`mt-1 text-2xl font-bold tabular-nums ${accuracyColor(review.whiteAccuracy)}`}>
                {review.whiteAccuracy.toFixed(1)}%
              </p>
              <p className="text-[10px] text-slate-500">
                {moves.filter((move) => move.color === "w").length} moves
              </p>
            </div>

            <div className="rounded-lg border border-slate-700/70 bg-[#19283d] p-3">
              <p className="text-[10px] font-semibold text-slate-400">
                BLACK ACCURACY
              </p>
              <p className={`mt-1 text-2xl font-bold tabular-nums ${accuracyColor(review.blackAccuracy)}`}>
                {review.blackAccuracy.toFixed(1)}%
              </p>
              <p className="text-[10px] text-slate-500">
                {moves.filter((move) => move.color === "b").length} moves
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-700/70 bg-[#19283d] p-3">
            <div className="mb-2 flex items-center gap-2">
              <CheckCircle2 size={14} className="text-green-400" />
              <p className="text-xs font-semibold">Review completed</p>
            </div>

            <p className="text-[10px] text-slate-400">
              {review.positionsReviewed} positions analysed at depth {depth}.
            </p>

            <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-500">
              <CircleHelp size={12} />
              Accuracy is an estimate based on evaluation loss, not an official rating.
            </p>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold text-slate-200">
              Move classifications
            </h3>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(
                [
                  ["Best", review.whiteCounts.Best + review.blackCounts.Best],
                  ["Excellent", review.whiteCounts.Excellent + review.blackCounts.Excellent],
                  ["Good", review.whiteCounts.Good + review.blackCounts.Good],
                  ["Inaccuracy", review.whiteCounts.Inaccuracy + review.blackCounts.Inaccuracy],
                  ["Mistake", review.whiteCounts.Mistake + review.blackCounts.Mistake],
                  ["Blunder", review.whiteCounts.Blunder + review.blackCounts.Blunder],
                ] as [MoveClassification, number][]
              ).map(([name, count]) => (
                <div
                  key={name}
                  className={`rounded-lg border p-2 ${classificationStyles[name]}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold">{name}</span>
                    <span className="text-xs font-bold tabular-nums">{count}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold text-slate-200">
              Move-by-move review
            </h3>

            <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
              {review.moves.map((move, index) => (
                <button
                  key={`${index}-${move.san}`}
                  onClick={() => onSelectMove(index + 1)}
                  className="flex w-full items-center gap-2 rounded-lg border border-slate-700/60 bg-[#19283d] p-2 text-left transition hover:border-blue-500/60 hover:bg-slate-800"
                >
                  <span className="w-8 shrink-0 text-[10px] tabular-nums text-slate-500">
                    {move.moveNumber}{move.color === "w" ? "." : "..."}
                  </span>

                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white">
                    {move.san}
                  </span>

                  <span
                    className={`shrink-0 rounded border px-1.5 py-1 text-[9px] font-bold ${classificationStyles[move.classification]}`}
                  >
                    {classificationIcons[move.classification]}{" "}
                    {move.classification}
                  </span>

                  <ChevronRight size={13} className="shrink-0 text-slate-500" />
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => {
              setReview(null);
              setError("");
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 p-2.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"
          >
            <RotateCcw size={14} />
            Review again
          </button>
        </div>
      )}
    </section>
  );
}
