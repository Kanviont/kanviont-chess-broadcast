
"use client";

import { useState } from "react";
import { Chess, type Square } from "chess.js";
import { RotateCcw, Undo2, Repeat2, Crown } from "lucide-react";

type PieceType = "k" | "q" | "r" | "b" | "n" | "p";

function ChessPiece({
  type,
  color,
}: {
  type: PieceType;
  color: "w" | "b";
}) {
  const white = color === "w";
  const fill = white ? "#F8FAFC" : "#172235";
  const stroke = white ? "#26364D" : "#D4DCE8";
  const detail = white ? "#CBD5E1" : "#40516A";

  return (
    <svg
      viewBox="0 0 100 100"
      className="pointer-events-none h-[88%] w-[88%] select-none"
      aria-hidden="true"
      style={{
        filter: white
          ? "drop-shadow(0 3px 2px #26354a88)"
          : "drop-shadow(0 3px 2px #00000088)",
      }}
    >
      <g
        fill={fill}
        stroke={stroke}
        strokeWidth="3.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {type === "p" && (
          <>
            <circle cx="50" cy="22" r="11" />
            <path d="M39 37 C39 32 61 32 61 37 L57 48 C60 57 67 64 70 76 L30 76 C33 64 40 57 43 48 Z" />
            <path d="M27 78 L73 78 L78 88 L22 88 Z" />
            <path d="M34 69 L66 69" fill="none" stroke={detail} />
          </>
        )}

        {type === "r" && (
          <>
            <path d="M27 17 L39 17 L39 29 L48 29 L48 17 L60 17 L60 29 L73 29 L73 17 L84 17 L81 40 L74 46 L74 72 L82 80 L84 88 L16 88 L18 80 L26 72 L26 46 L19 40 Z" />
            <path d="M27 46 L73 46 M25 77 L75 77" fill="none" stroke={detail} />
          </>
        )}

        {type === "n" && (
          <>
            <path d="M24 82 L76 82 L82 89 L17 89 Z" />
            <path d="M28 79 C30 67 34 57 43 49 L34 39 L39 23 L53 14 L54 26 L67 22 L80 38 L73 48 L70 65 L77 79 Z" />
            <path d="M40 39 L55 35 L49 48 L38 52 Z" fill={detail} />
            <circle cx="65" cy="32" r="3.5" fill={stroke} stroke="none" />
            <path d="M51 15 L58 8 L61 24" fill="none" />
          </>
        )}

        {type === "b" && (
          <>
            <path d="M50 10 C62 20 67 31 61 43 C58 50 55 54 60 62 C67 70 73 74 75 80 L25 80 C27 74 33 70 40 62 C45 54 42 50 39 43 C33 31 38 20 50 10 Z" />
            <path d="M50 16 L43 36" fill="none" stroke={detail} strokeWidth="4" />
            <path d="M29 80 L71 80 L79 89 L21 89 Z" />
          </>
        )}

        {type === "q" && (
          <>
            <circle cx="20" cy="19" r="7" />
            <circle cx="40" cy="12" r="7" />
            <circle cx="60" cy="12" r="7" />
            <circle cx="80" cy="19" r="7" />
            <path d="M20 27 L32 57 L40 24 L50 55 L60 24 L68 57 L80 27 L72 77 L28 77 Z" />
            <path d="M25 80 L75 80 L80 89 L20 89 Z" />
            <path d="M31 68 L69 68" fill="none" stroke={detail} />
          </>
        )}

        {type === "k" && (
          <>
            <path d="M50 7 L50 28 M40 17 L60 17" fill="none" strokeWidth="6" />
            <path d="M37 34 C37 28 63 28 63 34 L60 46 C59 53 68 61 73 77 L27 77 C32 61 41 53 40 46 Z" />
            <path d="M25 79 L75 79 L81 89 L19 89 Z" />
            <path d="M34 68 L66 68" fill="none" stroke={detail} />
          </>
        )}
      </g>
    </svg>
  );
}

