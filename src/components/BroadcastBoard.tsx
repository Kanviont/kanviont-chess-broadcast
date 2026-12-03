
"use client";

import { useEffect, useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import {
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Repeat2,
  Radio,
  Crown,
} from "lucide-react";

type Props = {
  boardNumber: number;
  round: number;
  whiteName: string;
  blackName: string;
  pgn?: string;
};

type GameMove = {
  san: string;
  from: Square;
  to: Square;
};

export default function BroadcastBoard({
  boardNumber,
  round,
  whiteName,
  blackName,
  pgn = "",
}: Props) {
  const [history, setHistory] = useState<GameMove[]>([]);
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Load the PGN whenever the live broadcast updates.
  useEffect(() => {
    const game = new Chess();

    if (pgn.trim()) {
      try {
        game.loadPgn(pgn);
      } catch {
        console.error("Invalid broadcast PGN");
      }
    }

    const moves = game.history({ verbose: true }).map((move) => ({
      san: move.san,
      from: move.from,
      to: move.to,
    }));

    setHistory(moves);

    // Always show the newest broadcast position.
    setPosition(moves.length);
  }, [pgn]);

  // Reconstruct the selected position.
  const currentGame = useMemo(() => {
    const game = new Chess();

    history.slice(0, position).forEach((move) => {
      try {
        game.move(move.san);
      } catch {
        // Ignore invalid moves.
      }
    });

    return game;
  }, [history, position]);

  const board = currentGame.board();
  const lastMove = history[position - 1];

  const files = flipped
    ? ["h", "g", "f", "e", "d", "c", "b", "a"]
    : ["a", "b", "c", "d", "e", "f", "g", "h"];

  const ranks = flipped
    ? [1, 2, 3, 4, 5, 6, 7, 8]
    : [8, 7, 6, 5, 4, 3, 2, 1];

  function goTo(next: number) {
    setPosition(Math.max(0, Math.min(history.length, next)));
  }

  const status = currentGame.isCheckmate()
    ? "CHECKMATE"
    : currentGame.isDraw()
      ? "DRAW"
      : currentGame.isCheck()
        ? "CHECK"
        : position === history.length
          ? "LIVE POSITION"
          : "REPLAYING";

  return (
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        {/* Broadcast heading */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#101c2e] p-4">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-[#D6AD63]">
              KANVIONT CHESS
            </p>
            <h2 className="mt-1 text-xl font-black">
              Round {round} · Board {boardNumber}
            </h2>
          </div>

          <span className="flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-400">
            <Radio size={14} />
            BROADCAST
          </span>
        </div>

        {/* Chessboard container */}
        <div className="rounded-2xl border border-white/10 bg-[#101827] p-2 shadow-2xl sm:p-5">
          {/* Black player */}
          <div className="mb-3 flex min-w-0 items-center justify-between gap-3 rounded-xl bg-[#172337] p-3 sm:p-4">
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-[0.2em] text-gray-500">
                BLACK
              </p>
              <p className="truncate text-sm font-bold sm:text-base">
                {blackName}
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-gray-500">Playing</span>
            </div>
          </div>

          {/* Board */}
          <div className="mx-auto w-full max-w-[760px] overflow-hidden rounded-lg border-4 border-[#b68b4b] shadow-xl">
            <div className="grid grid-cols-8">
              {ranks.map((rank, rowIndex) =>
                files.map((file, colIndex) => {
                  const square = `${file}${rank}` as Square;
                  const piece = currentGame.get(square);

                  const light = (rowIndex + colIndex) % 2 === 0;

                  const isLastMove =
                    lastMove?.from === square ||
                    lastMove?.to === square;

                  return (
                    <div
                      key={square}
                      className={`relative flex aspect-square min-w-0 items-center justify-center overflow-hidden ${
                        light ? "bg-[#e8dfc8]" : "bg-[#78916f]"
                      } ${
                        isLastMove
                          ? "after:pointer-events-none after:absolute after:inset-0 after:bg-[#f6d365]/30"
                          : ""
                      }`}
                    >
                      {/* Exact same pieces as the homepage */}
                      {piece && (
                        <img
                          src={`/pieces/cburnett/${piece.color}${piece.type.toUpperCase()}.svg`}
                          alt=""
                          draggable={false}
                          className="pointer-events-none relative z-[1] h-[94%] w-[94%] select-none object-contain"
                        />
                      )}

                      {/* Board coordinates */}
                      <span className="pointer-events-none absolute bottom-0.5 left-1 z-[2] text-[9px] font-black text-black/60 sm:text-[11px]">
                        {colIndex === 0 ? rank : ""}
                      </span>

                      <span className="pointer-events-none absolute bottom-0.5 right-1 z-[2] text-[9px] font-black text-black/60 sm:text-[11px]">
                        {rowIndex === 7 ? file : ""}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* White player */}
          <div className="mt-3 flex min-w-0 items-center justify-between gap-3 rounded-xl bg-[#172337] p-3 sm:p-4">
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-[0.2em] text-gray-500">
                WHITE
              </p>
              <p className="truncate text-sm font-bold sm:text-base">
                {whiteName}
              </p>
            </div>
            <span className="text-xs text-gray-500">Playing</span>
          </div>

          {/* Board controls */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setFlipped((value) => !value)}
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold transition hover:bg-white/10"
              >
                <Repeat2 size={15} />
                Flip board
              </button>
            </div>

            <span className="rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-emerald-400">
              {status}
            </span>
          </div>
        </div>

        {/* Move navigation */}
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#101c2e] p-3">
          <button
            onClick={() => goTo(0)}
            disabled={position === 0}
            aria-label="First move"
            className="rounded-lg bg-white/10 p-3 transition hover:bg-white/20 disabled:opacity-30"
          >
            <SkipBack size={18} />
          </button>

          <button
            onClick={() => goTo(position - 1)}
            disabled={position === 0}
            aria-label="Previous move"
            className="rounded-lg bg-white/10 p-3 transition hover:bg-white/20 disabled:opacity-30"
          >
            <ChevronLeft size={18} />
          </button>

          <span className="min-w-[110px] text-center text-xs font-semibold text-gray-300">
            {position} / {history.length} plies
          </span>

          <button
            onClick={() => goTo(position + 1)}
            disabled={position === history.length}
            aria-label="Next move"
            className="rounded-lg bg-white/10 p-3 transition hover:bg-white/20 disabled:opacity-30"
          >
            <ChevronRight size={18} />
          </button>

          <button
            onClick={() => goTo(history.length)}
            disabled={position === history.length}
            aria-label="Latest position"
            className="rounded-lg bg-white/10 p-3 transition hover:bg-white/20 disabled:opacity-30"
          >
            <SkipForward size={18} />
          </button>
        </div>
      </div>

      {/* Move list */}
      <aside className="min-w-0 rounded-2xl border border-white/10 bg-[#101827] p-4">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown size={18} className="text-[#D6AD63]" />
            <h3 className="font-bold">Game moves</h3>
          </div>

          <span className="text-xs text-gray-500">
            {history.length} plies
          </span>
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-6 text-center">
            <Radio size={25} className="mx-auto mb-3 text-gray-500" />
            <p className="text-sm font-semibold text-gray-300">
              Waiting for moves
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Moves will appear here when the broadcast begins.
            </p>
          </div>
        ) : (
          <div className="max-h-[550px] space-y-1 overflow-y-auto pr-1">
            {Array.from(
              { length: Math.ceil(history.length / 2) },
              (_, index) => {
                const whiteIndex = index * 2;
                const blackIndex = index * 2 + 1;

                return (
                  <div
                    key={index}
                    className="grid grid-cols-[35px_1fr_1fr] items-center gap-2 rounded-lg bg-white/[0.03] p-2 text-sm"
                  >
                    <span className="text-xs text-gray-500">
                      {index + 1}.
                    </span>

                    <button
                      onClick={() => goTo(whiteIndex + 1)}
                      className={`rounded px-2 py-2 text-left font-semibold transition hover:bg-white/10 ${
                        position === whiteIndex + 1
                          ? "bg-[#D6AD63]/15 text-[#E7C17D]"
                          : "text-gray-200"
                      }`}
                    >
                      {history[whiteIndex]?.san}
                    </button>

                    <button
                      onClick={() => goTo(blackIndex + 1)}
                      disabled={!history[blackIndex]}
                      className={`rounded px-2 py-2 text-left font-semibold transition hover:bg-white/10 disabled:cursor-default disabled:opacity-30 ${
                        position === blackIndex + 1
                          ? "bg-[#D6AD63]/15 text-[#E7C17D]"
                          : "text-gray-200"
                      }`}
                    >
                      {history[blackIndex]?.san || "—"}
                    </button>
                  </div>
                );
              }
            )}
          </div>
        )}

        <div className="mt-4 border-t border-white/10 pt-4">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
            Current move
          </p>
          <p className="mt-1 text-2xl font-black text-[#D6AD63]">
            {position === 0
              ? "Start"
              : `${Math.ceil(position / 2)}${position % 2 ? "..." : "."}`}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {position === history.length
              ? "Showing the latest available position"
              : "Viewing an earlier position"}
          </p>
        </div>
      </aside>
    </section>
  );
}
