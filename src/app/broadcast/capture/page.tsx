
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Video,
  Square,
  Play,
  Upload,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  ArrowLeft,
  Loader2,
  RefreshCw,
  Lock,
  HardDrive,
  RotateCcw,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type Tournament = {
  id: string;
  name: string;
  tournament_year: number;
};

type Round = {
  id: string;
  round_number: number;
  status: string;
};

type Game = {
  id: string;
  board_number: number;
  white_player: string;
  black_player: string;
  status: string;
};

type Device = {
  id: string;
  tournament_id: string;
  device_name: string;
  device_fingerprint: string;
};

type StoredMedia = {
  id?: number;
  captureId: string;
  mediaType: "scoresheet_photo" | "board_video" | "recording_chunk";
  blob: Blob;
  mimeType: string;
  fileName: string;
  sequence?: number;
  createdAt: number;
};

type SavedSession = {
  captureId: string;
  tournamentId: string;
  gameId: string;
  deviceId: string;
  deviceName: string;
};

const DB_NAME = "kanviont-broadcast-recovery";
const STORE_NAME = "media";
const SESSION_KEY = "kanviont_capture_session";

function openRecoveryDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("Local recovery storage is unavailable in this browser."));
      return;
    }

    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true,
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("Could not open local recovery storage."));
  });
}

async function saveLocalMedia(item: StoredMedia): Promise<number> {
  const database = await openRecoveryDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const request = transaction.objectStore(STORE_NAME).add(item);

    request.onsuccess = () => resolve(Number(request.result));
    request.onerror = () =>
      reject(request.error || new Error("Could not save media locally."));

    transaction.oncomplete = () => database.close();
    transaction.onerror = () => database.close();
  });
}

async function getLocalMedia(captureId: string): Promise<StoredMedia[]> {
  const database = await openRecoveryDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();

    request.onsuccess = () => {
      const records = (request.result as StoredMedia[])
        .filter((item) => item.captureId === captureId)
        .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));

      resolve(records);
    };

    request.onerror = () =>
      reject(request.error || new Error("Could not read local recovery data."));

    transaction.oncomplete = () => database.close();
  });
}

async function deleteLocalMedia(id: number): Promise<void> {
  const database = await openRecoveryDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not remove local media."));
    };
  });
}

async function deleteLocalMediaType(
  captureId: string,
  mediaType: StoredMedia["mediaType"]
): Promise<void> {
  const records = await getLocalMedia(captureId);

  for (const record of records) {
    if (record.id && record.mediaType === mediaType) {
      await deleteLocalMedia(record.id);
    }
  }
}

