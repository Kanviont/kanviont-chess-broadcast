"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Chess } from "chess.js";
import {
  RefreshCw, Play, Pause, CheckCircle, Radio, Save, Eye, EyeOff,
  Search, Filter, ExternalLink, Clock, Wifi, AlertCircle, Send,
  ChevronDown, ChevronUp, RotateCcw, Pencil, Check, X,
} from "lucide-react";

type Game = {
  id: string;
  round_id: string;
  board_number: number;
  white_player: string;
  black_player: string;
  result: string | null;
  status: string;
  is_published: boolean;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
};

type Round = { id: string; round_number: number };

type BroadcastMove = {
  id: string;
  ply: number;
  move_number: number;
  san: string;
  uci: string | null;
  fen_after: string | null;
};

type GameClock = {
  game_id: string;
  initial_time_ms: number;
  increment_ms: number;
  white_time_ms: number;
  black_time_ms: number;
  active_color: "white" | "black";
  is_running: boolean;
  running_since: string | null;
  flagged_color: "white" | "black" | null;
  time_control_type: "standard" | "increment" | "delay" | "bronstein";
  delay_ms: number;
};

type StatusFilter = "all" | "live" | "paused" | "completed" | "scheduled";
type PublishFilter = "all" | "published" | "unpublished";

const GAME_COLUMNS =
  "id, round_id, board_number, white_player, black_player, result, status, is_published, started_at, completed_at, created_at";

function replayMoves(rows: BroadcastMove[]) {
  const chess = new Chess();

  for (const row of [...rows].sort((a, b) => a.ply - b.ply)) {
    try {
      chess.move(row.san);
    } catch {
      throw new Error(`Invalid saved move at ply ${row.ply}: ${row.san}.`);
    }
  }

  return chess;
}

function getClockTimes(clock: GameClock) {
  let white = Number(clock.white_time_ms);
  let black = Number(clock.black_time_ms);

  if (clock.is_running && clock.running_since) {
    const start = new Date(clock.running_since).getTime();
    const elapsed = Number.isFinite(start)
      ? Math.max(0, Date.now() - start)
      : 0;

    // Both delay systems protect the player's clock during the delay period.
    const deduction =
      clock.time_control_type === "delay" ||
      clock.time_control_type === "bronstein"
        ? Math.max(0, elapsed - Number(clock.delay_ms))
        : elapsed;

    if (clock.active_color === "white") {
      white = Math.max(0, white - deduction);
    } else {
      black = Math.max(0, black - deduction);
    }
  }

  return { white, black };
}

