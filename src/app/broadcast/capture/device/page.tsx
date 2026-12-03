
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Smartphone,
  Radio,
  Wifi,
  WifiOff,
  RefreshCw,
  Monitor,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type Device = {
  id: string;
  tournament_id: string;
  device_name: string;
  device_fingerprint: string;
  status: string;
  last_seen_at: string | null;
};

type Assignment = {
  id: string;
  device_id: string;
  game_id: string;
  tournament_id: string;
};

type Game = {
  id: string;
  round_id: string;
  board_number: number;
  white_player: string | null;
  black_player: string | null;
  status: string;
};

type Round = {
  id: string;
  round_number: number;
  name: string | null;
};

type Tournament = {
  id: string;
  name: string;
};

export default function AssignedDevicePage() {
  const [fingerprint, setFingerprint] = useState("");
  const [devices, setDevices] = useState<Device[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [tournament, setTournament] = useState<Tournament | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const selectedDevice = devices.find(
    (device) => device.id === selectedDeviceId
  );

  useEffect(() => {
    let saved = localStorage.getItem("kanviont_broadcast_device");

    if (!saved) {
      saved = crypto.randomUUID();
      localStorage.setItem("kanviont_broadcast_device", saved);
    }

    setFingerprint(saved);
  }, []);

  const loadDevice = useCallback(async () => {
    if (!fingerprint) return;

    setError("");

    const { data: userData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !userData.user) {
      setError("Sign in using the organiser account that registered this device.");
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const { data: deviceData, error: deviceError } = await supabase
      .from("broadcast_devices")
      .select(
        "id, tournament_id, device_name, device_fingerprint, status, last_seen_at"
      )
      .eq("device_fingerprint", fingerprint);

    if (deviceError) {
      setError(deviceError.message);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const availableDevices = deviceData || [];
    setDevices(availableDevices);

    if (!availableDevices.length) {
      setSelectedDeviceId("");
      setAssignment(null);
      setGame(null);
      setRound(null);
      setTournament(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const activeDevice =
      availableDevices.find((device) => device.id === selectedDeviceId) ||
      availableDevices[0];

    setSelectedDeviceId(activeDevice.id);

    const { data: assignmentData, error: assignmentError } =
      await supabase
        .from("broadcast_device_assignments")
        .select("id, device_id, game_id, tournament_id")
        .eq("device_id", activeDevice.id)
        .eq("is_active", true)
        .maybeSingle();

    if (assignmentError) {
      setError(assignmentError.message);
      setAssignment(null);
      setGame(null);
      setRound(null);
      setTournament(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    if (!assignmentData) {
      setAssignment(null);
      setGame(null);
      setRound(null);
      setTournament(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setAssignment(assignmentData);

    const [gameResult, tournamentResult] = await Promise.all([
      supabase
        .from("broadcast_games")
        .select(
          "id, round_id, board_number, white_player, black_player, status"
        )
        .eq("id", assignmentData.game_id)
        .single(),

      supabase
        .from("tournaments")
        .select("id, name")
        .eq("id", assignmentData.tournament_id)
        .single(),
    ]);

    if (gameResult.error) {
      setError(gameResult.error.message);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    if (tournamentResult.error) {
      setError(tournamentResult.error.message);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setGame(gameResult.data);
    setTournament(tournamentResult.data);

    const { data: roundData, error: roundError } = await supabase
      .from("broadcast_rounds")
      .select("id, round_number, name")
      .eq("id", gameResult.data.round_id)
      .single();

    if (roundError) {
      setError(roundError.message);
      setRound(null);
    } else {
      setRound(roundData);
    }

    setLoading(false);
    setRefreshing(false);
  }, [fingerprint, selectedDeviceId]);

  useEffect(() => {
    if (fingerprint) {
      loadDevice();
    }
  }, [fingerprint, loadDevice]);

  // Update the device's heartbeat while this page is open.
  useEffect(() => {
    if (!selectedDeviceId) return;

    const updateHeartbeat = async () => {
      await supabase
        .from("broadcast_devices")
        .update({
          status: "online",
          last_seen_at: new Date().toISOString(),
        })
        .eq("id", selectedDeviceId);
    };

    updateHeartbeat();

    const interval = setInterval(updateHeartbeat, 30000);

    return () => clearInterval(interval);
  }, [selectedDeviceId]);

  async function refresh() {
    setRefreshing(true);
    await loadDevice();
  }

  async function markOffline() {
    if (!selectedDeviceId) return;

    await supabase
      .from("broadcast_devices")
      .update({
        status: "offline",
        last_seen_at: new Date().toISOString(),
      })
      .eq("id", selectedDeviceId);
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#080d19] text-white grid place-items-center p-6">
        <div className="text-center">
          <RefreshCw className="animate-spin mx-auto mb-4 text-blue-400" size={30} />
          <p>Connecting to Kanviont Broadcasting...</p>
        </div>
      </main>
    );
  }

  const online =
    selectedDevice?.last_seen_at &&
    Date.now() - new Date(selectedDevice.last_seen_at).getTime() < 90000;

  return (
    <main className="min-h-screen bg-[#080d19] text-white">
      <div className="max-w-3xl mx-auto px-5 py-10">

        <div className="flex items-center gap-3 mb-8">
          <div className="rounded-xl bg-blue-600/15 p-3">
            <Radio className="text-blue-400" size={25} />
          </div>
          <div>
            <p className="text-sm text-blue-400 font-semibold">
              KANVIONT CHESS
            </p>
            <h1 className="text-2xl font-bold">
              Broadcasting Device
            </h1>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 mb-6 flex gap-3 text-red-300">
            <AlertCircle size={20} className="shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {devices.length > 1 && (
          <div className="mb-6">
            <label className="block text-sm text-slate-400 mb-2">
              Choose this device's tournament registration
            </label>
            <select
              value={selectedDeviceId}
              onChange={(event) => setSelectedDeviceId(event.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#101a2b] p-4"
            >
              {devices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.device_name}
                </option>
              ))}
            </select>
          </div>
        )}

        {devices.length === 0 ? (
          <section className="rounded-2xl border border-slate-800 bg-[#101a2b] p-8 text-center">
            <Smartphone size={42} className="mx-auto text-slate-500 mb-4" />
            <h2 className="text-xl font-bold mb-2">
              This phone is not registered
            </h2>
            <p className="text-slate-400 mb-6">
              Register this phone in the organiser's Device Management page first.
            </p>
            <Link
              href="/tournaments/manage/devices"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold"
            >
              Register device <ArrowRight size={17} />
            </Link>
          </section>
        ) : !assignment || !game || !tournament ? (
          <section className="rounded-2xl border border-amber-500/20 bg-[#101a2b] p-8 text-center">
            <Monitor size={42} className="mx-auto text-amber-400 mb-4" />
            <h2 className="text-xl font-bold mb-2">
              No board assigned
            </h2>
            <p className="text-slate-400 mb-6">
              This device is registered, but the organiser has not assigned it to a board yet.
            </p>
            <button
              onClick={refresh}
              disabled={refreshing}
              className="rounded-xl bg-blue-600 px-5 py-3 font-semibold disabled:opacity-50"
            >
              {refreshing ? "Checking..." : "Check assignment"}
            </button>
          </section>
        ) : (
          <>
            <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 mb-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="text-emerald-400" size={22} />
                  <div>
                    <p className="font-semibold">Board assigned successfully</p>
                    <p className="text-sm text-slate-400">
                      Your device is linked to this game.
                    </p>
                  </div>
                </div>
                <span className="flex items-center gap-2 text-emerald-400 text-sm">
                  {online ? <Wifi size={16} /> : <WifiOff size={16} />}
                  {online ? "Online" : "Checking"}
                </span>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-[#101a2b] p-6 mb-6">
              <p className="text-sm text-blue-400 font-semibold mb-2">
                ASSIGNED TO
              </p>

              <h2 className="text-2xl font-bold mb-5">
                {tournament.name}
              </h2>

              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="rounded-xl bg-[#080d19] p-4">
                  <p className="text-sm text-slate-400">Round</p>
                  <p className="text-2xl font-bold mt-1">
                    {round?.round_number ?? "—"}
                  </p>
                </div>
                <div className="rounded-xl bg-[#080d19] p-4">
                  <p className="text-sm text-slate-400">Board</p>
                  <p className="text-2xl font-bold mt-1">
                    {game.board_number}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl bg-[#080d19] p-4">
                  <p className="text-xs text-slate-500 mb-1">WHITE</p>
                  <p className="font-semibold">
                    {game.white_player || "White player"}
                  </p>
                </div>
                <div className="rounded-xl bg-[#080d19] p-4">
                  <p className="text-xs text-slate-500 mb-1">BLACK</p>
                  <p className="font-semibold">
                    {game.black_player || "Black player"}
                  </p>
                </div>
              </div>

              <div className="mt-5 text-sm text-slate-400">
                Device: {selectedDevice?.device_name}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-[#101a2b] p-6">
              <h3 className="font-bold text-lg mb-2">
                Ready to capture?
              </h3>
              <p className="text-sm text-slate-400 mb-5">
                The capture page will use this device and assigned game.
                Confirm the board before starting.
              </p>

              <Link
                href={`/broadcast/capture?game=${game.id}&device=${selectedDeviceId}`}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 p-4 font-bold"
              >
                Open assigned board capture
                <ArrowRight size={19} />
              </Link>
            </section>
          </>
        )}

        <button
          onClick={refresh}
          disabled={refreshing}
          className="w-full mt-6 flex items-center justify-center gap-2 rounded-xl border border-slate-700 p-3 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} />
          Refresh assignment
        </button>

        <p className="text-center text-xs text-slate-600 mt-8">
          Kanviont Chess Broadcasting · Device connection
        </p>
      </div>
    </main>
  );
}