export default function BroadcastCapturePage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [games, setGames] = useState<Game[]>([]);

  const [tournamentId, setTournamentId] = useState("");
  const [roundId, setRoundId] = useState("");
  const [gameId, setGameId] = useState("");

  const [captureId, setCaptureId] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [deviceName, setDeviceName] = useState("");
  const [assignedMode, setAssignedMode] = useState(false);

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [localChunkCount, setLocalChunkCount] = useState(0);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const chunkWritesRef = useRef<Promise<unknown>[]>([]);
  const chunkSequenceRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedTournament = tournaments.find(
    (item) => item.id === tournamentId
  );

  const selectedRound = rounds.find((item) => item.id === roundId);

  const selectedGame = games.find((item) => item.id === gameId);

  async function refreshLocalStatus(id = captureId) {
    if (!id) {
      setPendingCount(0);
      setLocalChunkCount(0);
      return;
    }

    try {
      const records = await getLocalMedia(id);

      setPendingCount(
        records.filter((item) => item.mediaType !== "recording_chunk").length
      );

      setLocalChunkCount(
        records.filter((item) => item.mediaType === "recording_chunk").length
      );
    } catch {
      setError("Could not check local recovery storage on this device.");
    }
  }

  // Restore the saved capture session after the game has loaded.
  useEffect(() => {
    if (!gameId || !tournamentId || captureId) return;

    try {
      const saved = localStorage.getItem(SESSION_KEY);

      if (!saved) return;

      const session = JSON.parse(saved) as SavedSession;

      if (
        session.gameId === gameId &&
        session.tournamentId === tournamentId
      ) {
        setCaptureId(session.captureId);
        setMessage("Previous capture session restored. Check for recordings to recover.");
        refreshLocalStatus(session.captureId);
      }
    } catch {
      setError("Could not restore the previous capture session.");
    }
  }, [gameId, tournamentId, captureId]);

  // Load the assigned board or normal organiser selection screen.
  useEffect(() => {
    let cancelled = false;

    async function initialise() {
      setLoading(true);
      setError("");

      const { data: authData } = await supabase.auth.getUser();

      if (!authData.user) {
        if (!cancelled) {
          setError("Please log in with an approved organiser account.");
          setLoading(false);
        }
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const requestedGameId = params.get("game");
      const requestedDeviceId = params.get("device");

      if (requestedGameId && requestedDeviceId) {
        setAssignedMode(true);

        const fingerprint = localStorage.getItem(
          "kanviont_broadcast_device"
        );

        if (!fingerprint) {
          if (!cancelled) {
            setError("This phone has no registered device identity.");
            setLoading(false);
          }
          return;
        }

        const { data: device, error: deviceError } = await supabase
          .from("broadcast_devices")
          .select("id, tournament_id, device_name, device_fingerprint")
          .eq("id", requestedDeviceId)
          .eq("device_fingerprint", fingerprint)
          .single();

        if (deviceError || !device) {
          if (!cancelled) {
            setError("This phone does not match the registered broadcasting device.");
            setLoading(false);
          }
          return;
        }

        const { data: assignment, error: assignmentError } = await supabase
          .from("broadcast_device_assignments")
          .select("id, device_id, game_id, tournament_id")
          .eq("device_id", requestedDeviceId)
          .eq("game_id", requestedGameId)
          .eq("tournament_id", device.tournament_id)
          .eq("is_active", true)
          .maybeSingle();

        if (assignmentError || !assignment) {
          if (!cancelled) {
            setError("This device is not actively assigned to the requested board. Ask the organiser to check the assignment.");
            setLoading(false);
          }
          return;
        }

        const [tournamentResult, gameResult] = await Promise.all([
          supabase
            .from("tournaments")
            .select("id, name, tournament_year")
            .eq("id", assignment.tournament_id)
            .single(),

          supabase
            .from("broadcast_games")
            .select("id, round_id, board_number, white_player, black_player, status")
            .eq("id", assignment.game_id)
            .single(),
        ]);

        if (
          tournamentResult.error ||
          !tournamentResult.data ||
          gameResult.error ||
          !gameResult.data
        ) {
          if (!cancelled) {
            setError("Could not load the assigned tournament or game.");
            setLoading(false);
          }
          return;
        }

        const { data: roundData, error: roundError } = await supabase
          .from("broadcast_rounds")
          .select("id, round_number, status")
          .eq("id", gameResult.data.round_id)
          .eq("tournament_id", assignment.tournament_id)
          .single();

        if (roundError || !roundData) {
          if (!cancelled) {
            setError("Could not load the assigned round.");
            setLoading(false);
          }
          return;
        }

        if (cancelled) return;

        const tournament = tournamentResult.data;
        const game: Game = {
          id: gameResult.data.id,
          board_number: gameResult.data.board_number,
          white_player: gameResult.data.white_player || "White player",
          black_player: gameResult.data.black_player || "Black player",
          status: gameResult.data.status,
        };

        setDeviceId(device.id);
        setDeviceName(device.device_name);
        setTournamentId(tournament.id);
        setRoundId(roundData.id);
        setGameId(game.id);
        setTournaments([tournament]);
        setRounds([roundData]);
        setGames([game]);

        setMessage(
          `Connected to ${device.device_name}. Board ${game.board_number} is assigned to this phone.`
        );

        setLoading(false);
        return;
      }

      setAssignedMode(false);

      const { data, error: fetchError } = await supabase
        .from("tournaments")
        .select("id, name, tournament_year")
        .order("start_date", { ascending: false });

      if (cancelled) return;

      if (fetchError) {
        setError(fetchError.message);
      } else {
        setTournaments(data ?? []);
      }

      setLoading(false);
    }

    initialise();

    return () => {
      cancelled = true;

      // Stop the camera when leaving the page.
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function loadRounds(id: string) {
    if (assignedMode) return;

    setTournamentId(id);
    setRoundId("");
    setGameId("");
    setRounds([]);
    setGames([]);
    setCaptureId("");
    setMessage("");
    setError("");

    if (!id) return;

    const { data, error: fetchError } = await supabase
      .from("broadcast_rounds")
      .select("id, round_number, status")
      .eq("tournament_id", id)
      .order("round_number");

    if (fetchError) {
      setError(fetchError.message);
      return;
    }

    setRounds(data ?? []);
  }

  async function loadGames(id: string) {
    if (assignedMode) return;

    setRoundId(id);
    setGameId("");
    setGames([]);
    setCaptureId("");
    setMessage("");
    setError("");

    if (!id) return;

    const { data, error: fetchError } = await supabase
      .from("broadcast_games")
      .select("id, board_number, white_player, black_player, status")
      .eq("round_id", id)
      .order("board_number");

    if (fetchError) {
      setError(fetchError.message);
      return;
    }

    setGames(data ?? []);
  }

  async function startCapture() {
    if (!gameId || !tournamentId) {
      setError("Select a tournament, round and board first.");
      return;
    }

    setStarting(true);
    setError("");
    setMessage("");

    try {
      const { data: authData } = await supabase.auth.getUser();

      if (!authData.user) {
        throw new Error("Your session has expired. Please log in again.");
      }

      if (assignedMode) {
        const fingerprint = localStorage.getItem(
          "kanviont_broadcast_device"
        );

        const { data: device, error: deviceError } = await supabase
          .from("broadcast_devices")
          .select("id, device_fingerprint, tournament_id")
          .eq("id", deviceId)
          .eq("device_fingerprint", fingerprint || "")
          .single();

        if (deviceError || !device) {
          throw new Error("Device verification failed.");
        }

        const { data: assignment, error: assignmentError } = await supabase
          .from("broadcast_device_assignments")
          .select("id")
          .eq("device_id", deviceId)
          .eq("game_id", gameId)
          .eq("tournament_id", tournamentId)
          .eq("is_active", true)
          .maybeSingle();

        if (assignmentError || !assignment) {
          throw new Error("This phone is no longer assigned to this board.");
        }
      }

      const { data, error: insertError } = await supabase
        .from("broadcast_captures")
        .insert({
          game_id: gameId,
          operator_user_id: authData.user.id,
          capture_mode: "both",
          status: "created",
          device_label: deviceName || "Phone / Browser",
          device_id: assignedMode ? deviceId : null,
        })
        .select("id")
        .single();

      if (insertError) throw insertError;

      const newSession: SavedSession = {
        captureId: data.id,
        tournamentId,
        gameId,
        deviceId: assignedMode ? deviceId : "",
        deviceName,
      };

      localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));

      setCaptureId(data.id);
      setMessage("Capture session created. Local recovery is ready.");
      await refreshLocalStatus(data.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start capture session."
      );
    } finally {
      setStarting(false);
    }
  }

  async function uploadStoredMedia(item: StoredMedia) {
    if (!captureId || !tournamentId || !item.id) {
      throw new Error("The capture session or local media record is missing.");
    }

    const extension =
      item.mimeType.includes("png")
        ? "png"
        : item.mimeType.includes("jpeg") || item.mimeType.includes("jpg")
          ? "jpg"
          : item.mimeType.includes("mp4")
            ? "mp4"
            : "webm";

    const fileName =
      item.fileName ||
      `${Date.now()}-${item.mediaType}-${item.id}.${extension}`;

    const storagePath = `${tournamentId}/${captureId}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("broadcast-media")
      .upload(storagePath, item.blob, {
        contentType: item.mimeType,
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const { error: recordError } = await supabase
      .from("broadcast_media")
      .insert({
        capture_id: captureId,
        media_type: item.mediaType,
        storage_path: storagePath,
        mime_type: item.mimeType,
        file_size_bytes: item.blob.size,
      });

    if (recordError) throw recordError;

    await deleteLocalMedia(item.id);

    if (item.mediaType === "board_video") {
      const { error: statusError } = await supabase
        .from("broadcast_captures")
        .update({
          status: "completed",
          ended_at: new Date().toISOString(),
        })
        .eq("id", captureId);

      if (statusError) {
        throw new Error(
          `Video uploaded, but the session status could not be updated: ${statusError.message}`
        );
      }
    }
  }

  async function retryUpload(item: StoredMedia): Promise<void> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await uploadStoredMedia(item);
        return;
      } catch (err) {
        lastError = err;

        if (attempt < 3) {
          await new Promise((resolve) =>
            setTimeout(resolve, attempt * 1500)
          );
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error("Upload failed after three attempts.");
  }

  async function queueAndUpload(
    file: Blob,
    mediaType: "scoresheet_photo" | "board_video"
  ) {
    if (!captureId || !tournamentId) {
      setError("Start a capture session first.");
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");

    try {
      const extension =
        file.type.includes("png")
          ? "png"
          : file.type.includes("mp4")
            ? "mp4"
            : file.type.includes("jpeg")
              ? "jpg"
              : "webm";

      const stored: StoredMedia = {
        captureId,
        mediaType,
        blob: file,
        mimeType:
          file.type ||
          (mediaType === "scoresheet_photo" ? "image/jpeg" : "video/webm"),
        fileName: `${Date.now()}-${mediaType}.${extension}`,
        createdAt: Date.now(),
      };

      // Save a copy locally before attempting network upload.
      const localId = await saveLocalMedia(stored);
      stored.id = localId;

      await refreshLocalStatus();

      await retryUpload(stored);

      setMessage(
        mediaType === "scoresheet_photo"
          ? "Scoresheet photo uploaded successfully."
          : "Board video uploaded successfully."
      );

      await refreshLocalStatus();
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} Your media remains saved locally if local storage succeeded.`
          : "Upload failed. Check your connection and retry."
      );

      await refreshLocalStatus();
    } finally {
      setUploading(false);
    }
  }

  async function retryPendingUploads() {
    if (!captureId) return;

    setUploading(true);
    setError("");
    setMessage("Retrying saved media uploads...");

    try {
      const records = await getLocalMedia(captureId);
      const pending = records.filter(
        (item) => item.mediaType !== "recording_chunk"
      );

      if (pending.length === 0) {
        setMessage("There are no pending uploads.");
        return;
      }

      let successful = 0;
      let failed = 0;

      for (const item of pending) {
        try {
          await retryUpload(item);
          successful++;
        } catch {
          failed++;
        }
      }

      await refreshLocalStatus();

      if (failed > 0) {
        setError(
          `${successful} upload(s) succeeded. ${failed} still need another retry.`
        );
        setMessage("");
      } else {
        setMessage(`${successful} saved media item(s) uploaded successfully.`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not retry pending uploads."
      );
    } finally {
      setUploading(false);
    }
  }

  async function recoverInterruptedRecording() {
    if (!captureId) return;

    setRecovering(true);
    setError("");
    setMessage("");

    try {
      const records = await getLocalMedia(captureId);

      const existingVideo = records.filter(
        (item) => item.mediaType === "board_video"
      );

      if (existingVideo.length > 0) {
        setMessage("A saved video is already waiting for upload. Use Retry uploads.");
        return;
      }

      const savedChunks = records.filter(
        (item) => item.mediaType === "recording_chunk"
      );

      if (savedChunks.length === 0) {
        setMessage("No interrupted recording chunks were found on this device.");
        return;
      }

      const orderedChunks = savedChunks.sort(
        (a, b) => (a.sequence ?? 0) - (b.sequence ?? 0)
      );

      const mimeType = orderedChunks[0].mimeType || "video/webm";
      const blob = new Blob(
        orderedChunks.map((item) => item.blob),
        { type: mimeType }
      );

      if (blob.size === 0) {
        throw new Error("The recovered recording is empty.");
      }

      const localId = await saveLocalMedia({
        captureId,
        mediaType: "board_video",
        blob,
        mimeType,
        fileName: `${Date.now()}-recovered-board-video.webm`,
        createdAt: Date.now(),
      });

      await deleteLocalMediaType(captureId, "recording_chunk");

      const recovered: StoredMedia = {
        id: localId,
        captureId,
        mediaType: "board_video",
        blob,
        mimeType,
        fileName: `${Date.now()}-recovered-board-video.webm`,
        createdAt: Date.now(),
      };

      setMessage("Interrupted recording recovered locally. Uploading it now...");

      try {
        await retryUpload(recovered);
        setMessage("Recovered recording uploaded successfully.");
      } catch (err) {
        setError(
          err instanceof Error
            ? `${err.message} The recovered video is still saved locally.`
            : "Recovered video could not upload. It remains saved locally."
        );
      }

      await refreshLocalStatus();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not recover the interrupted recording."
      );
    } finally {
      setRecovering(false);
    }
  }

  async function openCamera() {
    setError("");
    setMessage("");

    if (!captureId) {
      setError("Start a capture session first.");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is unavailable. Open this page using HTTPS on your phone.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraOpen(true);
      setMessage("Camera ready. Position your phone over the chessboard.");
    } catch {
      setError("Could not access the camera. Check your browser permissions.");
    }
  }

  function startRecording() {
    if (!captureId) {
      setError("Start a capture session first.");
      return;
    }

    if (!streamRef.current) {
      setError("Open the camera before recording.");
      return;
    }

    if (!("MediaRecorder" in window)) {
      setError("Video recording is not supported by this browser.");
      return;
    }

    try {
      const mimeType = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm",
        "video/mp4",
      ].find((type) => MediaRecorder.isTypeSupported(type));

      const recorder = new MediaRecorder(
        streamRef.current,
        mimeType ? { mimeType } : undefined
      );

      chunksRef.current = [];
      chunkWritesRef.current = [];
      chunkSequenceRef.current = 0;

      recorder.ondataavailable = (event) => {
        if (event.data.size <= 0) return;

        chunksRef.current.push(event.data);

        const sequence = chunkSequenceRef.current++;

        const savePromise = saveLocalMedia({
          captureId,
          mediaType: "recording_chunk",
          blob: event.data,
          mimeType: recorder.mimeType || "video/webm",
          fileName: `chunk-${sequence}.webm`,
          sequence,
          createdAt: Date.now(),
        })
          .then(() => refreshLocalStatus(captureId))
          .catch((err) => {
            setError(
              err instanceof Error
                ? `Local recording backup failed: ${err.message}`
                : "Local recording backup failed."
            );
          });

        chunkWritesRef.current.push(savePromise);
      };

      recorder.onstop = async () => {
        try {
          await Promise.all(chunkWritesRef.current);

          const savedChunks = await getLocalMedia(captureId);
          const recordingChunks = savedChunks.filter(
            (item) => item.mediaType === "recording_chunk"
          );

          const sourceChunks =
            recordingChunks.length > 0
              ? recordingChunks.sort(
                  (a, b) => (a.sequence ?? 0) - (b.sequence ?? 0)
                ).map((item) => item.blob)
              : chunksRef.current;

          const blob = new Blob(sourceChunks, {
            type: recorder.mimeType || "video/webm",
          });

          if (blob.size > 0) {
            setMessage("Recording saved locally. Uploading video...");

            await queueAndUpload(blob, "board_video");

            if (!recordingChunks.length) {
              chunksRef.current = [];
            } else {
              await deleteLocalMediaType(captureId, "recording_chunk");
              await refreshLocalStatus(captureId);
            }
          } else {
            setError("The recording was empty. No video could be saved.");
          }
        } catch (err) {
          setError(
            err instanceof Error
              ? `Recording recovery data is preserved where possible: ${err.message}`
              : "Could not prepare the recording for upload."
          );
        } finally {
          setRecording(false);
        }
      };

      recorder.onerror = () => {
        setError("A recording error occurred. Check local recovery before restarting.");
        setRecording(false);
      };

      recorderRef.current = recorder;
      recorder.start(2000);

      setRecording(true);
      setMessage("Recording. Video chunks are being backed up locally.");

      supabase
        .from("broadcast_captures")
        .update({ status: "recording" })
        .eq("id", captureId)
        .then(({ error: updateError }) => {
          if (updateError) {
            setError(`Recording started, but status update failed: ${updateError.message}`);
          }
        });
    } catch {
      setError("Could not start recording on this device.");
    }
  }

  function stopRecording() {
    if (
      recorderRef.current &&
      recorderRef.current.state !== "inactive"
    ) {
      recorderRef.current.stop();
      setMessage("Recording stopped. Finalising local backup and uploading...");
    }
  }

  async function handleScoresheet(file: File | undefined) {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select an image of the scoresheet.");
      return;
    }

    await queueAndUpload(file, "scoresheet_photo");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function closeCamera() {
    if (recording) {
      setError("Stop recording before closing the camera.");
      return;
    }

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraOpen(false);
  }

  return (
    <main className="min-h-screen bg-[#080d19] text-white">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link
          href="/broadcast"
          className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft size={16} />
          Back to Broadcast
        </Link>

        <div className="mb-8">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-amber-400">
            <Smartphone size={17} />
            Kanviont Broadcast Studio
          </div>

          <h1 className="text-3xl font-bold sm:text-4xl">
            Phone Capture
          </h1>

          <p className="mt-3 max-w-2xl text-slate-400">
            Record chessboards and photograph scoresheets.
            Your media is backed up locally before upload attempts.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-slate-300">
            <Loader2 className="animate-spin" />
            Connecting to your tournament...
          </div>
        ) : (
          <>
            {assignedMode && (
              <div className="mb-6 flex items-start gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                <Lock className="mt-1 shrink-0 text-emerald-400" size={20} />
                <div>
                  <p className="font-semibold text-emerald-300">
                    Assigned device mode
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    This phone is connected to its assigned board.
                    Tournament and board selection are locked.
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Device: {deviceName}
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
              <section className="space-y-5 rounded-2xl border border-white/10 bg-white/[0.035] p-5">
                <div>
                  <h2 className="text-lg font-bold">1. Select your game</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    {assignedMode
                      ? "Your assigned tournament game is loaded automatically."
                      : "Choose the exact board you are recording."}
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-sm text-slate-300">
                    Tournament
                  </label>
                  <select
                    value={tournamentId}
                    onChange={(e) => loadRounds(e.target.value)}
                    disabled={assignedMode}
                    className="w-full rounded-xl border border-white/10 bg-[#111a2c] p-3 text-white outline-none focus:border-amber-400 disabled:opacity-70"
                  >
                    <option value="">Select tournament</option>
                    {tournaments.map((tournament) => (
                      <option key={tournament.id} value={tournament.id}>
                        {tournament.name} ({tournament.tournament_year})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm text-slate-300">
                    Round
                  </label>
                  <select
                    value={roundId}
                    onChange={(e) => loadGames(e.target.value)}
                    disabled={assignedMode || !tournamentId}
                    className="w-full rounded-xl border border-white/10 bg-[#111a2c] p-3 text-white outline-none disabled:opacity-40"
                  >
                    <option value="">Select round</option>
                    {rounds.map((round) => (
                      <option key={round.id} value={round.id}>
                        Round {round.round_number} — {round.status}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm text-slate-300">
                    Board / Game
                  </label>
                  <select
                    value={gameId}
                    onChange={(e) => {
                      if (assignedMode) return;
                      setGameId(e.target.value);
                      setCaptureId("");
                      setMessage("");
                      setError("");
                    }}
                    disabled={assignedMode || !roundId}
                    className="w-full rounded-xl border border-white/10 bg-[#111a2c] p-3 text-white outline-none disabled:opacity-40"
                  >
                    <option value="">Select board</option>
                    {games.map((game) => (
                      <option key={game.id} value={game.id}>
                        Board {game.board_number}: {game.white_player} vs {game.black_player}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedGame && (
                  <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                      Selected game
                    </p>
                    <p className="mt-2 font-bold">
                      Board {selectedGame.board_number}
                    </p>
                    <p className="mt-1 text-sm text-slate-300">
                      {selectedGame.white_player}
                    </p>
                    <p className="text-xs text-slate-500">White</p>
                    <p className="mt-2 text-sm text-slate-300">
                      {selectedGame.black_player}
                    </p>
                    <p className="text-xs text-slate-500">Black</p>
                    <p className="mt-3 text-xs text-slate-500">
                      {selectedTournament?.name} · Round {selectedRound?.round_number}
                    </p>
                  </div>
                )}

                <button
                  onClick={startCapture}
                  disabled={!gameId || starting || !!captureId}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 font-bold text-black transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {starting ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <Play size={18} />
                  )}
                  {captureId ? "Capture session active" : "Start capture session"}
                </button>

                {captureId && (
                  <div className="flex items-center gap-2 text-sm text-emerald-400">
                    <CheckCircle2 size={17} />
                    Session ready
                  </div>
                )}
              </section>

              <section className="space-y-5">
                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
                  <h2 className="text-lg font-bold">2. Capture the game</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Use either method, or both, during the same capture session.
                  </p>

                  <div className="mt-5 overflow-hidden rounded-xl border border-white/10 bg-black">
                    <video
                      ref={videoRef}
                      autoPlay
                      muted
                      playsInline
                      className={`aspect-video w-full object-contain ${
                        cameraOpen ? "block" : "hidden"
                      }`}
                    />
                    {!cameraOpen && (
                      <div className="flex aspect-video flex-col items-center justify-center gap-3 text-slate-500">
                        <Camera size={38} />
                        <p className="text-sm">
                          Your camera preview will appear here
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <button
                      onClick={openCamera}
                      disabled={!captureId || recording || cameraOpen}
                      className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
                    >
                      <Camera size={18} />
                      Open phone camera
                    </button>

                    <button
                      onClick={closeCamera}
                      disabled={!cameraOpen || recording}
                      className="flex items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <RefreshCw size={17} />
                      Close camera
                    </button>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <button
                      onClick={startRecording}
                      disabled={!captureId || !cameraOpen || recording || uploading}
                      className="flex items-center justify-center gap-2 rounded-xl bg-red-500 px-4 py-3 font-bold text-white hover:bg-red-400 disabled:opacity-40"
                    >
                      <Video size={18} />
                      Start video recording
                    </button>

                    <button
                      onClick={stopRecording}
                      disabled={!recording}
                      className="flex items-center justify-center gap-2 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 font-bold text-red-300 hover:bg-red-500/20 disabled:opacity-40"
                    >
                      <Square size={16} />
                      Stop and save video
                    </button>
                  </div>

                  <div className="mt-5 border-t border-white/10 pt-5">
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-amber-400/10 p-3 text-amber-400">
                        <Camera size={23} />
                      </div>
                      <div>
                        <h3 className="font-bold">Scoresheet photograph</h3>
                        <p className="text-sm text-slate-400">
                          Photograph or select a scoresheet image.
                        </p>
                      </div>
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={!captureId || uploading}
                      onChange={(e) =>
                        handleScoresheet(e.target.files?.[0])
                      }
                      className="mt-4 block w-full text-sm text-slate-400 file:mr-4 file:rounded-lg file:border-0 file:bg-amber-400 file:px-4 file:py-3 file:font-bold file:text-black hover:file:bg-amber-300 disabled:opacity-40"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
                  <h3 className="font-bold">Capture recovery centre</h3>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/10 bg-black/20 p-3">
                      <div className="flex items-center gap-2 text-slate-400">
                        <HardDrive size={17} />
                        <span className="text-xs">Pending uploads</span>
                      </div>
                      <p className="mt-2 text-2xl font-bold tabular-nums">
                        {pendingCount}
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-black/20 p-3">
                      <div className="flex items-center gap-2 text-slate-400">
                        <Video size={17} />
                        <span className="text-xs">Local video chunks</span>
                      </div>
                      <p className="mt-2 text-2xl font-bold tabular-nums">
                        {localChunkCount}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={recoverInterruptedRecording}
                    disabled={!captureId || recovering || recording || uploading}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-300 hover:bg-amber-400/20 disabled:opacity-40"
                  >
                    {recovering ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : (
                      <RotateCcw size={17} />
                    )}
                    Recover interrupted recording
                  </button>

                  <button
                    onClick={retryPendingUploads}
                    disabled={!captureId || uploading || recovering || recording}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
                  >
                    {uploading ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : (
                      <RefreshCw size={17} />
                    )}
                    Retry pending uploads
                  </button>

                  <div className="mt-5 border-t border-white/10 pt-4">
                    <h3 className="font-bold">Capture status</h3>

                    {recording && (
                      <p className="mt-3 flex items-center gap-2 text-sm text-red-400">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                        Recording — local backup active
                      </p>
                    )}

                    {uploading && (
                      <p className="mt-3 flex items-center gap-2 text-sm text-amber-400">
                        <Loader2 size={16} className="animate-spin" />
                        Saving and uploading media...
                      </p>
                    )}

                    {recovering && (
                      <p className="mt-3 flex items-center gap-2 text-sm text-amber-300">
                        <Loader2 size={16} className="animate-spin" />
                        Recovering interrupted recording...
                      </p>
                    )}

                    {message && (
                      <p className="mt-3 flex items-center gap-2 text-sm text-emerald-400">
                        <CheckCircle2 size={16} />
                        {message}
                      </p>
                    )}

                    {error && (
                      <p className="mt-3 flex items-center gap-2 text-sm text-red-400">
                        <AlertCircle size={16} />
                        {error}
                      </p>
                    )}

                    {!message && !error && !recording && !uploading && (
                      <p className="mt-2 text-sm text-slate-500">
                        Select a game and start a capture session.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </>
        )}

        <div className="mt-8 rounded-xl border border-white/10 bg-white/[0.025] p-4 text-sm text-slate-400">
          <div className="flex items-start gap-3">
            <Upload className="mt-0.5 shrink-0 text-amber-400" size={18} />
            <p>
              Media is backed up in this browser's local storage before upload.
              Keep this browser's site data intact until uploads finish.
              Automatic scoresheet reading, video move recognition and
              simultaneous live streaming are still development stages.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
