
"use client";

import { useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Chess } from "chess.js";
import { Save, Loader2 } from "lucide-react";

type MoveItem = {
  san: string;
  color: "w" | "b";
};

type Props = {
  positions: string[];
  moves: MoveItem[];
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

export default function SaveAnalysisPanel({ positions, moves }: Props) {
  const [white, setWhite] = useState("");
  const [black, setBlack] = useState("");
  const [result, setResult] = useState("*");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const saveAnalysis = async () => {
    if (!supabase) {
      setMessage("Supabase environment variables are missing.");
      return;
    }

    if (moves.length === 0) {
      setMessage("Play or import a game before saving.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        setMessage("Please sign in before saving an analysis.");
        return;
      }

      const initialFen = positions[0];
      const chess = new Chess(initialFen);

      for (const move of moves) {
        const played = chess.move(move.san);
        if (!played) {
          throw new Error("Could not reconstruct the game PGN.");
        }
      }

      chess.header(
        "White",
        white.trim() || "White"
      );
      chess.header(
        "Black",
        black.trim() || "Black"
      );
      chess.header("Result", result);

      if (initialFen !== new Chess().fen()) {
        chess.header("SetUp", "1");
        chess.header("FEN", initialFen);
      }

      const pgn = chess.pgn();

      const { error } = await supabase
        .from("analysis_games")
        .insert({
          user_id: user.id,
          white_player: white.trim() || "White",
          black_player: black.trim() || "Black",
          result,
          pgn,
          initial_fen: initialFen,
          moves,
          positions,
          review_data: null,
          review_depth: null,
        });

      if (error) throw error;

      setMessage("Analysis saved successfully.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not save this analysis."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-700/80 bg-[#111d30] p-3 sm:p-4">
      <div className="mb-3 flex items-center gap-2">
        <Save size={17} className="text-blue-400" />
        <h2 className="text-sm font-bold">Save analysis</h2>
      </div>

      <div className="space-y-2">
        <div>
          <label className="mb-1 block text-xs text-slate-400">
            White player
          </label>
          <input
            value={white}
            onChange={(event) => setWhite(event.target.value)}
            placeholder="White player name"
            className="w-full rounded-lg border border-slate-700 bg-[#19283d] p-2.5 text-sm text-white outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-400">
            Black player
          </label>
          <input
            value={black}
            onChange={(event) => setBlack(event.target.value)}
            placeholder="Black player name"
            className="w-full rounded-lg border border-slate-700 bg-[#19283d] p-2.5 text-sm text-white outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-400">
            Game result
          </label>
          <select
            value={result}
            onChange={(event) => setResult(event.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-[#19283d] p-2.5 text-sm text-white outline-none focus:border-blue-500"
          >
            <option value="*">Unfinished</option>
            <option value="1-0">White wins (1-0)</option>
            <option value="0-1">Black wins (0-1)</option>
            <option value="1/2-1/2">Draw (½-½)</option>
          </select>
        </div>

        <button
          type="button"
          onClick={saveAnalysis}
          disabled={saving || moves.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 p-2.5 text-sm font-semibold transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save size={16} />
              Save to my analyses
            </>
          )}
        </button>

        {message && (
          <p className="rounded-lg border border-slate-700 bg-[#19283d] p-2.5 text-xs text-slate-300">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
