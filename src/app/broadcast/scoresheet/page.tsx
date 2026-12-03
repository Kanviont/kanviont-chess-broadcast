
"use client";

import { useEffect, useState } from "react";
import { createWorker } from "tesseract.js";
import { Chess } from "chess.js";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Round = {
  id: string;
  tournament_id: string;
  round_number: number;
  name: string | null;
};

type Game = {
  id: string;
  round_id: string;
  board_number: number;
  white_player: string | null;
  black_player: string | null;
};

type ParsedGame = {
  chess: Chess;
  moves: string[];
  invalid: string;
  result: string;
};

function parseScoresheet(text: string): ParsedGame {
  const chess = new Chess();

  const resultMatch = text.match(/1-0|0-1|1\/2-1\/2/);
  const result = resultMatch?.[0] || "*";

  const cleaned = text
    .replace(/^\s*\[[^\]]*\]\s*$/gm, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\$\d+/g, " ")
    .replace(/\d+\.(?:\.\.)?/g, " ")
    .replace(/1-0|0-1|1\/2-1\/2|\*/g, " ")
    .replace(/\be\.?p\.?\b/gi, " ");

  const tokens = cleaned
    .split(/\s+/)
    .map((token) =>
      token
        .trim()
        .replace(/^[,;:]+|[,;:]+$/g, "")
        .replace(/[!?]+$/g, "")
        .replace(/[.,]+$/g, "")
    )
    .filter(Boolean);

  for (const original of tokens) {
    if (/^(1-0|0-1|1\/2-1\/2|\*|1\.{1,3})$/.test(original)) {
      continue;
    }

    const san = original
      .replace(/^0-0-0/i, "O-O-O")
      .replace(/^0-0/i, "O-O");

    try {
      chess.move(san);
    } catch {
      return {
        chess,
        moves: chess.history(),
        invalid: `Could not recognise "${original}" after ${chess.history().length} valid moves. Correct the notation and validate again.`,
        result,
      };
    }
  }

  return {
    chess,
    moves: chess.history(),
    invalid: chess.history().length
      ? ""
      : "No valid chess moves were found. Check the extracted notation.",
    result,
  };
}

