
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Layers,
  Plus,
  RefreshCw,
  Radio,
  CheckCircle2,
  AlertCircle,
  Users,
  Trophy,
} from "lucide-react";

type Tournament = {
  id: string;
  name: string;
  status: string;
};

type Round = {
  id: string;
  tournament_id: string;
  round_number: number;
  name: string;
  status: string;
};

type Pairing = {
  id: string;
  tournament_id: string;
  round_id: string;
  board_number: number;
  white_registration_id: string;
  black_registration_id: string;
  result: string | null;
  status: string | null;
  white: {
    id: string;
    full_name: string;
    fide_id: string | null;
  } | null;
  black: {
    id: string;
    full_name: string;
    fide_id: string | null;
  } | null;
  broadcast: {
    id: string;
    status: string | null;
    is_published: boolean;
    pgn: string | null;
    current_fen: string | null;
  } | null;
};

type Registration = {
  id: string;
  player_id: string;
  chess_players: {
    id: string;
    full_name: string;
    fide_id: string | null;
  } | null;
};

export default function BroadcastRoundsPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [pairings, setPairings] = useState<Pairing[]>([]);
  const [tournamentId, setTournamentId] = useState("");
  const [roundId, setRoundId] = useState("");
  const [roundsToCreate, setRoundsToCreate] = useState(5);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">(
    "success"
  );

  const notify = (text: string, type: "success" | "error" = "success") => {
    setMessage(text);
    setMessageType(type);
  };

  const loadTournaments = useCallback(async () => {
    const { data, error } = await supabase
      .from("tournaments")
      .select("id, name, status")
      .order("start_date", { ascending: false });

    if (error) {
      notify(error.message, "error");
      return;
    }

    const list = (data || []) as Tournament[];
    setTournaments(list);

    if (list.length && !tournamentId) {
      setTournamentId(list[0].id);
    }
  }, [tournamentId]);

  const loadRounds = useCallback(async (id: string) => {
    if (!id) {
      setRounds([]);
      setRoundId("");
      setPairings([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const { data, error } = await supabase
      .from("broadcast_rounds")
      .select("id, tournament_id, round_number, name, status")
      .eq("tournament_id", id)
      .order("round_number", { ascending: true });

    if (error) {
      notify(error.message, "error");
      setRounds([]);
      setRoundId("");
      setPairings([]);
    } else {
      const list = (data || []) as Round[];
      setRounds(list);
      setRoundId((current) =>
        list.some((round) => round.id === current)
          ? current
          : list[0]?.id || ""
      );
    }

    setLoading(false);
  }, []);

  const loadPairings = useCallback(async (id: string) => {
    if (!id) {
      setPairings([]);
      return;
    }

    setLoading(true);

    const { data, error } = await supabase
      .from("tournament_pairings")
      .select(`
        id,
        tournament_id,
        round_id,
        board_number,
        white_registration_id,
        black_registration_id,
        result,
        status
      `)
      .eq("round_id", id)
      .order("board_number", { ascending: true });

    if (error) {
      notify(error.message, "error");
      setPairings([]);
      setLoading(false);
      return;
    }

    const rows = data || [];
    const registrationIds = [
      ...new Set(
        rows.flatMap((row) =>
          [row.white_registration_id, row.black_registration_id].filter(
            Boolean
          )
        )
      ),
    ];

    const { data: registrations, error: registrationError } =
      registrationIds.length
        ? await supabase
            .from("tournament_registrations")
            .select(`
              id,
              player_id,
              chess_players (
                id,
                full_name,
                fide_id
              )
            `)
            .in("id", registrationIds)
        : { data: [], error: null };

    if (registrationError) {
      notify(registrationError.message, "error");
      setPairings([]);
      setLoading(false);
      return;
    }

    const registrationMap = new Map<string, Registration>();

    (registrations || []).forEach((registration: any) => {
      const player = Array.isArray(registration.chess_players)
        ? registration.chess_players[0]
        : registration.chess_players;

      registrationMap.set(registration.id, {
        ...registration,
        chess_players: player || null,
      });
    });

    const { data: games, error: gamesError } = await supabase
      .from("broadcast_games")
      .select("id, round_id, board_number, status, is_published, pgn, current_fen")
      .eq("round_id", id);

    if (gamesError) {
      notify(gamesError.message, "error");
      setPairings([]);
      setLoading(false);
      return;
    }

    const gameMap = new Map<number, any>();

    (games || []).forEach((game) =>
      gameMap.set(game.board_number, game)
    );

    setPairings(
      rows.map((row) => {
        const white = registrationMap.get(row.white_registration_id);
        const black = registrationMap.get(row.black_registration_id);
        const game = gameMap.get(row.board_number);

        return {
          ...row,
          white: white?.chess_players || null,
          black: black?.chess_players || null,
          broadcast: game
            ? {
                id: game.id,
                status: game.status,
                is_published: game.is_published,
                pgn: game.pgn,
                current_fen: game.current_fen,
              }
            : null,
        };
      }) as Pairing[]
    );

    setLoading(false);
  }, []);

  useEffect(() => {
    loadTournaments();
  }, [loadTournaments]);

  useEffect(() => {
    if (tournamentId) {
      loadRounds(tournamentId);
    } else {
      setRounds([]);
      setRoundId("");
      setPairings([]);
    }
  }, [tournamentId, loadRounds]);

  useEffect(() => {
    if (roundId) loadPairings(roundId);
    else setPairings([]);
  }, [roundId, loadPairings]);

  async function createMultipleRounds(e: React.FormEvent) {
    e.preventDefault();

    if (!tournamentId || roundsToCreate < 1 || roundsToCreate > 30) {
      notify("Choose between 1 and 30 rounds.", "error");
      return;
    }

    setSaving(true);
    setMessage("");

    // Read the latest rounds from the database so existing rounds are preserved.
    const { data: existingRounds, error: readError } = await supabase
      .from("broadcast_rounds")
      .select("round_number")
      .eq("tournament_id", tournamentId)
      .order("round_number", { ascending: true });

    if (readError) {
      notify(readError.message, "error");
      setSaving(false);
      return;
    }

    const firstRoundNumber = existingRounds?.length
      ? Math.max(...existingRounds.map((round) => round.round_number)) + 1
      : 1;

    const newRounds = Array.from({ length: roundsToCreate }, (_, index) => {
      const number = firstRoundNumber + index;
      return {
        tournament_id: tournamentId,
        round_number: number,
        name: `Round ${number}`,
        status: "pending",
      };
    });

    const { error: insertError } = await supabase
      .from("broadcast_rounds")
      .insert(newRounds);

    if (insertError) {
      notify(insertError.message, "error");
    } else {
      notify(
        `${roundsToCreate} rounds created successfully (Rounds ${firstRoundNumber}–${firstRoundNumber + roundsToCreate - 1}).`
      );
      await loadRounds(tournamentId);
    }

    setSaving(false);
  }

  async function updateRoundStatus(round: Round, status: string) {
    const { error } = await supabase
      .from("broadcast_rounds")
      .update({ status })
      .eq("id", round.id);

    if (error) {
      notify(error.message, "error");
      return;
    }

    setRounds((current) =>
      current.map((item) =>
        item.id === round.id ? { ...item, status } : item
      )
    );

    notify(`${round.name} updated.`);
  }

  async function publishPairings() {
    if (!roundId || pairings.length === 0) return;

    setPublishing(true);
    setMessage("");

    let created = 0;
    let skipped = 0;

    for (const pairing of pairings) {
      if (!pairing.white || !pairing.black) {
        skipped++;
        continue;
      }

      if (pairing.broadcast) {
        skipped++;
        continue;
      }

      const { error } = await supabase.from("broadcast_games").insert({
        round_id: pairing.round_id,
        board_number: pairing.board_number,
        white_player: pairing.white.full_name,
        black_player: pairing.black.full_name,
        white_registration_id: pairing.white_registration_id,
        black_registration_id: pairing.black_registration_id,
        result: pairing.result || "*",
        status: "scheduled",
        is_published: true,
        current_fen:
          "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        pgn: "",
      });

      if (error) {
        notify(
          `Publishing stopped at board ${pairing.board_number}: ${error.message}`,
          "error"
        );
        setPublishing(false);
        await loadPairings(roundId);
        return;
      }

      created++;
    }

    await loadPairings(roundId);

    notify(
      `Publishing finished: ${created} games published, ${skipped} skipped.`
    );

    setPublishing(false);
  }

  const publishedCount = pairings.filter(
    (pairing) => pairing.broadcast?.is_published
  ).length;

  return (
    <main className="min-h-screen bg-[#080f1c] px-5 py-10 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Layers size={34} className="text-amber-400" />
            <div>
              <h1 className="text-3xl font-bold">Round Management</h1>
              <p className="text-sm text-slate-400">
                Manage pairings and publish tournament games
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              loadTournaments();
              if (tournamentId) loadRounds(tournamentId);
              if (roundId) loadPairings(roundId);
            }}
            className="flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2 hover:bg-slate-800"
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </header>

        {message && (
          <div
            className={`mb-6 flex items-center gap-2 rounded-lg border p-4 text-sm ${
              messageType === "error"
                ? "border-red-500/40 bg-red-500/10 text-red-300"
                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            {messageType === "error" ? (
              <AlertCircle size={18} />
            ) : (
              <CheckCircle2 size={18} />
            )}
            {message}
          </div>
        )}

        <section className="mb-6 grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-700 bg-[#101c2e] p-6">
            <label className="mb-2 block text-sm text-slate-300">
              Select tournament
            </label>
            <select
              value={tournamentId}
              onChange={(e) => setTournamentId(e.target.value)}
              className="w-full rounded-lg border border-slate-600 bg-[#080f1c] p-3 text-white"
            >
              <option value="">Choose tournament</option>
              {tournaments.map((tournament) => (
                <option key={tournament.id} value={tournament.id}>
                  {tournament.name}
                </option>
              ))}
            </select>
            {tournaments.length === 0 && (
              <p className="mt-3 text-sm text-slate-500">
                No tournaments found.
              </p>
            )}
          </div>

          <form
            onSubmit={createMultipleRounds}
            className="rounded-2xl border border-slate-700 bg-[#101c2e] p-6"
          >
            <h2 className="mb-2 text-lg font-bold">Create Multiple Rounds</h2>
            <p className="mb-4 text-sm text-slate-400">
              Create several rounds at once. New rounds are numbered after the
              last existing round.
            </p>
            <label className="mb-2 block text-sm text-slate-400">
              Number of rounds to create
            </label>
            <input
              type="number"
              min="1"
              max="30"
              required
              value={roundsToCreate}
              onChange={(e) => setRoundsToCreate(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-600 bg-[#080f1c] p-3"
            />
            <p className="mt-2 text-xs text-slate-500">
              You can create between 1 and 30 rounds in one operation.
            </p>
            <button
              type="submit"
              disabled={!tournamentId || saving || roundsToCreate < 1 || roundsToCreate > 30}
              className="mt-4 flex items-center gap-2 rounded-lg bg-amber-400 px-5 py-3 font-bold text-slate-950 disabled:opacity-50"
            >
              {saving ? <RefreshCw size={17} /> : <Plus size={17} />}
              {saving ? "Creating rounds..." : "Create Multiple Rounds"}
            </button>
          </form>
        </section>

        {tournamentId && (
          <section className="mb-6 rounded-2xl border border-slate-700 bg-[#101c2e] p-6">
            <h2 className="mb-4 text-xl font-bold">Tournament rounds</h2>

            {rounds.length === 0 ? (
              <p className="text-slate-400">No rounds created yet.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {rounds.map((round) => (
                  <button
                    key={round.id}
                    onClick={() => setRoundId(round.id)}
                    className={`rounded-xl border p-4 text-left transition ${
                      roundId === round.id
                        ? "border-amber-400 bg-amber-400/10"
                        : "border-slate-700 hover:bg-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {round.name || `Round ${round.round_number}`}
                      </span>
                      {roundId === round.id && (
                        <CheckCircle2 size={17} className="text-amber-400" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Round {round.round_number}
                    </p>
                    <select
                      value={round.status || "pending"}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        updateRoundStatus(round, e.target.value)
                      }
                      className="mt-3 w-full rounded-lg border border-slate-600 bg-[#080f1c] p-2 text-sm"
                    >
                      <option value="pending">Pending</option>
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                    </select>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {roundId && (
          <section className="rounded-2xl border border-slate-700 bg-[#101c2e] p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">Round pairings</h2>
                <p className="mt-1 text-sm text-slate-400">
                  {pairings.length} pairings · {publishedCount} published
                </p>
              </div>

              <button
                onClick={publishPairings}
                disabled={publishing || loading || pairings.length === 0}
                className="flex items-center gap-2 rounded-lg bg-amber-400 px-5 py-3 font-bold text-slate-950 disabled:opacity-50"
              >
                <Radio size={18} />
                {publishing ? "Publishing..." : "Publish to Broadcast"}
              </button>
            </div>

            {loading ? (
              <p className="text-slate-400">Loading pairings...</p>
            ) : pairings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center">
                <Users className="mx-auto mb-3 text-slate-500" size={30} />
                <p className="font-semibold">No pairings for this round</p>
                <p className="mt-1 text-sm text-slate-400">
                  Create pairings in tournament management first.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-700 text-slate-400">
                      <th className="p-3">Board</th>
                      <th className="p-3">White</th>
                      <th className="p-3">Black</th>
                      <th className="p-3">Result</th>
                      <th className="p-3">Broadcast</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pairings.map((pairing) => (
                      <tr
                        key={pairing.id}
                        className="border-b border-slate-800"
                      >
                        <td className="p-3 font-bold">
                          {pairing.board_number}
                        </td>
                        <td className="p-3">
                          <div className="font-semibold">
                            {pairing.white?.full_name || "Unknown player"}
                          </div>
                          <div className="text-xs text-slate-500">
                            {pairing.white?.fide_id || "No FIDE ID"}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold">
                            {pairing.black?.full_name || "Unknown player"}
                          </div>
                          <div className="text-xs text-slate-500">
                            {pairing.black?.fide_id || "No FIDE ID"}
                          </div>
                        </td>
                        <td className="p-3">
                          {pairing.result || "*"}
                        </td>
                        <td className="p-3">
                          {pairing.broadcast ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <CheckCircle2 size={15} />
                              Published
                            </span>
                          ) : (
                            <span className="text-slate-500">
                              Not published
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-5 flex items-center gap-2 text-xs text-slate-500">
              <Trophy size={15} />
              Existing broadcast games are skipped to avoid duplicate records.
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
