
import { Chess } from "chess.js";
import {
  StockfishEngine,
  type StockfishInfo,
} from "@/lib/stockfish";

export type MoveClassification =
  | "Best"
  | "Excellent"
  | "Good"
  | "Inaccuracy"
  | "Mistake"
  | "Blunder";

export type ReviewedMove = {
  moveNumber: number;
  color: "w" | "b";
  san: string;
  classification: MoveClassification;
  evaluationBefore: number;
  evaluationAfter: number;
  centipawnLoss: number;
  bestMove: string;
  playedMoveUci: string;
  explanation: string;
};

export type GameReview = {
  moves: ReviewedMove[];
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteCounts: Record<MoveClassification, number>;
  blackCounts: Record<MoveClassification, number>;
  positionsReviewed: number;
};

export type ReviewProgress = {
  completed: number;
  total: number;
  percentage: number;
};

type ReviewOptions = {
  depth?: number;
  onProgress?: (progress: ReviewProgress) => void;
  shouldCancel?: () => boolean;
};

const CLASSIFICATIONS: MoveClassification[] = [
  "Best",
  "Excellent",
  "Good",
  "Inaccuracy",
  "Mistake",
  "Blunder",
];

function emptyCounts(): Record<MoveClassification, number> {
  return {
    Best: 0,
    Excellent: 0,
    Good: 0,
    Inaccuracy: 0,
    Mistake: 0,
    Blunder: 0,
  };
}

function evaluationForWhite(
  info: StockfishInfo,
  fen: string
): number {
  const turn = new Chess(fen).turn();

  let score: number;

  if (info.scoreMate !== undefined) {
    score = Math.sign(info.scoreMate) *
      (10000 - Math.min(999, Math.abs(info.scoreMate)) * 10);
  } else {
    score = info.scoreCp ?? 0;
  }

  // UCI evaluation is converted into White's perspective.
  return turn === "w" ? score : -score;
}

function classifyMove(
  loss: number,
  isBestMove: boolean
): MoveClassification {
  if (isBestMove || loss <= 10) return "Best";
  if (loss <= 30) return "Excellent";
  if (loss <= 80) return "Good";
  if (loss <= 150) return "Inaccuracy";
  if (loss <= 300) return "Mistake";
  return "Blunder";
}

function explanationFor(
  classification: MoveClassification,
  loss: number
): string {
  switch (classification) {
    case "Best":
      return "This move matches the engine's best choice or loses virtually no evaluation.";

    case "Excellent":
      return "A very strong move with only a small evaluation difference.";

    case "Good":
      return "A reasonable move that keeps most of the position's value.";

    case "Inaccuracy":
      return `This move gives away approximately ${(loss / 100).toFixed(2)} pawns of advantage.`;

    case "Mistake":
      return `This move loses approximately ${(loss / 100).toFixed(2)} pawns of evaluation.`;

    case "Blunder":
      return `A serious error that loses approximately ${(loss / 100).toFixed(2)} pawns of evaluation.`;
  }
}

function accuracyFromLoss(losses: number[]): number {
  if (losses.length === 0) return 100;

  // A transparent estimate, not an official FIDE or Chess.com formula.
  const averageLoss =
    losses.reduce((sum, loss) => sum + loss, 0) / losses.length;

  const accuracy = 100 * Math.exp(-averageLoss / 350);

  return Math.round(Math.max(0, Math.min(100, accuracy)) * 10) / 10;
}

export async function reviewGame(
  engine: StockfishEngine,
  positions: string[],
  moves: { san: string; color: "w" | "b" }[],
  options: ReviewOptions = {}
): Promise<GameReview> {
  const depth = options.depth ?? 14;

  if (positions.length !== moves.length + 1) {
    throw new Error("The game positions and move list do not match.");
  }

  if (moves.length === 0) {
    throw new Error("Import or play a game before starting the review.");
  }

  const evaluations: number[] = [];
  const bestMoves: string[] = [];

  const total = positions.length;

  // Evaluate every position using a single principal variation.
  for (let index = 0; index < positions.length; index++) {
    if (options.shouldCancel?.()) {
      throw new Error("Game review cancelled.");
    }

    const result = await engine.analyze(
      positions[index],
      depth,
      1
    );

    if (options.shouldCancel?.()) {
      throw new Error("Game review cancelled.");
    }

    if (!result.info) {
      throw new Error(
        `Stockfish did not return an evaluation for position ${index + 1}.`
      );
    }

    evaluations.push(
      evaluationForWhite(result.info, positions[index])
    );

    bestMoves.push(result.bestMove);

    options.onProgress?.({
      completed: index + 1,
      total,
      percentage: Math.round(((index + 1) / total) * 100),
    });
  }

  const reviewedMoves: ReviewedMove[] = [];
  const whiteLosses: number[] = [];
  const blackLosses: number[] = [];

  const whiteCounts = emptyCounts();
  const blackCounts = emptyCounts();

  for (let index = 0; index < moves.length; index++) {
    const move = moves[index];
    const beforeFen = positions[index];
    const afterFen = positions[index + 1];

    const before = evaluations[index];
    const after = evaluations[index + 1];

    const moverSign = move.color === "w" ? 1 : -1;

    // Positive loss means the player worsened their position.
    const rawLoss = moverSign * (before - after);
    const centipawnLoss = Math.max(0, Math.round(rawLoss));

    const replay = new Chess(beforeFen);
    const played = replay.move(move.san);

    if (!played) {
      throw new Error(
        `Could not replay move ${index + 1}: ${move.san}`
      );
    }

    const playedMoveUci =
      played.from + played.to + (played.promotion ?? "");

    const engineBestMove = bestMoves[index] ?? "";

    const isBestMove =
      engineBestMove.length >= 4 &&
      engineBestMove === playedMoveUci;

    const classification = classifyMove(
      centipawnLoss,
      isBestMove
    );

    const item: ReviewedMove = {
      moveNumber: Math.floor(index / 2) + 1,
      color: move.color,
      san: move.san,
      classification,
      evaluationBefore: before,
      evaluationAfter: after,
      centipawnLoss,
      bestMove: engineBestMove,
      playedMoveUci,
      explanation: explanationFor(
        classification,
        centipawnLoss
      ),
    };

    reviewedMoves.push(item);

    if (move.color === "w") {
      whiteLosses.push(centipawnLoss);
      whiteCounts[classification]++;
    } else {
      blackLosses.push(centipawnLoss);
      blackCounts[classification]++;
    }
  }

  return {
    moves: reviewedMoves,
    whiteAccuracy: accuracyFromLoss(whiteLosses),
    blackAccuracy: accuracyFromLoss(blackLosses),
    whiteCounts,
    blackCounts,
    positionsReviewed: evaluations.length,
  };
}

export { CLASSIFICATIONS };
