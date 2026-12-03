
"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { BookOpen, Trash2, FolderOpen, Loader2, RefreshCw } from "lucide-react";

type MoveItem = {
  san: string;
  color: "w" | "b";
};

type SavedGame = {
  id: string;
  white_player: string;
  black_player: string;
  result: string;
  pgn: string;
  positions: string[];
  moves: MoveItem[];
  created_at: string;
};

type Props = {
  onLoad: (positions: string[], moves: MoveItem[]) => void;
};

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase =
  url && key ? createClient(url, key) : null;

export default function SavedAnalysisLibrary({ onLoad }: Props) {
  const [games, setGames] = useState<SavedGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const loadGames = useCallback(async () => {
    if (!supabase) {
      setMessage("Supabase environment variables are missing.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        setGames([]);
        setMessage("Sign in to view your saved analyses.");
        return;
      }

      const { data, error } = await supabase
        .from("analysis_games")
        .select(
          "id, white_player, black_player, result, pgn, positions, moves, created_at"
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      setGames((data ?? []) as SavedGame[]);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not load saved analyses."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGames();
  }, [loadGames]);

  const deleteGame = async (id: string) => {
    if (!supabase) return;

    const confirmed = window.confirm(
      "Delete this saved analysis permanently?"
    );

    if (!confirmed) return;

    setDeleting(id);
    setMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error("Please sign in first.");

      const { error } = await supabase
        .from("analysis_games")
        .delete()
        .eq("id", id)
        .eq("user_id", user.id);

      if (error) throw error;

      setGames((previous) => previous.filter((game) => game.id !== id));
      setMessage("Analysis deleted.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not delete this analysis."
      );
    } finally {
      setDeleting(null);
    }
  };

  const openGame = (game: SavedGame) => {
    if (
      !Array.isArray(game.positions) ||
      !Array.isArray(game.moves) ||
      game.positions.length !== game.moves.length + 1 ||
      game.positions.length === 0
    ) {
      setMessage("This saved game has incomplete position data.");
      return;
    }

    onLoad(game.positions, game.moves);
    setMessage(`Loaded ${game.white_player} vs ${game.black_player}.`);
  };

  return (
    <section className="rounded-xl border border-slate-700/80 bg-[#111d30] p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen size={17} className="text-blue-400" />
          <h2 className="text-sm font-bold">My saved analyses</h2>
        </div>

        <button
          type="button"
          onClick={() => void loadGames()}
          disabled={loading}
          className="rounded-lg border border-slate-700 p-2 text-slate-300 transition hover:bg-slate-800 disabled:opacity-40"
          title="Refresh saved analyses"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-400">
          <Loader2 size={15} className="animate-spin" />
          Loading saved games...
        </div>
      ) : games.length === 0 ? (
        <div className="rounded-lg bg-[#19283d] px-3 py-6 text-center">
          <FolderOpen size={25} className="mx-auto mb-2 text-slate-500" />
          <p className="text-xs text-slate-400">
            No saved analyses yet.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {games.map((game) => (
            <div
              key={game.id}
              className="rounded-lg border border-slate-700/70 bg-[#19283d] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">
                    {game.white_player} vs {game.black_player}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Result: {game.result}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {new Date(game.created_at).toLocaleString()}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {game.moves?.length ?? 0} moves
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void deleteGame(game.id)}
                  disabled={deleting === game.id}
                  title="Delete analysis"
                  className="shrink-0 rounded-lg border border-red-500/30 p-2 text-red-300 transition hover:bg-red-950/50 disabled:opacity-40"
                >
                  {deleting === game.id ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Trash2 size={15} />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => openGame(game)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 p-2 text-xs font-semibold transition hover:bg-blue-500"
              >
                <FolderOpen size={14} />
                Open analysis
              </button>
            </div>
          ))}
        </div>
      )}

      {message && (
        <p className="mt-3 rounded-lg border border-slate-700 bg-[#19283d] p-2.5 text-xs text-slate-300">
          {message}
        </p>
      )}
    </section>
  );
}
