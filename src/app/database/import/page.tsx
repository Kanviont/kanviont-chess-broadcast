"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Database,
  FileUp,
  Upload,
  CheckCircle,
  AlertCircle,
  Loader2,
  Trash2,
  FileText,
} from "lucide-react";

type Round = {
  id: string;
  tournament_id: string;
  round_number: number;
  name: string | null;
};

type ParsedGame = {
  pgn: string;
  white: string;
  black: string;
  result: string;
  event: string;
  round: string;
};

function splitPgnGames(content: string): string[] {
  const text = content.replace(/^\uFEFF/, "").trim();

  if (!text) {
    throw new Error("The selected PGN file is empty.");
  }

  const lines = text.split(/\r?\n/);
  const games: string[] = [];
  let current: string[] = [];

  for (const line of lines) {
    const isEventHeader = /^\s*\[Event\s+"/i.test(line);

    if (isEventHeader && current.some((item) => item.trim())) {
      games.push(current.join("\n").trim());
      current = [];
    }

    current.push(line);
  }

  if (current.some((item) => item.trim())) {
    games.push(current.join("\n").trim());
  }

  return games.filter(Boolean);
}

function parsePgn(content: string): ParsedGame[] {
  const blocks = splitPgnGames(content);
  const parsed: ParsedGame[] = [];
  const errors: string[] = [];

  blocks.forEach((block, index) => {
    try {
      const chess = new Chess();
      chess.loadPgn(block, { strict: false });

      const headers = chess.header();
      const result = headers.Result;

      parsed.push({
        pgn: chess.pgn(),
        white: headers.White || "Unknown White",
        black: headers.Black || "Unknown Black",
        result:
          result === "1-0" || result === "0-1" || result === "1/2-1/2"
            ? result
            : "*",
        event: headers.Event || "Imported game",
        round: headers.Round || "",
      });
    } catch {
      errors.push(`Game ${index + 1}: could not be read as valid PGN.`);
    }
  });

  if (parsed.length === 0) {
    throw new Error(
      errors.length
        ? errors.join("\n")
        : "No valid games were found in this PGN file."
    );
  }

  return parsed;
}

export default function ImportPgnPage() {
  const fileInput = useRef<HTMLInputElement>(null);

  const [rounds, setRounds] = useState<Round[]>([]);
  const [selectedRound, setSelectedRound] = useState("");
  const [games, setGames] = useState<ParsedGame[]>([]);
  const [fileName, setFileName] = useState("");
  const [loadingRounds, setLoadingRounds] = useState(true);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);

  useEffect(() => {
    loadRounds();
  }, []);

  async function loadRounds() {
    setLoadingRounds(true);
    setError("");

    const { data, error: queryError } = await supabase
      .from("broadcast_rounds")
      .select("id,tournament_id,round_number,name")
      .order("round_number", { ascending: true });

    if (queryError) {
      setError(`Could not load tournament rounds: ${queryError.message}`);
      setRounds([]);
    } else {
      setRounds((data || []) as Round[]);
    }

    setLoadingRounds(false);
  }

  async function handleFile(file?: File) {
    setError("");
    setMessage("");
    setSkipped([]);
    setGames([]);
    setFileName("");

    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".pgn")) {
      setError("Please select a PGN file ending in .pgn.");
      return;
    }

    try {
      const content = await file.text();
      const parsed = parsePgn(content);

      setGames(parsed);
      setFileName(file.name);

      if (parsed.length > 0) {
        setMessage(
          `${parsed.length} valid game${parsed.length === 1 ? "" : "s"} found. Review them before importing.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not read the PGN file."
      );
    }
  }

  function clearFile() {
    setGames([]);
    setFileName("");
    setMessage("");
    setError("");
    setSkipped([]);

    if (fileInput.current) {
      fileInput.current.value = "";
    }
  }

  async function importGames() {
    setError("");
    setMessage("");
    setSkipped([]);

    if (!selectedRound) {
      setError("Select a tournament round first.");
      return;
    }

    if (games.length === 0) {
      setError("Upload a PGN file containing valid games first.");
      return;
    }

    const round = rounds.find((item) => item.id === selectedRound);

    if (!round) {
      setError("The selected round could not be found. Refresh the page.");
      return;
    }

    setImporting(true);

    try {
      const { data: existingGames, error: existingError } = await supabase
        .from("broadcast_games")
        .select("board_number")
        .eq("round_id", selectedRound)
        .order("board_number", { ascending: false })
        .limit(1);

      if (existingError) throw existingError;

      const startingBoard =
        existingGames && existingGames.length > 0
          ? Number(existingGames[0].board_number || 0) + 1
          : 1;

      const records = games.map((game, index) => ({
        round_id: selectedRound,
        board_number: startingBoard + index,
        white_player: game.white,
        black_player: game.black,
        pgn: game.pgn,
        status: game.result === "*" ? "scheduled" : "completed",
        result: game.result,
        is_published: false,
      }));

      const { data: inserted, error: insertError } = await supabase
        .from("broadcast_games")
        .insert(records)
        .select("id");

      if (insertError) throw insertError;

      const insertedCount = inserted?.length ?? 0;

      setMessage(
        `${insertedCount} game${insertedCount === 1 ? "" : "s"} imported successfully into ${round.name || `Round ${round.round_number}`}.`
      );

      setGames([]);
      setFileName("");

      if (fileInput.current) {
        fileInput.current.value = "";
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The games could not be imported."
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#080d18] px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/database"
          className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <ArrowLeft size={16} />
          Back to Games Database
        </Link>

        <div className="mb-8">
          <div className="mb-3 flex items-center gap-3">
            <div className="rounded-xl bg-blue-500/10 p-3 text-blue-400">
              <Database size={25} />
            </div>
            <div>
              <h1 className="text-2xl font-bold sm:text-3xl">
                Import PGN Games
              </h1>
              <p className="text-sm text-slate-400">
                Add chess games to a tournament round.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-5 flex gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            <AlertCircle className="mt-0.5 shrink-0" size={18} />
            <p className="whitespace-pre-line">{error}</p>
          </div>
        )}

        {message && (
          <div className="mb-5 flex gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            <CheckCircle className="mt-0.5 shrink-0" size={18} />
            <p>{message}</p>
          </div>
        )}

        <section className="mb-6 rounded-2xl border border-white/10 bg-[#111a2b] p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">1. Select tournament round</h2>

          <label className="mb-2 block text-sm text-slate-400">
            Destination round
          </label>

          {loadingRounds ? (
            <div className="flex items-center gap-2 py-3 text-sm text-slate-400">
              <Loader2 className="animate-spin" size={17} />
              Loading rounds...
            </div>
          ) : rounds.length === 0 ? (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-300">
              No broadcast rounds were found. Create a tournament round before
              importing games.
            </div>
          ) : (
            <select
              value={selectedRound}
              onChange={(event) => setSelectedRound(event.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="">Choose a round</option>
              {rounds.map((round) => (
                <option key={round.id} value={round.id}>
                  {round.name || `Round ${round.round_number}`} —{" "}
                  {round.tournament_id}
                </option>
              ))}
            </select>
          )}
        </section>

        <section className="mb-6 rounded-2xl border border-white/10 bg-[#111a2b] p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">2. Upload PGN file</h2>

          <input
            ref={fileInput}
            type="file"
            accept=".pgn,text/plain"
            className="hidden"
            onChange={(event) => handleFile(event.target.files?.[0])}
          />

          {!fileName ? (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-white/15 bg-white/[0.02] px-5 py-12 text-center transition hover:border-blue-400/60 hover:bg-blue-500/5"
            >
              <FileUp size={35} className="mb-3 text-blue-400" />
              <span className="font-semibold">Choose a PGN file</span>
              <span className="mt-1 text-sm text-slate-400">
                Select a .pgn file containing one or more games
              </span>
            </button>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#080d18] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="shrink-0 text-blue-400" size={25} />
                <div className="min-w-0">
                  <p className="truncate font-medium">{fileName}</p>
                  <p className="text-xs text-slate-400">
                    {games.length} valid games loaded
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={clearFile}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5"
              >
                <Trash2 size={15} />
                Remove file
              </button>
            </div>
          )}
        </section>

        {games.length > 0 && (
          <section className="mb-6 rounded-2xl border border-white/10 bg-[#111a2b] p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">3. Review games</h2>
                <p className="text-sm text-slate-400">
                  Check the player names and results before importing.
                </p>
              </div>
              <span className="rounded-full bg-blue-500/10 px-3 py-1 text-sm text-blue-300">
                {games.length} games
              </span>
            </div>

            <div className="space-y-3">
              {games.map((game, index) => (
                <div
                  key={`${index}-${game.white}-${game.black}`}
                  className="rounded-xl border border-white/10 bg-[#080d18] p-4"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Game {index + 1}
                    </span>
                    <span className="rounded-md bg-white/5 px-2 py-1 text-xs text-slate-300">
                      {game.result}
                    </span>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-slate-500">White</p>
                      <p className="font-medium">{game.white}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Black</p>
                      <p className="font-medium">{game.black}</p>
                    </div>
                  </div>

                  <p className="mt-2 truncate text-xs text-slate-500">
                    {game.event}
                    {game.round ? ` · Round ${game.round}` : ""}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-200">
              Imported games will initially be unpublished. You can review
              them in the Games Database before making them public.
            </div>

            <button
              type="button"
              onClick={importGames}
              disabled={importing || !selectedRound}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {importing ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Importing games...
                </>
              ) : (
                <>
                  <Upload size={18} />
                  Import {games.length} games
                </>
              )}
            </button>
          </section>
        )}

        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm text-slate-400">
          <p className="font-medium text-slate-300">Import notes</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>PGN files can contain multiple games.</li>
            <li>Games are assigned board numbers after the existing games.</li>
            <li>Imported games are not automatically published.</li>
            <li>Check the imported games before broadcasting them.</li>
          </ul>
        </div>
      </div>
    </main>
  );
}