function formatClock(ms: number) {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function BroadcastControlPage() {
  const [games, setGames] = useState<Game[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [publishFilter, setPublishFilter] = useState<PublishFilter>("all");
  const [roundFilter, setRoundFilter] = useState("all");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [expandedMoveGameId, setExpandedMoveGameId] = useState<string | null>(null);
  const [moveInput, setMoveInput] = useState("");
  const [moveRows, setMoveRows] = useState<BroadcastMove[]>([]);
  const [movesLoading, setMovesLoading] = useState(false);
  const [moveSaving, setMoveSaving] = useState(false);
  const [editingMoveId, setEditingMoveId] = useState<string | null>(null);
  const [replacementMove, setReplacementMove] = useState("");

  const [connectionStatus, setConnectionStatus] = useState<
    "connecting" | "online" | "offline" | "reconnecting"
  >("connecting");

  const [moveSyncStatus, setMoveSyncStatus] = useState<
    "idle" | "draft" | "saving" | "saved" | "error"
  >("idle");

  const [gameClock, setGameClock] = useState<GameClock | null>(null);
  const [clockGameId, setClockGameId] = useState<string | null>(null);
  const [clockDisplay, setClockDisplay] = useState({
    white: 2700000,
    black: 2700000,
  });

  const [clockMinutes, setClockMinutes] = useState("45");
  const [clockIncrement, setClockIncrement] = useState("1");
  const [clockDelay, setClockDelay] = useState("0");
  const [clockType, setClockType] =
    useState<GameClock["time_control_type"]>("increment");
  const [clockBusy, setClockBusy] = useState(false);

  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttempt = useRef(0);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const mountedRef = useRef(true);
  const draftLoadedFor = useRef<string | null>(null);
  const skipDraftWrite = useRef(false);
  const flagRequestRef = useRef<string | null>(null);

  const showMessage = (text: string, isError = false) => {
    setMessage(text);
    setMessageIsError(isError);
  };

  const loadGames = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);

    const [gamesResponse, roundsResponse] = await Promise.all([
      supabase
        .from("broadcast_games")
        .select(GAME_COLUMNS)
        .order("board_number", { ascending: true }),
      supabase
        .from("broadcast_rounds")
        .select("id, round_number")
        .order("round_number", { ascending: true }),
    ]);

    if (gamesResponse.error) {
      showMessage(`Could not load games: ${gamesResponse.error.message}`, true);
    } else {
      setGames((gamesResponse.data ?? []) as Game[]);
      if (!roundsResponse.error) setMessage("");
    }

    if (roundsResponse.error) {
      showMessage(`Could not load rounds: ${roundsResponse.error.message}`, true);
    } else {
      setRounds((roundsResponse.data ?? []) as Round[]);
    }

    setLastUpdated(new Date());
    if (showLoading) setLoading(false);
  }, []);

  // Realtime connection and recovery.
  useEffect(() => {
    mountedRef.current = true;
    void loadGames();

    const connect = () => {
      if (!mountedRef.current || !navigator.onLine) {
        setConnectionStatus("offline");
        return;
      }

      setConnectionStatus(
        reconnectAttempt.current === 0 ? "connecting" : "reconnecting"
      );

      if (channelRef.current) {
        void supabase.removeChannel(channelRef.current);
      }

      const channel = supabase
        .channel(`kanviont-broadcast-control-${Date.now()}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "broadcast_games" },
          () => void loadGames(false)
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "broadcast_rounds" },
          () => void loadGames(false)
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "broadcast_game_clocks" },
          (payload) => {
            const row = payload.new as GameClock;

            if (row?.game_id && row.game_id === clockGameId) {
              setGameClock(row);
              setClockDisplay(getClockTimes(row));
            }
          }
        )
        .subscribe((status) => {
          if (!mountedRef.current) return;

          if (status === "SUBSCRIBED") {
            reconnectAttempt.current = 0;
            setConnectionStatus("online");
            void loadGames(false);
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            setConnectionStatus(
              navigator.onLine ? "reconnecting" : "offline"
            );

            if (reconnectTimer.current) {
              clearTimeout(reconnectTimer.current);
            }

            reconnectAttempt.current += 1;

            const delay = Math.min(
              30000,
              1500 * 2 ** Math.min(reconnectAttempt.current - 1, 4)
            );

            reconnectTimer.current = setTimeout(connect, delay);
          }
        });

      channelRef.current = channel;
    };

    const handleOnline = () => {
      reconnectAttempt.current = 0;
      setConnectionStatus("reconnecting");
      void loadGames(false);
      connect();
    };

    const handleOffline = () => {
      setConnectionStatus("offline");

      if (reconnectTimer.current) {
        clearTimeout(reconnectTimer.current);
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    if (navigator.onLine) connect();
    else setConnectionStatus("offline");

    return () => {
      mountedRef.current = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);

      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (channelRef.current) void supabase.removeChannel(channelRef.current);

      channelRef.current = null;
    };
  }, [loadGames, clockGameId]);

  // Recover move drafts from this device.
  useEffect(() => {
    if (!expandedMoveGameId) return;

    const key = `kanviont-broadcast-move-draft:${expandedMoveGameId}`;

    draftLoadedFor.current = expandedMoveGameId;
    skipDraftWrite.current = true;

    try {
      const saved = window.localStorage.getItem(key);

      if (saved) {
        setMoveInput(saved);
        setMoveSyncStatus("draft");
      } else {
        setMoveInput("");
        setMoveSyncStatus("idle");
      }
    } catch {
      setMoveSyncStatus("idle");
    }
  }, [expandedMoveGameId]);

  useEffect(() => {
    if (!expandedMoveGameId) return;
    if (draftLoadedFor.current !== expandedMoveGameId) return;

    if (skipDraftWrite.current) {
      skipDraftWrite.current = false;
      return;
    }

    const key = `kanviont-broadcast-move-draft:${expandedMoveGameId}`;

    try {
      if (moveInput.trim()) {
        window.localStorage.setItem(key, moveInput);

        if (moveSyncStatus !== "saving" && moveSyncStatus !== "error") {
          setMoveSyncStatus("draft");
        }
      } else {
        window.localStorage.removeItem(key);

        if (moveSyncStatus !== "saving" && moveSyncStatus !== "error") {
          setMoveSyncStatus("idle");
        }
      }
    } catch {
      // Input remains available even if local storage is unavailable.
    }
  }, [expandedMoveGameId, moveInput, moveSyncStatus]);

  // Update visible clock and detect flag fall.
  useEffect(() => {
    if (!gameClock) return;

    const update = () => {
      const times = getClockTimes(gameClock);
      setClockDisplay(times);

      const remaining =
        gameClock.active_color === "white" ? times.white : times.black;

      if (
        gameClock.is_running &&
        remaining <= 0 &&
        flagRequestRef.current !== gameClock.game_id
      ) {
        flagRequestRef.current = gameClock.game_id;

        const flaggedColor = gameClock.active_color;

        const flaggedClock: GameClock = {
          ...gameClock,
          white_time_ms: times.white,
          black_time_ms: times.black,
          is_running: false,
          running_since: null,
          flagged_color: flaggedColor,
        };

        setGameClock(flaggedClock);

        void supabase
          .from("broadcast_game_clocks")
          .update({
            white_time_ms: times.white,
            black_time_ms: times.black,
            is_running: false,
            running_since: null,
            flagged_color: flaggedColor,
            updated_at: new Date().toISOString(),
          })
          .eq("game_id", gameClock.game_id)
          .then(({ error }) => {
            if (error) {
              showMessage(
                `Clock reached zero, but flag could not be saved: ${error.message}`,
                true
              );
            } else {
              showMessage(
                `${flaggedColor.toUpperCase()} has run out of time. Confirm the result with the arbiter.`,
                true
              );
            }
          });
      }
    };

    update();
    const timer = setInterval(update, 250);

    return () => clearInterval(timer);
  }, [gameClock]);

  const roundNames = useMemo(
    () => new Map(rounds.map((round) => [round.id, round.round_number])),
    [rounds]
  );

  function updateLocalGame(id: string, changes: Partial<Game>) {
    setGames((current) =>
      current.map((game) =>
        game.id === id ? { ...game, ...changes } : game
      )
    );
  }

  // Keep the game lifecycle and its clock in sync.
  async function syncClockWithGameStatus(gameId: string, status: string) {
    const { data, error } = await supabase
      .from("broadcast_game_clocks")
      .select("*")
      .eq("game_id", gameId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return;

    const clock = data as GameClock;

    if (status === "live") {
      if (clock.is_running || clock.flagged_color) return;

      const times = getClockTimes(clock);
      const remaining =
        clock.active_color === "white" ? times.white : times.black;

      if (remaining <= 0) return;

      const now = new Date().toISOString();

      const { error: updateError } = await supabase
        .from("broadcast_game_clocks")
        .update({
          white_time_ms: times.white,
          black_time_ms: times.black,
          is_running: true,
          running_since: now,
          updated_at: now,
        })
        .eq("game_id", gameId);

      if (updateError) throw updateError;

      if (clockGameId === gameId) {
        setGameClock({
          ...clock,
          white_time_ms: times.white,
          black_time_ms: times.black,
          is_running: true,
          running_since: now,
        });
      }

      return;
    }

    if (
      (status === "paused" || status === "completed") &&
      clock.is_running
    ) {
      const times = getClockTimes(clock);
      const activeRemaining =
        clock.active_color === "white" ? times.white : times.black;

      const flagged =
        activeRemaining <= 0 ? clock.active_color : null;

      const settledClock: GameClock = {
        ...clock,
        white_time_ms: times.white,
        black_time_ms: times.black,
        is_running: false,
        running_since: null,
        flagged_color: flagged,
      };

      const now = new Date().toISOString();

      const { error: updateError } = await supabase
        .from("broadcast_game_clocks")
        .update({
          white_time_ms: settledClock.white_time_ms,
          black_time_ms: settledClock.black_time_ms,
          is_running: false,
          running_since: null,
          flagged_color: flagged,
          updated_at: now,
        })
        .eq("game_id", gameId);

      if (updateError) throw updateError;

      if (clockGameId === gameId) {
        setGameClock(settledClock);
        setClockDisplay({
          white: times.white,
          black: times.black,
        });
      }

      if (flagged) {
        flagRequestRef.current = gameId;
        showMessage(
          `${flagged.toUpperCase()} has run out of time. The arbiter must confirm the result.`,
          true
        );
      }
    }
  }

  async function updateGame(id: string, changes: Partial<Game>) {
    setBusyId(id);
    showMessage("");

    try {
      const { data, error } = await supabase
        .from("broadcast_games")
        .update(changes)
        .eq("id", id)
        .select("id");

      if (error) {
        throw new Error(`Game update failed: ${error.message}`);
      }

      if (!data?.length) {
        throw new Error("No game was updated. Check organiser permissions.");
      }

      updateLocalGame(id, changes);

      if (changes.status) {
        try {
          await syncClockWithGameStatus(id, changes.status);
        } catch (clockError) {
          showMessage(
            `Game status was updated, but clock synchronisation failed: ${
              clockError instanceof Error
                ? clockError.message
                : "Unknown clock error"
            }. Check the clock before continuing.`,
            true
          );

          setLastUpdated(new Date());
          return;
        }
      }

      showMessage("Game and clock updated successfully.");
      setLastUpdated(new Date());
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "Could not update game.",
        true
      );
    } finally {
      setBusyId(null);
    }
  }

  async function saveGame(game: Game) {
    if (!game.white_player.trim() || !game.black_player.trim()) {
      return showMessage("Both player names are required.", true);
    }

    if (
      !Number.isInteger(Number(game.board_number)) ||
      game.board_number < 1
    ) {
      return showMessage(
        "Board number must be a positive whole number.",
        true
      );
    }

    const validResults = ["*", "1-0", "0-1", "1/2-1/2"];

    if (!validResults.includes(game.result ?? "*")) {
      return showMessage("Choose a valid game result.", true);
    }

    const original = games.find((item) => item.id === game.id);

    if (
      original?.status === "completed" &&
      original.result !== game.result
    ) {
      if (
        !window.confirm(
          `Correct the recorded final result from ${original.result ?? "*"} to ${game.result}? This updates the public game and archive.`
        )
      ) return;
    }

    await updateGame(game.id, {
      board_number: Number(game.board_number),
      white_player: game.white_player.trim(),
      black_player: game.black_player.trim(),
      result: game.result || "*",
    });
  }

  async function startGame(game: Game) {
    if (game.status === "completed") return;

    const changes: Partial<Game> = { status: "live" };

    if (!game.started_at) {
      changes.started_at = new Date().toISOString();
    }

    await updateGame(game.id, changes);
  }

  async function pauseGame(game: Game) {
    if (game.status === "live") {
      await updateGame(game.id, { status: "paused" });
    }
  }

  async function completeGame(game: Game) {
    const validResults = ["1-0", "0-1", "1/2-1/2"];

    if (!validResults.includes(game.result ?? "")) {
      return showMessage(
        "Select a valid final result before completing this game.",
        true
      );
    }

    if (game.status === "completed") {
      return showMessage(
        "This game is already completed. Reopen it before changing its lifecycle.",
        true
      );
    }

    if (
      !window.confirm(
        `Confirm ${game.result} as the final result for Round ${roundNames.get(game.round_id) ?? "—"}, Board ${game.board_number}?`
      )
    ) return;

    await updateGame(game.id, {
      result: game.result,
      status: "completed",
      completed_at: new Date().toISOString(),
    });
  }

  async function reopenGame(game: Game) {
    if (game.status !== "completed") return;

    if (
      !window.confirm(
        `Reopen Round ${roundNames.get(game.round_id) ?? "—"}, Board ${game.board_number}? Move entry will be enabled again and the completion timestamp will be cleared.`
      )
    ) return;

    await updateGame(game.id, {
      status: game.started_at ? "paused" : "scheduled",
      completed_at: null,
    });
  }

  async function togglePublish(game: Game) {
    const nextValue = !game.is_published;

    if (
      nextValue &&
      !window.confirm(
        `Publish Round ${roundNames.get(game.round_id) ?? "—"}, Board ${game.board_number}?`
      )
    ) return;

    await updateGame(game.id, { is_published: nextValue });
  }

  async function loadMoves(gameId: string) {
    setMovesLoading(true);

    const { data, error } = await supabase
      .from("broadcast_moves")
      .select("id, ply, move_number, san, uci, fen_after")
      .eq("game_id", gameId)
      .order("ply", { ascending: true });

    if (error) {
      showMessage(`Could not load moves: ${error.message}`, true);
      setMoveRows([]);
    } else {
      setMoveRows((data ?? []) as BroadcastMove[]);
    }

    setMovesLoading(false);
  }

  async function loadGameClock(gameId: string) {
    const { data, error } = await supabase
      .from("broadcast_game_clocks")
      .select("*")
      .eq("game_id", gameId)
      .maybeSingle();

    if (error) {
      showMessage(`Could not load game clock: ${error.message}`, true);
      return;
    }

    setClockGameId(gameId);

    if (data) {
      const clock = data as GameClock;

      setGameClock(clock);
      setClockDisplay(getClockTimes(clock));
      setClockMinutes(String(Number(clock.initial_time_ms) / 60000));
      setClockIncrement(String(Number(clock.increment_ms) / 1000));
      setClockDelay(String(Number(clock.delay_ms) / 1000));
      setClockType(clock.time_control_type);
    } else {
      setGameClock(null);
      setClockDisplay({ white: 2700000, black: 2700000 });
      flagRequestRef.current = null;
    }
  }

  async function openMoveEntry(gameId: string) {
    if (expandedMoveGameId === gameId) {
      setExpandedMoveGameId(null);
      setMoveInput("");
      setEditingMoveId(null);
      return;
    }

    setExpandedMoveGameId(gameId);
    setMoveInput("");
    setEditingMoveId(null);

    await Promise.all([
      loadMoves(gameId),
      loadGameClock(gameId),
    ]);
  }

  async function syncGamePosition(gameId: string, chess: Chess) {
    const { error } = await supabase
      .from("broadcast_games")
      .update({
        pgn: chess.pgn(),
        current_fen: chess.fen(),
      })
      .eq("id", gameId);

    if (error) {
      throw new Error(
        `Move records changed, but game PGN/FEN could not be updated: ${error.message}`
      );
    }
  }

  async function saveClock(clock: GameClock) {
    const { error } = await supabase
      .from("broadcast_game_clocks")
      .upsert(
        {
          ...clock,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "game_id" }
      );

    if (error) throw error;

    setGameClock(clock);
    setClockGameId(clock.game_id);
    setClockDisplay(getClockTimes(clock));
  }

  async function createGameClock(game: Game) {
    const minutes = Number(clockMinutes);
    const increment = Number(clockIncrement);
    const delay = Number(clockDelay);

    if (
      !Number.isFinite(minutes) ||
      minutes <= 0 ||
      !Number.isInteger(minutes) ||
      !Number.isFinite(increment) ||
      increment < 0 ||
      !Number.isFinite(delay) ||
      delay < 0
    ) {
      return showMessage("Enter valid time-control values.", true);
    }

    setClockBusy(true);

    try {
      const initial = minutes * 60000;

      const clock: GameClock = {
        game_id: game.id,
        initial_time_ms: initial,
        increment_ms:
          clockType === "increment" ? increment * 1000 : 0,
        white_time_ms: initial,
        black_time_ms: initial,
        active_color: "white",
        is_running: false,
        running_since: null,
        flagged_color: null,
        time_control_type: clockType,
        delay_ms:
          clockType === "delay" || clockType === "bronstein"
            ? delay * 1000
            : 0,
      };

      await saveClock(clock);
      flagRequestRef.current = null;
      showMessage("Game clock configured successfully.");
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "Could not configure clock.",
        true
      );
    } finally {
      setClockBusy(false);
    }
  }

  async function startGameClock() {
    if (!gameClock || gameClock.flagged_color) return;

    const times = getClockTimes(gameClock);
    const remaining =
      gameClock.active_color === "white" ? times.white : times.black;

    if (remaining <= 0) return;

    setClockBusy(true);

    try {
      await saveClock({
        ...gameClock,
        white_time_ms: times.white,
        black_time_ms: times.black,
        is_running: true,
        running_since: new Date().toISOString(),
      });

      showMessage("Clock started.");
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "Could not start clock.",
        true
      );
    } finally {
      setClockBusy(false);
    }
  }

  async function pauseGameClock() {
    if (!gameClock) return;

    const times = getClockTimes(gameClock);

    setClockBusy(true);

    try {
      const activeRemaining =
        gameClock.active_color === "white" ? times.white : times.black;

      const flagged =
        activeRemaining <= 0 ? gameClock.active_color : null;

      await saveClock({
        ...gameClock,
        white_time_ms: times.white,
        black_time_ms: times.black,
        is_running: false,
        running_since: null,
        flagged_color: flagged,
      });

      if (flagged) {
        flagRequestRef.current = gameClock.game_id;
        showMessage(`${flagged.toUpperCase()} has run out of time.`, true);
      } else {
        showMessage("Clock paused.");
      }
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "Could not pause clock.",
        true
      );
    } finally {
      setClockBusy(false);
    }
  }

  async function advanceClockAfterMove(
    gameId: string,
    mover: "w" | "b"
  ) {
    const { data, error } = await supabase
      .from("broadcast_game_clocks")
      .select("*")
      .eq("game_id", gameId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return;

    const clock = data as GameClock;
    const moverColor = mover === "w" ? "white" : "black";

    if (!clock.is_running || clock.active_color !== moverColor) {
      return;
    }

    const times = getClockTimes(clock);
    const remaining =
      moverColor === "white" ? times.white : times.black;

    if (remaining <= 0) {
      const flagged: GameClock = {
        ...clock,
        white_time_ms: times.white,
        black_time_ms: times.black,
        is_running: false,
        running_since: null,
        flagged_color: moverColor,
      };

      await saveClock(flagged);
      flagRequestRef.current = gameId;

      showMessage(
        `${moverColor.toUpperCase()} has run out of time. Confirm the result with the arbiter.`,
        true
      );
      return;
    }

    const increment =
      clock.time_control_type === "increment"
        ? Number(clock.increment_ms)
        : 0;

    if (moverColor === "white") {
      times.white += increment;
    } else {
      times.black += increment;
    }

    const nextClock: GameClock = {
      ...clock,
      white_time_ms: times.white,
      black_time_ms: times.black,
      active_color: moverColor === "white" ? "black" : "white",
      is_running: true,
      running_since: new Date().toISOString(),
      flagged_color: null,
    };

    await saveClock(nextClock);
  }

  async function resetGameClock() {
    if (!gameClock) return;

    if (
      !window.confirm(
        "Reset both clocks to their starting times and stop the clock?"
      )
    ) return;

    setClockBusy(true);

    try {
      await saveClock({
        ...gameClock,
        white_time_ms: gameClock.initial_time_ms,
        black_time_ms: gameClock.initial_time_ms,
        active_color: "white",
        is_running: false,
        running_since: null,
        flagged_color: null,
      });

      flagRequestRef.current = null;
      showMessage("Clock reset.");
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "Could not reset clock.",
        true
      );
    } finally {
      setClockBusy(false);
    }
  }

  async function addMove(game: Game) {
    const notation = moveInput.trim();

    if (!notation) {
      return showMessage(
        "Enter a move in SAN notation, e.g. e4, Nf3 or O-O.",
        true
      );
    }

    if (game.status === "completed") {
      return showMessage(
        "Reopen this completed game before entering moves.",
        true
      );
    }

    setMoveSaving(true);
    setMoveSyncStatus("saving");
    showMessage("");

    try {
      if (!navigator.onLine) {
        throw new Error(
          "You are offline. Your move is kept as a draft; reconnect before saving."
        );
      }

      const { data, error } = await supabase
        .from("broadcast_moves")
        .select("id, ply, move_number, san, uci, fen_after")
        .eq("game_id", game.id)
        .order("ply", { ascending: true });

      if (error) throw error;

      const latest = (data ?? []) as BroadcastMove[];
      const previous = latest[latest.length - 1];

      if (previous && previous.san === notation) {
        const confirmedPosition = replayMoves(latest);
        await syncGamePosition(game.id, confirmedPosition);

        setMoveInput("");
        setMoveSyncStatus("saved");
        showMessage(
          `Confirmed ${previous.san} was already saved. No duplicate was created.`
        );

        await loadMoves(game.id);
        return;
      }

      const chess = replayMoves(latest);
      const mover = chess.turn();
      const move = chess.move(notation);

      if (!move) {
        throw new Error("That move is illegal in the current position.");
      }

      const ply = latest.length + 1;

      const { error: insertError } = await supabase
        .from("broadcast_moves")
        .insert({
          game_id: game.id,
          ply,
          move_number: Math.ceil(ply / 2),
          san: move.san,
          uci: `${move.from}${move.to}${move.promotion ?? ""}`,
          fen_after: chess.fen(),
          source: "manual",
          is_verified: true,
        });

      if (insertError) throw insertError;

      await syncGamePosition(game.id, chess);
      await advanceClockAfterMove(game.id, mover);

      setMoveInput("");
      setMoveSyncStatus("saved");

      showMessage(
        `Saved ${Math.ceil(ply / 2)}${ply % 2 ? "." : "..."} ${move.san}.`
      );

      await loadMoves(game.id);
    } catch (error) {
      setMoveSyncStatus("error");
      showMessage(
        error instanceof Error
          ? error.message
          : "Could not save move. Your draft has been kept.",
        true
      );
    } finally {
      setMoveSaving(false);
    }
  }

  async function saveMoveAudit(
    gameId: string,
    row: BroadcastMove,
    action: "undo" | "correct",
    newSan: string | null
  ) {
    const { error } = await supabase
      .from("broadcast_move_edits")
      .insert({
        game_id: gameId,
        move_id: row.id,
        ply: row.ply,
        action,
        old_san: row.san,
        new_san: newSan,
        old_uci: row.uci,
      });

    if (error) {
      throw new Error(
        `Could not write move audit record; no move was changed. ${error.message}`
      );
    }
  }

  async function undoLastMove(game: Game) {
    if (game.status === "completed") {
      return showMessage(
        "Reopen the completed game before editing moves.",
        true
      );
    }

    if (!moveRows.length) return;

    const ordered = [...moveRows].sort((a, b) => a.ply - b.ply);
    const last = ordered[ordered.length - 1];

    if (!window.confirm(`Undo ${last.san} (ply ${last.ply})?`)) return;

    setMoveSaving(true);
    showMessage("");

    try {
      const chess = replayMoves(ordered.slice(0, -1));

      await saveMoveAudit(game.id, last, "undo", null);

      const { error } = await supabase
        .from("broadcast_moves")
        .delete()
        .eq("id", last.id)
        .eq("game_id", game.id);

      if (error) throw error;

      await syncGamePosition(game.id, chess);

      showMessage(`Undid ${last.san}.`);
      await loadMoves(game.id);
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "Undo failed.",
        true
      );
      await loadMoves(game.id);
    } finally {
      setMoveSaving(false);
    }
  }

  async function correctMove(game: Game, row: BroadcastMove) {
    if (game.status === "completed") {
      return showMessage(
        "Reopen the completed game before editing moves.",
        true
      );
    }

    const notation = replacementMove.trim();

    if (!notation) {
      return showMessage(
        "Enter the replacement move in SAN notation.",
        true
      );
    }

    setMoveSaving(true);
    showMessage("");

    try {
      const { data, error } = await supabase
        .from("broadcast_moves")
        .select("id, ply, move_number, san, uci, fen_after")
        .eq("game_id", game.id)
        .order("ply", { ascending: true });

      if (error) throw error;

      const ordered = (data ?? []) as BroadcastMove[];
      const index = ordered.findIndex((item) => item.id === row.id);

      if (index < 0) {
        throw new Error("This move has changed. Refresh and try again.");
      }

      const chess = new Chess();

      for (let i = 0; i < index; i++) {
        try {
          chess.move(ordered[i].san);
        } catch {
          throw new Error(
            `Earlier move ${ordered[i].san} at ply ${ordered[i].ply} is invalid.`
          );
        }
      }

      const first = chess.move(notation);

      if (!first) {
        throw new Error("The replacement move is illegal in this position.");
      }

      const rebuilt: Array<{
        row: BroadcastMove;
        ply: number;
        move_number: number;
        san: string;
        uci: string;
        fen_after: string;
      }> = [];

      const firstPly = index + 1;

      rebuilt.push({
        row: ordered[index],
        ply: firstPly,
        move_number: Math.ceil(firstPly / 2),
        san: first.san,
        uci: `${first.from}${first.to}${first.promotion ?? ""}`,
        fen_after: chess.fen(),
      });

      for (let i = index + 1; i < ordered.length; i++) {
        let move;

        try {
          move = chess.move(ordered[i].san);
        } catch {
          throw new Error(
            `This correction makes later move ${ordered[i].san} at ply ${ordered[i].ply} illegal. No changes were saved.`
          );
        }

        const ply = i + 1;

        rebuilt.push({
          row: ordered[i],
          ply,
          move_number: Math.ceil(ply / 2),
          san: move.san,
          uci: `${move.from}${move.to}${move.promotion ?? ""}`,
          fen_after: chess.fen(),
        });
      }

      await saveMoveAudit(game.id, row, "correct", first.san);

      // Move existing plies out of the way before assigning new values.
      for (let i = 0; i < rebuilt.length; i++) {
        const { error: tempError } = await supabase
          .from("broadcast_moves")
          .update({ ply: 1000000000 + i })
          .eq("id", rebuilt[i].row.id)
          .eq("game_id", game.id);

        if (tempError) throw tempError;
      }

      for (const item of rebuilt) {
        const { error: updateError } = await supabase
          .from("broadcast_moves")
          .update({
            ply: item.ply,
            move_number: item.move_number,
            san: item.san,
            uci: item.uci,
            fen_after: item.fen_after,
          })
          .eq("id", item.row.id)
          .eq("game_id", game.id);

        if (updateError) throw updateError;
      }

      await syncGamePosition(game.id, chess);

      setEditingMoveId(null);
      setReplacementMove("");

      showMessage(
        `Corrected ply ${row.ply} to ${first.san}; later moves replayed successfully.`
      );

      await loadMoves(game.id);
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "Correction failed.",
        true
      );
      await loadMoves(game.id);
    } finally {
      setMoveSaving(false);
    }
  }

  const liveCount = games.filter((g) => g.status === "live").length;
  const pausedCount = games.filter((g) => g.status === "paused").length;
  const completedCount = games.filter((g) => g.status === "completed").length;
  const publishedCount = games.filter((g) => g.is_published).length;
  const unpublishedCount = games.length - publishedCount;

  const filteredGames = useMemo(() => {
    const term = search.trim().toLowerCase();

    return games
      .filter((game) => {
        const matchesSearch =
          !term ||
          game.white_player?.toLowerCase().includes(term) ||
          game.black_player?.toLowerCase().includes(term) ||
          String(game.board_number).includes(term) ||
          game.id.toLowerCase().includes(term);

        const matchesStatus =
          statusFilter === "all" ||
          (statusFilter === "scheduled"
            ? !["live", "paused", "completed"].includes(game.status)
            : game.status === statusFilter);

        const matchesPublish =
          publishFilter === "all" ||
          (publishFilter === "published" && game.is_published) ||
          (publishFilter === "unpublished" && !game.is_published);

        return (
          matchesSearch &&
          matchesStatus &&
          matchesPublish &&
          (roundFilter === "all" || game.round_id === roundFilter)
        );
      })
      .sort(
        (a, b) =>
          (roundNames.get(a.round_id) ?? 0) -
            (roundNames.get(b.round_id) ?? 0) ||
          a.board_number - b.board_number
      );
  }, [
    games,
    search,
    statusFilter,
    publishFilter,
    roundFilter,
    roundNames,
  ]);

  function statusClass(status: string) {
    if (status === "live") return "bg-green-500/15 text-green-400";
    if (status === "completed") return "bg-blue-500/15 text-blue-400";
    if (status === "paused") return "bg-yellow-500/15 text-yellow-300";
    return "bg-slate-700 text-slate-300";
  }

  function formatTime(value: string | null) {
    if (!value) return "Not started";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "Unknown"
      : date.toLocaleString();
  }

  return (
    <main className="min-h-screen bg-[#080f1c] px-4 py-10 text-white">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em] text-amber-400">
              Kanviont Chess
            </p>

            <h1 className="text-3xl font-black">
              Broadcast Control Centre
            </h1>

            <p className="mt-2 text-slate-400">
              Manage tournament boards, live games, results and public broadcasts.
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${
                  connectionStatus === "online"
                    ? "bg-green-500/10 text-green-400"
                    : connectionStatus === "offline"
                      ? "bg-red-500/10 text-red-300"
                      : "bg-amber-500/10 text-amber-300"
                }`}
              >
                <Wifi size={13} />
                {connectionStatus === "online"
                  ? "Connected · realtime active"
                  : connectionStatus === "offline"
                    ? "Offline · waiting for connection"
                    : "Reconnecting to broadcast service…"}
              </span>

              {lastUpdated && (
                <span className="text-slate-500">
                  · Last data refresh {lastUpdated.toLocaleTimeString()}
                </span>
              )}
            </div>
          </div>

          <button
            onClick={() => void loadGames()}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-3 font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </header>

        <section className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-5">
          {[
            { label: "Total games", value: games.length },
            { label: "Live games", value: liveCount },
            { label: "Paused", value: pausedCount },
            { label: "Completed", value: completedCount },
            { label: "Published", value: publishedCount },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-slate-800 bg-[#101b2b] p-5"
            >
              <p className="text-sm text-slate-400">{stat.label}</p>
              <p className="mt-2 text-3xl font-black">{stat.value}</p>
            </div>
          ))}
        </section>

        <section className="mb-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#101b2b] p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Public games</span>
              <Eye size={19} className="text-green-400" />
            </div>
            <p className="mt-2 text-2xl font-black">{publishedCount}</p>
            <p className="mt-1 text-xs text-slate-500">
              Visible to public viewers
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#101b2b] p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Private games</span>
              <EyeOff size={19} className="text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-black">{unpublishedCount}</p>
            <p className="mt-1 text-xs text-slate-500">
              Not currently published
            </p>
          </div>
        </section>

        {message && (
          <div
            role="status"
            className={`mb-6 flex items-start justify-between gap-3 rounded-xl border p-4 text-sm ${
              messageIsError
                ? "border-red-500/40 bg-red-950/30 text-red-200"
                : "border-slate-700 bg-slate-900 text-slate-200"
            }`}
          >
            <div className="flex items-start gap-2">
              {messageIsError && (
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
              )}
              <p>{message}</p>
            </div>

            <button
              onClick={() => setMessage("")}
              className="text-slate-400 hover:text-white"
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        <section className="mb-6 rounded-2xl border border-slate-800 bg-[#101b2b] p-5">
          <div className="mb-4 flex items-center gap-2 font-bold">
            <Filter size={18} className="text-amber-400" />
            Find and filter games
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <label className="relative md:col-span-2">
              <span className="sr-only">Search games</span>
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player, board or game ID..."
                className="w-full rounded-xl border border-slate-700 bg-[#080f1c] py-3 pl-10 pr-4 outline-none focus:border-amber-400"
              />
            </label>

            <select
              aria-label="Filter by round"
              value={roundFilter}
              onChange={(e) => setRoundFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400"
            >
              <option value="all">All rounds</option>
              {rounds.map((r) => (
                <option key={r.id} value={r.id}>
                  Round {r.round_number}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by game status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as StatusFilter)
              }
              className="rounded-xl border border-slate-700 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400"
            >
              <option value="all">All statuses</option>
              <option value="live">Live</option>
              <option value="paused">Paused</option>
              <option value="completed">Completed</option>
              <option value="scheduled">Scheduled</option>
            </select>

            <select
              aria-label="Filter by publication status"
              value={publishFilter}
              onChange={(e) =>
                setPublishFilter(e.target.value as PublishFilter)
              }
              className="rounded-xl border border-slate-700 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400 md:col-span-2"
            >
              <option value="all">All publishing states</option>
              <option value="published">Published</option>
              <option value="unpublished">Unpublished</option>
            </select>

            <button
              onClick={() => {
                setSearch("");
                setRoundFilter("all");
                setStatusFilter("all");
                setPublishFilter("all");
              }}
              className="rounded-xl border border-slate-700 px-4 py-3 font-semibold text-slate-300 hover:bg-slate-800 md:col-span-2"
            >
              Clear filters
            </button>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            Showing {filteredGames.length} of {games.length} games
          </p>
        </section>

        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <RefreshCw className="mx-auto mb-3 animate-spin" />
            Loading broadcast games...
          </div>
        ) : games.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#101b2b] p-12 text-center">
            <Radio className="mx-auto mb-4 text-slate-500" size={36} />
            <h2 className="text-xl font-bold">No broadcast games yet</h2>
            <p className="mt-2 text-slate-400">
              Create a broadcast round and add games to manage them here.
            </p>
            <a
              href="/broadcast/rounds"
              className="mt-6 inline-block rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-950 hover:bg-amber-300"
            >
              Manage rounds
            </a>
          </div>
        ) : filteredGames.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#101b2b] p-10 text-center">
            <Search className="mx-auto mb-3 text-slate-500" size={30} />
            <h2 className="font-bold">No matching games</h2>
            <p className="mt-2 text-sm text-slate-400">
              Try changing your search or filters.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredGames.map((game) => (
              <section
                key={game.id}
                className="rounded-2xl border border-slate-800 bg-[#101b2b] p-5"
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-lg bg-amber-400 px-3 py-2 font-black text-slate-950">
                      Board {game.board_number}
                    </span>

                    <span className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-300">
                      Round {roundNames.get(game.round_id) ?? "—"}
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${statusClass(game.status)}`}
                    >
                      {game.status.replaceAll("_", " ")}
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        game.is_published
                          ? "bg-green-500/10 text-green-400"
                          : "bg-slate-700 text-slate-400"
                      }`}
                    >
                      {game.is_published ? "PUBLIC" : "PRIVATE"}
                    </span>
                  </div>

                  <span className="text-xs text-slate-500">
                    ID: {game.id.slice(0, 8)}
                  </span>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block">
                    <span className="mb-2 block text-sm text-slate-400">
                      White player
                    </span>
                    <input
                      value={game.white_player ?? ""}
                      onChange={(e) =>
                        updateLocalGame(game.id, {
                          white_player: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm text-slate-400">
                      Black player
                    </span>
                    <input
                      value={game.black_player ?? ""}
                      onChange={(e) =>
                        updateLocalGame(game.id, {
                          black_player: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm text-slate-400">
                      Board number
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={game.board_number}
                      onChange={(e) =>
                        updateLocalGame(game.id, {
                          board_number: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm text-slate-400">
                      Result
                    </span>
                    <select
                      value={game.result ?? "*"}
                      onChange={(e) =>
                        updateLocalGame(game.id, {
                          result: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-[#080f1c] px-4 py-3 outline-none focus:border-amber-400"
                    >
                      <option value="*">Not decided</option>
                      <option value="1-0">White wins (1-0)</option>
                      <option value="0-1">Black wins (0-1)</option>
                      <option value="1/2-1/2">Draw (½-½)</option>
                    </select>
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <Clock size={14} />
                  Started: {formatTime(game.started_at)}
                  {game.completed_at && (
                    <span>
                      · Completed: {formatTime(game.completed_at)}
                    </span>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-800 pt-5">
                  <button
                    onClick={() => void saveGame(game)}
                    disabled={busyId === game.id}
                    className="flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                  >
                    <Save size={16} />
                    Save changes
                  </button>

                  {game.status !== "completed" ? (
                    <>
                      {game.status === "live" ? (
                        <button
                          onClick={() => void pauseGame(game)}
                          disabled={busyId === game.id}
                          className="flex items-center gap-2 rounded-xl border border-yellow-500/40 px-4 py-2.5 font-semibold text-yellow-300 hover:bg-yellow-500/10 disabled:opacity-50"
                        >
                          <Pause size={16} />
                          Pause
                        </button>
                      ) : (
                        <button
                          onClick={() => void startGame(game)}
                          disabled={busyId === game.id}
                          className="flex items-center gap-2 rounded-xl border border-green-500/40 px-4 py-2.5 font-semibold text-green-300 hover:bg-green-500/10 disabled:opacity-50"
                        >
                          <Play size={16} />
                          {game.started_at ? "Resume" : "Start game"}
                        </button>
                      )}

                      <button
                        onClick={() => void completeGame(game)}
                        disabled={busyId === game.id}
                        className="flex items-center gap-2 rounded-xl border border-blue-500/40 px-4 py-2.5 font-semibold text-blue-300 hover:bg-blue-500/10 disabled:opacity-50"
                      >
                        <CheckCircle size={16} />
                        Complete
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => void reopenGame(game)}
                      disabled={busyId === game.id}
                      className="flex items-center gap-2 rounded-xl border border-amber-500/40 px-4 py-2.5 font-semibold text-amber-300 hover:bg-amber-500/10 disabled:opacity-50"
                    >
                      <RotateCcw size={16} />
                      Reopen game
                    </button>
                  )}

                  <button
                    onClick={() => void togglePublish(game)}
                    disabled={busyId === game.id}
                    className="flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 font-semibold hover:bg-slate-800 disabled:opacity-50"
                  >
                    {game.is_published ? (
                      <>
                        <EyeOff size={16} />
                        Unpublish
                      </>
                    ) : (
                      <>
                        <Eye size={16} />
                        Publish
                      </>
                    )}
                  </button>

                  <a
                    href={`/broadcast/games/${game.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 font-semibold hover:bg-slate-800"
                  >
                    <ExternalLink size={16} />
                    View game
                  </a>
                </div>

                <div className="mt-4 border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    onClick={() => void openMoveEntry(game.id)}
                    className="flex w-full items-center justify-between rounded-xl border border-amber-400/30 bg-amber-400/5 px-4 py-3 text-left font-semibold text-amber-300 hover:bg-amber-400/10"
                  >
                    <span className="flex items-center gap-2">
                      <Radio size={17} />
                      Enter and manage game moves
                    </span>

                    {expandedMoveGameId === game.id ? (
                      <ChevronUp size={18} />
                    ) : (
                      <ChevronDown size={18} />
                    )}
                  </button>

                  {expandedMoveGameId === game.id && (
                    <div className="mt-4 rounded-xl border border-slate-700 bg-[#080f1c] p-4">
                      {/* GAME CLOCK */}
                      <div className="mb-5 rounded-xl border border-amber-400/30 bg-[#101b2b] p-4">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                          <h3 className="flex items-center gap-2 font-bold text-amber-300">
                            <Clock size={18} />
                            Game clock
                          </h3>

                          <span className="text-xs text-slate-400">
                            {gameClock?.game_id === game.id
                              ? gameClock.is_running
                                ? "RUNNING"
                                : gameClock.flagged_color
                                  ? "FLAGGED"
                                  : "PAUSED"
                              : "NOT CONFIGURED"}
                          </span>
                        </div>

                        {gameClock?.game_id !== game.id ? (
                          <div className="space-y-3">
                            <label className="block text-sm text-slate-300">
                              Starting time (minutes)
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={clockMinutes}
                                onChange={(e) => setClockMinutes(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080f1c] p-3"
                              />
                            </label>

                            <label className="block text-sm text-slate-300">
                              Time-control type
                              <select
                                value={clockType}
                                onChange={(e) =>
                                  setClockType(
                                    e.target.value as GameClock["time_control_type"]
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080f1c] p-3"
                              >
                                <option value="standard">Standard</option>
                                <option value="increment">Fischer increment</option>
                                <option value="delay">Simple delay</option>
                                <option value="bronstein">Bronstein delay</option>
                              </select>
                            </label>

                            {clockType === "increment" && (
                              <label className="block text-sm text-slate-300">
                                Increment (seconds)
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={clockIncrement}
                                  onChange={(e) => setClockIncrement(e.target.value)}
                                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080f1c] p-3"
                                />
                              </label>
                            )}

                            {(clockType === "delay" ||
                              clockType === "bronstein") && (
                              <label className="block text-sm text-slate-300">
                                Delay (seconds)
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={clockDelay}
                                  onChange={(e) => setClockDelay(e.target.value)}
                                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080f1c] p-3"
                                />
                              </label>
                            )}

                            <button
                              onClick={() => void createGameClock(game)}
                              disabled={clockBusy}
                              className="rounded-lg bg-amber-400 px-4 py-3 font-bold text-slate-950 disabled:opacity-50"
                            >
                              {clockBusy ? "Setting up..." : "Set up clock"}
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 gap-3">
                              <div
                                className={`rounded-xl p-4 text-center ${
                                  gameClock.active_color === "white" &&
                                  gameClock.is_running
                                    ? "bg-amber-400/20 ring-2 ring-amber-400"
                                    : "bg-slate-900"
                                }`}
                              >
                                <p className="text-sm text-slate-400">WHITE</p>
                                <p className="mt-2 font-mono text-3xl font-black">
                                  {formatClock(clockDisplay.white)}
                                </p>
                              </div>

                              <div
                                className={`rounded-xl p-4 text-center ${
                                  gameClock.active_color === "black" &&
                                  gameClock.is_running
                                    ? "bg-amber-400/20 ring-2 ring-amber-400"
                                    : "bg-slate-900"
                                }`}
                              >
                                <p className="text-sm text-slate-400">BLACK</p>
                                <p className="mt-2 font-mono text-3xl font-black">
                                  {formatClock(clockDisplay.black)}
                                </p>
                              </div>
                            </div>

                            {gameClock.flagged_color && (
                              <p className="mt-3 text-center font-bold text-red-400">
                                {gameClock.flagged_color.toUpperCase()} FLAGGED
                              </p>
                            )}

                            <div className="mt-4 flex flex-wrap gap-2">
                              {!gameClock.is_running ? (
                                <button
                                  onClick={() => void startGameClock()}
                                  disabled={
                                    clockBusy || !!gameClock.flagged_color
                                  }
                                  className="rounded-lg bg-green-600 px-4 py-2 font-bold disabled:opacity-50"
                                >
                                  Start clock
                                </button>
                              ) : (
                                <button
                                  onClick={() => void pauseGameClock()}
                                  disabled={clockBusy}
                                  className="rounded-lg bg-yellow-600 px-4 py-2 font-bold disabled:opacity-50"
                                >
                                  Pause clock
                                </button>
                              )}

                              <button
                                onClick={() => void resetGameClock()}
                                disabled={clockBusy}
                                className="rounded-lg border border-slate-600 px-4 py-2"
                              >
                                Reset clock
                              </button>
                            </div>

                            <p className="mt-3 text-xs text-slate-500">
                              {gameClock.time_control_type} ·{" "}
                              {Number(gameClock.initial_time_ms) / 60000} minutes
                              {Number(gameClock.increment_ms) > 0
                                ? ` + ${Number(gameClock.increment_ms) / 1000}s`
                                : ""}
                              {Number(gameClock.delay_ms) > 0
                                ? ` · ${Number(gameClock.delay_ms) / 1000}s delay`
                                : ""}
                            </p>

                            <p className="mt-2 text-xs text-slate-500">
                              The clock switches after a successfully saved move.
                              Undoing or correcting a move does not reverse clock time.
                              Starting a game starts its configured clock; pausing or
                              completing a game stops it.
                            </p>
                          </>
                        )}
                      </div>

                      {/* MOVE ENTRY AND CORRECTION */}
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-bold">
                            Move entry, correction & undo
                          </h3>
                          <p className="mt-1 text-xs text-slate-400">
                            Enter legal SAN moves, correct an earlier move, or undo the latest move.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">
                            {moveRows.length} plies saved
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-xs ${
                              moveSyncStatus === "saved"
                                ? "bg-green-500/10 text-green-400"
                                : moveSyncStatus === "error"
                                  ? "bg-red-500/10 text-red-300"
                                  : moveSyncStatus === "saving"
                                    ? "bg-amber-500/10 text-amber-300"
                                    : moveSyncStatus === "draft"
                                      ? "bg-amber-500/10 text-amber-300"
                                      : "bg-slate-800 text-slate-400"
                            }`}
                          >
                            {moveSyncStatus === "saved"
                              ? "Saved"
                              : moveSyncStatus === "error"
                                ? "Not synced · draft kept"
                                : moveSyncStatus === "saving"
                                  ? "Saving…"
                                  : moveSyncStatus === "draft"
                                    ? "Draft on this device"
                                    : "In sync"}
                          </span>
                        </div>
                      </div>

                      {movesLoading ? (
                        <p className="py-4 text-sm text-slate-400">
                          Loading saved moves...
                        </p>
                      ) : (
                        <div className="mb-4 max-h-48 space-y-2 overflow-y-auto rounded-lg border border-slate-800 bg-black/20 p-3">
                          {moveRows.length === 0 ? (
                            <p className="text-sm text-slate-500">
                              No moves recorded yet. White moves first.
                            </p>
                          ) : (
                            moveRows.map((row) => (
                              <div
                                key={row.id}
                                className="rounded-lg border border-slate-800 bg-[#101b2b] p-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-sm">
                                    <span className="mr-2 text-slate-500">
                                      {row.move_number}
                                      {row.ply % 2 ? "." : "..."}
                                    </span>
                                    <strong>{row.san}</strong>
                                  </span>

                                  <button
                                    type="button"
                                    disabled={
                                      moveSaving || game.status === "completed"
                                    }
                                    onClick={() => {
                                      setEditingMoveId(
                                        editingMoveId === row.id ? null : row.id
                                      );
                                      setReplacementMove("");
                                    }}
                                    className="flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-800 disabled:opacity-40"
                                  >
                                    <Pencil size={13} />
                                    Correct
                                  </button>
                                </div>

                                {editingMoveId === row.id && (
                                  <form
                                    className="mt-3 flex flex-col gap-2 sm:flex-row"
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      void correctMove(game, row);
                                    }}
                                  >
                                    <input
                                      value={replacementMove}
                                      onChange={(e) =>
                                        setReplacementMove(e.target.value)
                                      }
                                      placeholder={`Replacement SAN for ${row.ply % 2 ? "White" : "Black"}, e.g. Nf3`}
                                      disabled={moveSaving}
                                      className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#080f1c] px-3 py-2 text-sm outline-none focus:border-amber-400"
                                    />

                                    <button
                                      type="submit"
                                      disabled={
                                        moveSaving || !replacementMove.trim()
                                      }
                                      className="flex items-center justify-center gap-1 rounded-lg bg-amber-400 px-3 py-2 text-sm font-bold text-slate-950 disabled:opacity-50"
                                    >
                                      <Check size={14} />
                                      Apply
                                    </button>

                                    <button
                                      type="button"
                                      disabled={moveSaving}
                                      onClick={() => {
                                        setEditingMoveId(null);
                                        setReplacementMove("");
                                      }}
                                      className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-sm"
                                    >
                                      <X size={14} />
                                      Cancel
                                    </button>
                                  </form>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      )}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void addMove(game);
                        }}
                        className="flex flex-col gap-2 sm:flex-row"
                      >
                        <label className="min-w-0 flex-1">
                          <span className="sr-only">Move in SAN notation</span>
                          <input
                            value={moveInput}
                            onChange={(e) => setMoveInput(e.target.value)}
                            placeholder="Enter next move, e.g. e4"
                            autoComplete="off"
                            disabled={
                              moveSaving || game.status === "completed"
                            }
                            className="w-full rounded-xl border border-slate-700 bg-[#101b2b] px-4 py-3 outline-none focus:border-amber-400 disabled:opacity-50"
                          />
                        </label>

                        <button
                          type="submit"
                          disabled={
                            moveSaving ||
                            game.status === "completed" ||
                            !moveInput.trim()
                          }
                          className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Send size={16} />
                          {moveSaving ? "Saving..." : "Save move"}
                        </button>
                      </form>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                        <p className="text-xs text-slate-500">
                          Corrections replay and validate all later moves. Audit history is recorded. Typed move drafts are kept on this device until confirmed saved.
                        </p>

                        <button
                          type="button"
                          onClick={() => void undoLastMove(game)}
                          disabled={
                            moveSaving ||
                            movesLoading ||
                            moveRows.length === 0 ||
                            game.status === "completed"
                          }
                          className="flex items-center gap-2 rounded-lg border border-red-500/40 px-4 py-2.5 text-sm font-semibold text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <RotateCcw size={15} />
                          {moveSaving ? "Updating..." : "Undo last move"}
                        </button>
                      </div>

                      {game.status === "completed" && (
                        <p className="mt-2 text-xs text-amber-300">
                          Reopen this game before editing its moves.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {busyId === game.id && (
                  <p className="mt-3 text-xs text-amber-400">
                    Saving changes...
                  </p>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}