export default function ScoresheetPage() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [moves, setMoves] = useState<string[]>([]);
  const [pgn, setPgn] = useState("");
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState("");
  const [success, setSuccess] = useState("");
  const [games, setGames] = useState<Game[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [selectedGame, setSelectedGame] = useState("");

  useEffect(() => {
    async function loadGames() {
      const [roundResult, gameResult] = await Promise.all([
        supabase
          .from("broadcast_rounds")
          .select("id, tournament_id, round_number, name")
          .order("round_number"),
        supabase
          .from("broadcast_games")
          .select("id, round_id, board_number, white_player, black_player")
          .order("board_number"),
      ]);

      if (roundResult.error || gameResult.error) {
        setError(
          roundResult.error?.message ||
            gameResult.error?.message ||
            "Could not load broadcast games."
        );
        return;
      }

      setRounds(roundResult.data || []);
      setGames(gameResult.data || []);
    }

    loadGames();
  }, []);

  function resetValidation() {
    setMoves([]);
    setPgn("");
    setInvalid("");
    setSuccess("");
    setError("");
  }

  async function scanScoresheet() {
    if (!file) {
      setError("Choose or photograph a scoresheet first.");
      return;
    }

    setLoading(true);
    setError("");
    setInvalid("");
    setSuccess("");
    setMoves([]);
    setPgn("");
    setProgress(0);

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;

    try {
      worker = await createWorker("eng", 1, {
        logger: (message) => {
          if (message.status === "recognizing text") {
            setProgress(Math.round(message.progress * 100));
          }
        },
      });

      const result = await worker.recognize(file);
      setText(result.data.text);

      if (!result.data.text.trim()) {
        setError("No text was detected. Try a clearer photograph.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scanning failed.");
    } finally {
      if (worker) await worker.terminate();
      setLoading(false);
    }
  }

  function validateMoves() {
    setError("");
    setSuccess("");

    const parsed = parseScoresheet(text);
    const selected = games.find((game) => game.id === selectedGame);

    setMoves(
      parsed.moves.map((move, index) =>
        `${Math.floor(index / 2) + 1}${index % 2 === 0 ? "." : "..."} ${move}`
      )
    );

    setInvalid(parsed.invalid);

    if (parsed.invalid || parsed.moves.length === 0) {
      setPgn("");
      return;
    }

    if (selected) {
      parsed.chess.header(
        "White",
        selected.white_player || "White"
      );
      parsed.chess.header(
        "Black",
        selected.black_player || "Black"
      );
    }

    parsed.chess.header("Event", "Kanviont Chess Tournament");
    parsed.chess.header("Result", parsed.result);

    setPgn(parsed.chess.pgn());
  }

  async function saveGame() {
    if (!selectedGame || !pgn) {
      setError("Select a broadcast game and validate its moves first.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const parsed = parseScoresheet(text);

      if (parsed.invalid || parsed.moves.length === 0) {
        throw new Error("The moves must validate before saving.");
      }

      const selected = games.find((game) => game.id === selectedGame);

      if (selected) {
        parsed.chess.header(
          "White",
          selected.white_player || "White"
        );
        parsed.chess.header(
          "Black",
          selected.black_player || "Black"
        );
      }

      parsed.chess.header("Event", "Kanviont Chess Tournament");
      parsed.chess.header("Result", parsed.result);

      const finalPgn = parsed.chess.pgn();

      const { data, error: saveError } = await supabase
        .from("broadcast_games")
        .update({
          pgn: finalPgn,
          current_fen: parsed.chess.fen(),
        })
        .eq("id", selectedGame)
        .select("id")
        .single();

      if (saveError) throw saveError;
      if (!data) throw new Error("The broadcast game was not updated.");

      setPgn(finalPgn);
      setSuccess("PGN saved to the selected broadcast game.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save the game."
      );
    } finally {
      setSaving(false);
    }
  }

  function downloadPGN() {
    if (!pgn) return;

    const blob = new Blob([pgn], {
      type: "application/x-chess-pgn",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "kanviont-game.pgn";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6 text-white">
      <Link href="/broadcast" className="text-sm text-blue-400">
        ← Back to Broadcast
      </Link>

      <div>
        <h1 className="text-3xl font-bold">Scoresheet Recognition</h1>
        <p className="mt-2 text-gray-400">
          Photograph, recognise, validate and save tournament games.
        </p>
      </div>

      <section className="space-y-3 rounded-xl border border-white/10 p-6">
        <h2 className="text-lg font-semibold">1. Select Broadcast Game</h2>

        <select
          value={selectedGame}
          onChange={(e) => {
            setSelectedGame(e.target.value);
            resetValidation();
          }}
          className="w-full rounded-lg border border-white/10 bg-gray-900 p-3 text-white"
        >
          <option value="">Choose a game</option>
          {games.map((game) => {
            const round = rounds.find((r) => r.id === game.round_id);

            return (
              <option key={game.id} value={game.id}>
                {round
                  ? `Tournament ${round.tournament_id.slice(0, 8)} · Round ${round.round_number}`
                  : "Round unavailable"}
                {" · Board "}{game.board_number}
                {" · "}{game.white_player || "White"}
                {" vs "}{game.black_player || "Black"}
              </option>
            );
          })}
        </select>

        <p className="text-xs text-gray-400">
          {games.length} broadcast games loaded.
        </p>
      </section>

      <section className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-6">
        <h2 className="text-lg font-semibold">2. Photograph or Upload Scoresheet</h2>

        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            setFile(e.target.files?.[0] || null);
            setText("");
            resetValidation();
          }}
          className="block w-full text-sm"
        />

        {file && (
          <p className="text-sm text-gray-400">
            Selected: {file.name}
          </p>
        )}

        <button
          type="button"
          onClick={scanScoresheet}
          disabled={!file || loading}
          className="rounded-lg bg-blue-600 px-6 py-3 font-semibold disabled:opacity-50"
        >
          {loading ? "Scanning..." : "Extract Chess Notation"}
        </button>

        {loading && (
          <div>
            <p className="text-blue-400">OCR progress: {progress}%</p>
            <div className="mt-2 h-2 overflow-hidden rounded bg-gray-700">
              <div
                className="h-full bg-blue-500 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {text && (
        <section className="space-y-4 rounded-xl border border-white/10 p-6">
          <h2 className="text-lg font-semibold">3. Review Extracted Notation</h2>

          <p className="text-sm text-gray-400">
            Correct OCR mistakes in the text before validating.
          </p>

          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              resetValidation();
            }}
            rows={12}
            spellCheck={false}
            className="w-full rounded-lg bg-black/40 p-4 font-mono text-sm text-white"
          />

          <button
            type="button"
            onClick={validateMoves}
            className="rounded-lg bg-emerald-600 px-6 py-3 font-semibold"
          >
            Validate and Reconstruct Game
          </button>
        </section>
      )}

      {invalid && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-400">
          {invalid}
        </p>
      )}

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-400">
          {error}
        </p>
      )}

      {success && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-400">
          {success}
        </p>
      )}

      {moves.length > 0 && (
        <section className="space-y-3 rounded-xl border border-white/10 p-6">
          <h2 className="text-xl font-semibold">4. Reconstructed Moves</h2>

          <p className="text-sm text-gray-400">
            {moves.length} legal plies replayed from the standard starting position.
          </p>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {moves.map((move, index) => (
              <div key={index} className="rounded bg-white/5 p-3 text-sm">
                {move}
              </div>
            ))}
          </div>

          <p className="text-xs text-amber-400">
            Check the reconstructed moves against the original scoresheet.
          </p>
        </section>
      )}

      {pgn && !invalid && (
        <section className="space-y-3 rounded-xl border border-white/10 p-6">
          <h2 className="text-xl font-semibold">5. Export or Save PGN</h2>

          <textarea
            readOnly
            value={pgn}
            rows={8}
            className="w-full rounded-lg bg-black/40 p-4 font-mono text-sm text-white"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={saveGame}
              disabled={saving || !selectedGame}
              className="rounded-lg bg-emerald-600 px-5 py-3 font-semibold disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save to Broadcast Game"}
            </button>

            <button
              type="button"
              onClick={downloadPGN}
              className="rounded-lg bg-blue-600 px-5 py-3 font-semibold"
            >
              Download PGN
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