export default function ChessBoard() {
  const [game] = useState(() => new Chess());
  const [selected, setSelected] = useState<Square | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [, setVersion] = useState(0);

  const refresh = () => setVersion((v) => v + 1);

  const files = flipped
    ? ["h", "g", "f", "e", "d", "c", "b", "a"]
    : ["a", "b", "c", "d", "e", "f", "g", "h"];

  const ranks = flipped
    ? [1, 2, 3, 4, 5, 6, 7, 8]
    : [8, 7, 6, 5, 4, 3, 2, 1];

  const legalMoves = selected
    ? game.moves({ square: selected, verbose: true })
    : [];

  const history = game.history({ verbose: true });
  const lastMove = history[history.length - 1];

  const status = game.isCheckmate()
    ? `Checkmate — ${game.turn() === "w" ? "Black" : "White"} wins`
    : game.isDraw()
    ? "Game drawn"
    : game.isCheck()
    ? `${game.turn() === "w" ? "White" : "Black"} is in check`
    : `${game.turn() === "w" ? "White" : "Black"} to move`;

  function handleSquareClick(square: Square) {
    if (game.isGameOver()) return;

    const piece = game.get(square);

    if (selected) {
      const move = legalMoves.find((m) => m.to === square);

      if (move) {
        try {
          game.move({
            from: selected,
            to: square,
            promotion: "q",
          });

          setSelected(null);
          refresh();
          return;
        } catch {
          setSelected(null);
        }
      }
    }

    if (piece && piece.color === game.turn()) {
      setSelected(square);
    } else {
      setSelected(null);
    }
  }

  function undoMove() {
    if (history.length === 0) return;
    game.undo();
    setSelected(null);
    refresh();
  }

  function resetGame() {
    game.reset();
    setSelected(null);
    setFlipped(false);
    refresh();
  }

  return (
    <div className="mx-auto w-full max-w-[680px] rounded-2xl border border-white/10 bg-[#101827] p-3 text-white shadow-2xl sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-[0.25em] text-amber-400">
            KANVIONT CHESS
          </p>
          <h2 className="mt-1 text-xl font-bold sm:text-2xl">
            Live Chessboard
          </h2>
        </div>

        <span className="rounded-full bg-white/10 px-4 py-2 text-xs font-medium sm:text-sm">
          {status}
        </span>
      </div>

      <div className="mx-auto w-full max-w-[620px] overflow-hidden rounded-lg border-4 border-[#b68b4b]">
        <div className="grid grid-cols-8">
          {ranks.map((rank, row) =>
            files.map((file, col) => {
              const square = `${file}${rank}` as Square;
              const piece = game.get(square);
              const isLight = (row + col) % 2 === 0;
              const isSelected = selected === square;
              const isLegal = legalMoves.some(
                (move) => move.to === square
              );
              const isLastMove =
                lastMove?.from === square ||
                lastMove?.to === square;

              return (
                <button
                  key={square}
                  onClick={() => handleSquareClick(square)}
                  aria-label={square}
                  className={`relative flex aspect-square min-w-0 items-center justify-center overflow-hidden ${
                    isLight ? "bg-[#e8dfc8]" : "bg-[#78916f]"
                  } ${isSelected ? "ring-4 ring-inset ring-amber-400" : ""}
                    ${isLastMove ? "brightness-110" : ""}`}
                >
                  {piece && (
  <img
    src={`/pieces/cburnett/${piece.color}${piece.type.toUpperCase()}.svg`}
    alt=""
    draggable={false}
    className="pointer-events-none h-[94%] w-[94%] select-none object-contain"
  />
)}

                  {isLegal && (
                    <span
                      className={`pointer-events-none absolute z-10 h-[24%] w-[24%] rounded-full ${
                        piece
                          ? "border-4 border-black/30"
                          : "bg-black/25"
                      }`}
                    />
                  )}

                  <span className="absolute bottom-0.5 left-1 text-[9px] font-bold text-black/60">
                    {col === 0 ? rank : ""}
                  </span>

                  <span className="absolute bottom-0.5 right-1 text-[9px] font-bold text-black/60">
                    {row === 7 ? file : ""}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={undoMove}
          disabled={history.length === 0}
          className="flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm hover:bg-white/20 disabled:opacity-40"
        >
          <Undo2 size={16} /> Undo
        </button>

        <button
          onClick={resetGame}
          className="flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm hover:bg-white/20"
        >
          <RotateCcw size={16} /> New game
        </button>

        <button
          onClick={() => setFlipped((v) => !v)}
          className="flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm hover:bg-white/20"
        >
          <Repeat2 size={16} /> Flip board
        </button>
      </div>

      <div className="mt-5 rounded-xl border border-white/10 bg-[#172337] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Crown size={18} className="text-amber-400" />
          <h3 className="font-semibold">Game moves</h3>
        </div>

        {history.length === 0 ? (
          <p className="text-sm text-gray-400">
            Make your first move to begin.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Array.from(
              { length: Math.ceil(history.length / 2) },
              (_, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 rounded-lg bg-white/5 p-3 text-sm"
                >
                  <span className="text-gray-400">{i + 1}.</span>
                  <span>{history[i * 2].san}</span>
                  <span>{history[i * 2 + 1]?.san ?? "..."}</span>
                </div>
              )
            )}
          </div>
        )}

        <div className="mt-4 border-t border-white/10 pt-3">
          <p className="text-xs uppercase tracking-wider text-gray-400">
            Moves played
          </p>
          <p className="mt-1 text-2xl font-bold">{history.length}</p>
        </div>
      </div>
    </div>
  );
}
