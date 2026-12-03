
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Tournament = {
  id: string;
  name: string;
};

type Registration = {
  id: string;
  player_id: string;
  section: string;
  rating: number;
  player?: {
    full_name: string;
  };
};

type Withdrawal = {
  id: string;
  registration_id: string;
  withdrawal_round: number;
  reason: string | null;
};

export default function WithdrawalsPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentId, setTournamentId] = useState("");
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [round, setRound] = useState("1");
  const [playerId, setPlayerId] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadTournaments();
  }, []);

  async function loadTournaments() {
    const { data, error } = await supabase
      .from("tournaments")
      .select("id,name")
      .order("name");

    if (error) {
      setMessage(error.message);
      return;
    }

    setTournaments(data || []);
  }

  async function loadTournament(id: string) {
    setTournamentId(id);
    setRegistrations([]);
    setWithdrawals([]);
    setPlayerId("");
    setMessage("");

    if (!id) return;

    setLoading(true);

    try {
      const { data: registrationData, error: registrationError } =
        await supabase
          .from("tournament_registrations")
          .select("id,player_id,section,rating")
          .eq("tournament_id", id);

      if (registrationError) throw registrationError;

      const registrationRows = registrationData || [];
      const playerIds = [
        ...new Set(registrationRows.map((r) => r.player_id)),
      ];

      const { data: players, error: playersError } = await supabase
        .from("chess_players")
        .select("id,full_name")
        .in("id", playerIds);

      if (playersError) throw playersError;

      const playerMap = new Map(
        (players || []).map((p) => [p.id, p.full_name])
      );

      setRegistrations(
        registrationRows.map((r) => ({
          ...r,
          player: {
            full_name: playerMap.get(r.player_id) || "Unknown player",
          },
        }))
      );

      const { data: withdrawalData, error: withdrawalError } =
        await supabase
          .from("tournament_withdrawals")
          .select("id,registration_id,withdrawal_round,reason")
          .eq("tournament_id", id)
          .order("withdrawal_round");

      if (withdrawalError) throw withdrawalError;

      setWithdrawals(withdrawalData || []);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not load tournament."
      );
    } finally {
      setLoading(false);
    }
  }

  async function withdrawPlayer() {
    if (!tournamentId || !playerId || !round) {
      setMessage("Select a tournament, player and withdrawal round.");
      return;
    }

    const withdrawalRound = Number(round);

    if (!Number.isInteger(withdrawalRound) || withdrawalRound < 1) {
      setMessage("Enter a valid round number.");
      return;
    }

    setLoading(true);
    setMessage("");

    const { data: userData } = await supabase.auth.getUser();

    const { error } = await supabase
      .from("tournament_withdrawals")
      .insert({
        tournament_id: tournamentId,
        registration_id: playerId,
        withdrawal_round: withdrawalRound,
        reason: reason.trim() || null,
        created_by: userData.user?.id || null,
      });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Player withdrawal recorded.");
      setPlayerId("");
      setReason("");
      await loadTournament(tournamentId);
    }

    setLoading(false);
  }

  async function reinstatePlayer(withdrawal: Withdrawal) {
    if (!window.confirm("Reinstate this player in the tournament?")) return;

    setLoading(true);

    const { error } = await supabase
      .from("tournament_withdrawals")
      .delete()
      .eq("id", withdrawal.id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Withdrawal record removed. Player reinstated.");
      await loadTournament(tournamentId);
    }

    setLoading(false);
  }

  const withdrawnIds = new Set(
    withdrawals.map((w) => w.registration_id)
  );

  const activePlayers = registrations.filter(
    (r) => !withdrawnIds.has(r.id)
  );

  function playerName(registrationId: string) {
    return (
      registrations.find((r) => r.id === registrationId)?.player
        ?.full_name || "Unknown player"
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6 text-white">
      <header>
        <h1 className="text-3xl font-bold">Player Withdrawals</h1>
        <p className="mt-2 text-gray-400">
          Manage tournament withdrawals and reinstatements.
        </p>
      </header>

      <section className="space-y-4 rounded-xl border border-gray-700 bg-gray-900 p-5">
        <div>
          <label className="mb-2 block text-sm">Tournament</label>
          <select
            value={tournamentId}
            onChange={(e) => loadTournament(e.target.value)}
            className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
          >
            <option value="">Select tournament</option>
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        {tournamentId && (
          <>
            <div>
              <label className="mb-2 block text-sm">Player</label>
              <select
                value={playerId}
                onChange={(e) => setPlayerId(e.target.value)}
                className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
              >
                <option value="">Select player</option>
                {activePlayers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.player?.full_name} — {r.section} — {r.rating}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm">
                Withdrawal from round
              </label>
              <input
                type="number"
                min="1"
                value={round}
                onChange={(e) => setRound(e.target.value)}
                className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm">
                Reason (optional)
              </label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for withdrawal"
                className="w-full rounded-lg border border-gray-600 bg-gray-800 p-3"
              />
            </div>

            <button
              onClick={withdrawPlayer}
              disabled={loading || !playerId}
              className="w-full rounded-lg bg-red-600 p-3 font-semibold hover:bg-red-500 disabled:opacity-50"
            >
              Record withdrawal
            </button>
          </>
        )}

        {message && (
          <p className="rounded-lg bg-gray-800 p-3 text-sm">{message}</p>
        )}
      </section>

      {tournamentId && (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Registered players</p>
              <p className="text-2xl font-bold">{registrations.length}</p>
            </div>
            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Active players</p>
              <p className="text-2xl font-bold">{activePlayers.length}</p>
            </div>
            <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Withdrawn</p>
              <p className="text-2xl font-bold">{withdrawals.length}</p>
            </div>
          </section>

          <section className="rounded-xl border border-gray-700 bg-gray-900 p-5">
            <h2 className="mb-4 text-xl font-bold">Withdrawal history</h2>

            {withdrawals.length === 0 ? (
              <p className="text-gray-400">No withdrawals recorded.</p>
            ) : (
              <div className="space-y-3">
                {withdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-800 p-4"
                  >
                    <div>
                      <p className="font-semibold">
                        {playerName(w.registration_id)}
                      </p>
                      <p className="text-sm text-gray-400">
                        Withdraws from Round {w.withdrawal_round}
                      </p>
                      {w.reason && (
                        <p className="mt-1 text-sm text-gray-400">
                          {w.reason}
                        </p>
                      )}
                    </div>

                    <button
                      onClick={() => reinstatePlayer(w)}
                      disabled={loading}
                      className="rounded-lg border border-gray-600 px-4 py-2 hover:bg-gray-700 disabled:opacity-50"
                    >
                      Reinstate
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
