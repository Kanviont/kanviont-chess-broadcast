
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Smartphone,
  RefreshCw,
  Plus,
  Radio,
  Wifi,
  WifiOff,
  Monitor,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Link2,
  Unlink,
  ExternalLink,
  Video,
  Activity,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type Tournament = {
  id: string;
  name: string;
};

type Device = {
  id: string;
  tournament_id: string;
  device_name: string;
  device_fingerprint: string;
  device_type: string;
  status: string;
  last_seen_at: string | null;
  created_at: string;
};

type Round = {
  id: string;
  round_number: number;
};

type Game = {
  id: string;
  round_id: string;
  board_number: number;
  white_player: string | null;
  black_player: string | null;
  status: string;
};

type Assignment = {
  id: string;
  device_id: string;
  game_id: string;
  is_active: boolean;
};

type Capture = {
  id: string;
  game_id: string;
  device_id: string | null;
  status: string;
  capture_mode: string;
  device_label: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
};

export default function DeviceManagementPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentId, setTournamentId] = useState("");

  const [devices, setDevices] = useState<Device[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [captures, setCaptures] = useState<Capture[]>([]);

  const [deviceName, setDeviceName] = useState("Broadcasting Phone");
  const [selectedDevice, setSelectedDevice] = useState("");
  const [selectedGame, setSelectedGame] = useState("");

  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [fingerprint, setFingerprint] = useState("");

  // Create or retrieve this browser's device identity.
  useEffect(() => {
    try {
      let saved = localStorage.getItem("kanviont_broadcast_device");

      if (!saved) {
        saved = crypto.randomUUID();
        localStorage.setItem("kanviont_broadcast_device", saved);
      }

      setFingerprint(saved);
    } catch {
      setError("Could not create a device identity in this browser.");
    }
  }, []);

  const loadTournaments = useCallback(async () => {
    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      setError("Please sign in before managing broadcasting devices.");
      setLoading(false);
      return;
    }

    const { data, error: queryError } = await supabase
      .from("tournaments")
      .select("id, name")
      .order("created_at", { ascending: false });

    if (queryError) {
      setError(queryError.message);
      setLoading(false);
      return;
    }

    const loaded = data || [];
    setTournaments(loaded);

    if (loaded.length > 0 && !tournamentId) {
      setTournamentId(loaded[0].id);
    }

    if (loaded.length === 0) {
      setDevices([]);
      setRounds([]);
      setGames([]);
      setAssignments([]);
      setCaptures([]);
    }

    setLoading(false);
  }, [tournamentId]);

  const loadTournamentData = useCallback(async () => {
    if (!tournamentId) {
      setDevices([]);
      setRounds([]);
      setGames([]);
      setAssignments([]);
      setCaptures([]);
      return;
    }

    setError("");

    const [
      devicesResult,
      roundsResult,
      assignmentsResult,
    ] = await Promise.all([
      supabase
        .from("broadcast_devices")
        .select(
          "id, tournament_id, device_name, device_fingerprint, device_type, status, last_seen_at, created_at"
        )
        .eq("tournament_id", tournamentId)
        .order("created_at", { ascending: false }),

      supabase
        .from("broadcast_rounds")
        .select("id, round_number")
        .eq("tournament_id", tournamentId)
        .order("round_number"),

      supabase
        .from("broadcast_device_assignments")
        .select("id, device_id, game_id, is_active")
        .eq("tournament_id", tournamentId)
        .eq("is_active", true),
    ]);

    if (devicesResult.error) {
      setError(devicesResult.error.message);
      return;
    }

    if (roundsResult.error) {
      setError(roundsResult.error.message);
      return;
    }

    if (assignmentsResult.error) {
      setError(assignmentsResult.error.message);
      return;
    }

    const loadedDevices = devicesResult.data || [];
    const loadedRounds = roundsResult.data || [];
    const loadedAssignments = assignmentsResult.data || [];

    setDevices(loadedDevices);
    setRounds(loadedRounds);
    setAssignments(loadedAssignments);

    if (loadedRounds.length === 0) {
      setGames([]);
      setCaptures([]);
      return;
    }

    const roundIds = loadedRounds.map((round) => round.id);

    const { data: gameData, error: gameError } = await supabase
      .from("broadcast_games")
      .select(
        "id, round_id, board_number, white_player, black_player, status"
      )
      .in("round_id", roundIds)
      .order("board_number");

    if (gameError) {
      setError(gameError.message);
      return;
    }

    const loadedGames = gameData || [];
    setGames(loadedGames);

    if (loadedGames.length === 0) {
      setCaptures([]);
      return;
    }

    const { data: captureData, error: captureError } = await supabase
      .from("broadcast_captures")
      .select(
        "id, game_id, device_id, status, capture_mode, device_label, started_at, ended_at, created_at"
      )
      .in(
        "game_id",
        loadedGames.map((game) => game.id)
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (captureError) {
      setError(captureError.message);
      return;
    }

    setCaptures(captureData || []);
  }, [tournamentId]);

  useEffect(() => {
    loadTournaments();
  }, [loadTournaments]);

  useEffect(() => {
    if (tournamentId) {
      loadTournamentData();
    }
  }, [tournamentId, loadTournamentData]);

  // Automatic dashboard refresh.
  useEffect(() => {
    if (!tournamentId) return;

    const interval = window.setInterval(() => {
      loadTournamentData();
    }, 15000);

    return () => window.clearInterval(interval);
  }, [tournamentId, loadTournamentData]);

  // Update device presence while this page is open.
  useEffect(() => {
    if (!fingerprint || !tournamentId) return;

    let cancelled = false;

    const heartbeat = async () => {
      if (cancelled) return;

      await supabase
        .from("broadcast_devices")
        .update({
          status: "online",
          last_seen_at: new Date().toISOString(),
        })
        .eq("tournament_id", tournamentId)
        .eq("device_fingerprint", fingerprint);
    };

    heartbeat();

    const interval = window.setInterval(heartbeat, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [fingerprint, tournamentId]);

  async function refreshDashboard() {
    setRefreshing(true);
    await loadTournamentData();
    setRefreshing(false);
  }

  async function registerDevice() {
    if (!tournamentId || !fingerprint) {
      setError("Select a tournament and wait for device identification.");
      return;
    }

    setWorking(true);
    setError("");
    setMessage("");

    try {
      const { data: userData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !userData.user) {
        throw new Error("Please sign in before registering a device.");
      }

      const { data, error: saveError } = await supabase
        .from("broadcast_devices")
        .upsert(
          {
            tournament_id: tournamentId,
            device_name: deviceName.trim() || "Broadcasting Phone",
            device_fingerprint: fingerprint,
            device_type: "phone",
            status: "online",
            registered_by: userData.user.id,
            last_seen_at: new Date().toISOString(),
          },
          {
            onConflict: "tournament_id,device_fingerprint",
          }
        )
        .select("id")
        .single();

      if (saveError) throw new Error(saveError.message);

      setSelectedDevice(data.id);
      setMessage("Device registered successfully.");
      await loadTournamentData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not register device."
      );
    } finally {
      setWorking(false);
    }
  }

  async function assignDevice() {
    if (!selectedDevice || !selectedGame || !tournamentId) {
      setError("Select a device and a board first.");
      return;
    }

    setWorking(true);
    setError("");
    setMessage("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        throw new Error("Your login session has expired. Please sign in.");
      }

      // Release previous assignments for this device or game.
      const { error: releaseError } = await supabase
        .from("broadcast_device_assignments")
        .update({
          is_active: false,
          released_at: new Date().toISOString(),
        })
        .eq("tournament_id", tournamentId)
        .eq("is_active", true)
        .or(
          `device_id.eq.${selectedDevice},game_id.eq.${selectedGame}`
        );

      if (releaseError) throw new Error(releaseError.message);

      const { error: insertError } = await supabase
        .from("broadcast_device_assignments")
        .insert({
          tournament_id: tournamentId,
          device_id: selectedDevice,
          game_id: selectedGame,
          assigned_by: authData.user.id,
          is_active: true,
        });

      if (insertError) throw new Error(insertError.message);

      setMessage("Device successfully assigned to the board.");
      await loadTournamentData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not assign this device."
      );
    } finally {
      setWorking(false);
    }
  }

  async function releaseAssignment(assignmentId: string) {
    setWorking(true);
    setError("");
    setMessage("");

    try {
      const { error: updateError } = await supabase
        .from("broadcast_device_assignments")
        .update({
          is_active: false,
          released_at: new Date().toISOString(),
        })
        .eq("id", assignmentId);

      if (updateError) throw new Error(updateError.message);

      setMessage("Board assignment released.");
      await loadTournamentData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not release assignment."
      );
    } finally {
      setWorking(false);
    }
  }

  function getDeviceStatus(device: Device) {
    if (!device.last_seen_at) return false;

    const lastSeen = new Date(device.last_seen_at).getTime();

    return (
      Number.isFinite(lastSeen) &&
      Date.now() - lastSeen < 90000
    );
  }

  function getAssignment(deviceId: string) {
    return assignments.find(
      (assignment) => assignment.device_id === deviceId
    );
  }

  function getGame(gameId: string) {
    return games.find((game) => game.id === gameId);
  }

  function getRound(roundId: string) {
    return rounds.find((round) => round.id === roundId);
  }

  function getLatestCapture(deviceId: string) {
    return captures.find(
      (capture) => capture.device_id === deviceId
    );
  }

  function getCaptureStatus(deviceId: string) {
    const capture = getLatestCapture(deviceId);

    if (!capture) return "No capture";

    return capture.status || "Unknown";
  }

  function isCapturing(deviceId: string) {
    const status = getCaptureStatus(deviceId).toLowerCase();

    return ["recording", "active", "processing"].includes(status);
  }

  function openCapture(device: Device) {
    const assignment = getAssignment(device.id);

    if (!assignment) {
      setError("Assign this device to a board before opening capture.");
      return;
    }

    const captureUrl =
      `${window.location.origin}/broadcast/capture` +
      `?device=${encodeURIComponent(device.id)}` +
      `&game=${encodeURIComponent(assignment.game_id)}`;

    window.open(captureUrl, "_blank", "noopener,noreferrer");
  }

  const activeDevices = devices.filter(getDeviceStatus).length;
  const assignedDevices = assignments.length;
  const recordingDevices = devices.filter(
    (device) => isCapturing(device.id)
  ).length;

  const idleDevices = devices.length - recordingDevices;

  const captureSessions = captures.length;

  if (loading) {
    return (
      <main className="min-h-screen bg-[#080d19] p-8 text-white">
        Loading device management...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080d19] text-white">
      <div className="mx-auto max-w-7xl px-5 py-10">
        <Link
          href="/tournaments/manage"
          className="mb-8 inline-flex items-center gap-2 text-slate-400 hover:text-white"
        >
          <ArrowLeft size={17} />
          Back to organiser dashboard
        </Link>

        <header className="mb-8 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2 text-blue-400">
              <Radio size={18} />
              <span className="text-sm font-semibold uppercase tracking-wider">
                Kanviont Broadcasting
              </span>
            </div>

            <h1 className="text-3xl font-bold md:text-4xl">
              Broadcast Control Centre
            </h1>

            <p className="mt-2 text-slate-400">
              Monitor devices, assigned boards and capture sessions.
            </p>
          </div>

          <button
            onClick={refreshDashboard}
            disabled={refreshing || !tournamentId}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-3 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={refreshing ? "animate-spin" : ""}
            />
            {refreshing ? "Refreshing..." : "Refresh dashboard"}
          </button>
        </header>

        {error && (
          <div className="mb-5 flex gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">
            <AlertCircle size={19} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {message && (
          <div className="mb-5 flex gap-2 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-green-300">
            <CheckCircle2 size={19} className="shrink-0" />
            <span>{message}</span>
          </div>
        )}

        <section className="mb-7 rounded-2xl border border-blue-500/20 bg-blue-500/10 p-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="text-blue-400" />
            <div>
              <p className="font-semibold">Unlimited early access</p>
              <p className="text-sm text-slate-300">
                No device or board limits during early access. Package
                restrictions are planned for February 2027.
              </p>
            </div>
          </div>
        </section>

        <section className="mb-8">
          <label className="mb-2 block text-sm text-slate-400">
            Select tournament
          </label>

          <select
            value={tournamentId}
            onChange={(event) => {
              setTournamentId(event.target.value);
              setSelectedDevice("");
              setSelectedGame("");
            }}
            className="w-full rounded-xl border border-slate-700 bg-[#111b2d] p-4 text-white md:max-w-xl"
          >
            <option value="">Select a tournament</option>
            {tournaments.map((tournament) => (
              <option key={tournament.id} value={tournament.id}>
                {tournament.name}
              </option>
            ))}
          </select>
        </section>

        {/* Main statistics */}
        <section className="mb-9 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            {
              label: "Registered devices",
              value: devices.length,
              icon: Smartphone,
            },
            {
              label: "Currently online",
              value: activeDevices,
              icon: Wifi,
            },
            {
              label: "Assigned boards",
              value: assignedDevices,
              icon: Monitor,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-slate-800 bg-[#101a2b] p-5"
            >
              <stat.icon className="mb-4 text-blue-400" size={23} />
              <p className="text-3xl font-bold">{stat.value}</p>
              <p className="mt-1 text-sm text-slate-400">{stat.label}</p>
            </div>
          ))}
        </section>

        {/* Broadcast monitoring */}
        <section className="mb-10">
          <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold">
                Live device monitoring
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Overview of connected devices and their latest capture sessions.
              </p>
            </div>

            <span className="flex items-center gap-2 text-xs text-emerald-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Refreshes every 15 seconds
            </span>
          </div>

          <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-5">
              <Video className="mb-3 text-emerald-400" size={23} />
              <p className="text-3xl font-bold">{recordingDevices}</p>
              <p className="mt-1 text-sm text-slate-400">
                Devices with active capture status
              </p>
            </div>

            <div className="rounded-2xl border border-slate-700 bg-[#101a2b] p-5">
              <Monitor className="mb-3 text-blue-400" size={23} />
              <p className="text-3xl font-bold">{idleDevices}</p>
              <p className="mt-1 text-sm text-slate-400">
                Devices without active capture status
              </p>
            </div>

            <div className="rounded-2xl border border-slate-700 bg-[#101a2b] p-5">
              <Activity className="mb-3 text-purple-400" size={23} />
              <p className="text-3xl font-bold">{captureSessions}</p>
              <p className="mt-1 text-sm text-slate-400">
                Recent capture sessions
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-800">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-[#101a2b] text-slate-400">
                <tr>
                  <th className="p-4">Board</th>
                  <th className="p-4">Device</th>
                  <th className="p-4">Connection</th>
                  <th className="p-4">Capture status</th>
                  <th className="p-4">Latest activity</th>
                  <th className="p-4">Action</th>
                </tr>
              </thead>

              <tbody>
                {assignments.map((assignment) => {
                  const device = devices.find(
                    (item) => item.id === assignment.device_id
                  );

                  const game = getGame(assignment.game_id);
                  const round = game
                    ? getRound(game.round_id)
                    : null;

                  const capture = device
                    ? getLatestCapture(device.id)
                    : undefined;

                  const online = device
                    ? getDeviceStatus(device)
                    : false;

                  const recording = device
                    ? isCapturing(device.id)
                    : false;

                  return (
                    <tr
                      key={assignment.id}
                      className="border-t border-slate-800"
                    >
                      <td className="p-4 font-semibold">
                        {game
                          ? `R${round?.round_number ?? "?"} · B${game.board_number}`
                          : "Unknown board"}
                      </td>

                      <td className="p-4">
                        {device?.device_name || "Unknown device"}
                      </td>

                      <td className="p-4">
                        <span
                          className={
                            online
                              ? "text-emerald-400"
                              : "text-red-400"
                          }
                        >
                          {online ? "Online" : "Offline"}
                        </span>
                      </td>

                      <td className="p-4">
                        <span
                          className={
                            recording
                              ? "text-emerald-400"
                              : "text-slate-400"
                          }
                        >
                          {device
                            ? getCaptureStatus(device.id)
                            : "Unknown"}
                        </span>
                      </td>

                      <td className="p-4 text-slate-400">
                        {capture
                          ? new Date(capture.created_at).toLocaleString()
                          : "No capture yet"}
                      </td>

                      <td className="p-4">
                        {device && (
                          <button
                            onClick={() => openCapture(device)}
                            className="text-emerald-400 hover:text-emerald-300"
                          >
                            Open capture
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {assignments.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-8 text-center text-slate-500"
                    >
                      Assign phones to boards to begin monitoring.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Registration and assignment */}
        <div className="mb-10 grid grid-cols-1 gap-7 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-800 bg-[#101a2b] p-6">
            <div className="mb-5 flex items-center gap-3">
              <Smartphone className="text-blue-400" size={22} />
              <h2 className="text-xl font-bold">Register this phone</h2>
            </div>

            <p className="mb-5 text-sm text-slate-400">
              Open this page on each phone you want to use. Each browser gets
              its own device identity.
            </p>

            <label className="mb-2 block text-sm text-slate-400">
              Device name
            </label>

            <input
              value={deviceName}
              onChange={(event) => setDeviceName(event.target.value)}
              placeholder="e.g. Board 1 Camera"
              className="mb-4 w-full rounded-xl border border-slate-700 bg-[#080d19] p-3 text-white"
            />

            <button
              onClick={registerDevice}
              disabled={working || !tournamentId || !fingerprint}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 p-3 font-semibold hover:bg-blue-500 disabled:opacity-50"
            >
              <Plus size={18} />
              {working ? "Registering..." : "Register this device"}
            </button>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-[#101a2b] p-6">
            <div className="mb-5 flex items-center gap-3">
              <Link2 className="text-blue-400" size={22} />
              <h2 className="text-xl font-bold">Assign a board</h2>
            </div>

            <label className="mb-2 block text-sm text-slate-400">
              Broadcasting device
            </label>

            <select
              value={selectedDevice}
              onChange={(event) => setSelectedDevice(event.target.value)}
              className="mb-4 w-full rounded-xl border border-slate-700 bg-[#080d19] p-3 text-white"
            >
              <option value="">Choose a device</option>
              {devices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.device_name}
                </option>
              ))}
            </select>

            <label className="mb-2 block text-sm text-slate-400">
              Tournament board
            </label>

            <select
              value={selectedGame}
              onChange={(event) => setSelectedGame(event.target.value)}
              className="mb-4 w-full rounded-xl border border-slate-700 bg-[#080d19] p-3 text-white"
            >
              <option value="">Choose a board</option>
              {games.map((game) => {
                const round = getRound(game.round_id);

                return (
                  <option key={game.id} value={game.id}>
                    Round {round?.round_number ?? "?"} — Board{" "}
                    {game.board_number}
                  </option>
                );
              })}
            </select>

            <button
              onClick={assignDevice}
              disabled={working || !selectedDevice || !selectedGame}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 p-3 font-semibold hover:bg-emerald-500 disabled:opacity-50"
            >
              <Link2 size={18} />
              Assign device to board
            </button>
          </section>
        </div>

        {/* Registered devices */}
        <section className="mb-10">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold">Registered devices</h2>
            <span className="text-sm text-slate-400">
              {devices.length} devices
            </span>
          </div>

          {devices.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center">
              <Smartphone
                size={35}
                className="mx-auto mb-4 text-slate-500"
              />
              <p className="font-semibold">No devices registered yet</p>
              <p className="mt-2 text-sm text-slate-400">
                Register the first phone using the form above.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {devices.map((device) => {
                const online = getDeviceStatus(device);
                const assignment = getAssignment(device.id);
                const game = assignment
                  ? getGame(assignment.game_id)
                  : null;
                const round = game
                  ? getRound(game.round_id)
                  : null;

                const capture = getLatestCapture(device.id);

                return (
                  <article
                    key={device.id}
                    className="rounded-2xl border border-slate-800 bg-[#101a2b] p-5"
                  >
                    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                      <div className="flex items-center gap-4">
                        <div className="rounded-xl bg-slate-800 p-3">
                          <Smartphone size={23} />
                        </div>

                        <div>
                          <h3 className="font-semibold">
                            {device.device_name}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500">
                            {device.device_type} · {device.id.slice(0, 8)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs ${
                            online
                              ? "bg-emerald-500/10 text-emerald-400"
                              : "bg-slate-700 text-slate-400"
                          }`}
                        >
                          {online ? <Wifi size={14} /> : <WifiOff size={14} />}
                          {online ? "Online" : "Offline"}
                        </span>

                        {game ? (
                          <span className="text-sm text-blue-300">
                            Round {round?.round_number ?? "?"} · Board{" "}
                            {game.board_number}
                          </span>
                        ) : (
                          <span className="text-sm text-slate-500">
                            Not assigned
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 text-sm text-slate-400">
                      Latest capture: {capture?.status || "No capture yet"}
                    </div>

                    <div className="mt-5 flex flex-wrap gap-3">
                      {assignment && (
                        <>
                          <button
                            onClick={() => openCapture(device)}
                            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold hover:bg-emerald-500"
                          >
                            <ExternalLink size={16} />
                            Open capture page
                          </button>

                          <button
                            onClick={() =>
                              releaseAssignment(assignment.id)
                            }
                            disabled={working}
                            className="flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-3 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                          >
                            <Unlink size={16} />
                            Release board
                          </button>
                        </>
                      )}

                      {!assignment && (
                        <span className="text-sm text-slate-500">
                          Assign a board to enable capture.
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Active assignments */}
        <section>
          <h2 className="mb-5 text-xl font-bold">
            Active board assignments
          </h2>

          {assignments.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#101a2b] p-8 text-center text-slate-400">
              No boards have been assigned to devices yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-800">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#101a2b] text-slate-400">
                  <tr>
                    <th className="p-4">Device</th>
                    <th className="p-4">Round</th>
                    <th className="p-4">Board</th>
                    <th className="p-4">Game status</th>
                    <th className="p-4">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {assignments.map((assignment) => {
                    const device = devices.find(
                      (item) => item.id === assignment.device_id
                    );

                    const game = getGame(assignment.game_id);
                    const round = game
                      ? getRound(game.round_id)
                      : null;

                    return (
                      <tr
                        key={assignment.id}
                        className="border-t border-slate-800"
                      >
                        <td className="p-4">
                          {device?.device_name || "Unknown device"}
                        </td>
                        <td className="p-4">
                          {round?.round_number ?? "—"}
                        </td>
                        <td className="p-4">
                          {game?.board_number ?? "—"}
                        </td>
                        <td className="p-4">
                          {game?.status || "—"}
                        </td>
                        <td className="p-4">
                          {device && (
                            <button
                              onClick={() => openCapture(device)}
                              className="mr-3 text-emerald-400 hover:text-emerald-300"
                            >
                              Open capture
                            </button>
                          )}

                          <button
                            onClick={() =>
                              releaseAssignment(assignment.id)
                            }
                            disabled={working}
                            className="text-red-400 hover:text-red-300"
                          >
                            Release
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="mt-10 rounded-2xl border border-slate-800 bg-[#101a2b] p-5">
          <h3 className="font-semibold">Multi-device broadcasting</h3>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Each phone can be assigned to a separate board. This dashboard
            refreshes saved capture-session information every 15 seconds.
            Capture status depends on what the capture page saves to Supabase.
            Actual live video streaming, camera-health verification and
            automatic move recognition are separate features still to build.
          </p>
        </footer>
      </div>
    </main>
  );
}
