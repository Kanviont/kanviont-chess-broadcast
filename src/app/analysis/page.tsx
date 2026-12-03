
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { Chess, type Square as ChessSquare } from "chess.js";
import {
  Upload,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  FlipHorizontal,
  BrainCircuit,
  FileText,
  Square as StopIcon,
  Grip,
  Maximize2,
  Minimize2,
  Menu,
  X,
  FolderOpen,
  ClipboardList,
} from "lucide-react";
import { StockfishEngine, StockfishInfo } from "@/lib/stockfish";
import GameReviewPanel from "@/components/analysis/GameReviewPanel";
import SaveAnalysisPanel from "@/components/analysis/SaveAnalysisPanel";
import SavedAnalysisLibrary from "@/components/analysis/SavedAnalysisLibrary";

type MoveItem = {
  san: string;
  color: "w" | "b";
};

type Variation = {
  multipv: number;
  score: string;
  san: string;
  pv: string[];
};

type PromotionRequest = {
  from: string;
  to: string;
};

type WorkspaceSection = "analysis" | "review" | "import" | "saved";

const START_FEN = new Chess().fen();

function uciToSan(fen: string, pv: string[]): string {
  try {
    const chess = new Chess(fen);
    const san: string[] = [];

    for (const uci of pv) {
      if (uci.length < 4) break;

      const move = chess.move({
        from: uci.slice(0, 2) as ChessSquare,
        to: uci.slice(2, 4) as ChessSquare,
        ...(uci[4] ? { promotion: uci[4] } : {}),
      });

      if (!move) break;
      san.push(move.san);
    }

    return san
      .map((move, index) =>
        index % 2 === 0
          ? `${Math.floor(index / 2) + 1}. ${move}`
          : move
      )
      .join(" ");
  } catch {
    return "";
  }
}

function scoreText(info: StockfishInfo, turn: "w" | "b") {
  if (info.scoreMate !== undefined) {
    const mate = turn === "w" ? info.scoreMate : -info.scoreMate;
    return mate > 0 ? `M${mate}` : `-M${Math.abs(mate)}`;
  }

  if (info.scoreCp === undefined) return "—";

  const score = (turn === "w" ? info.scoreCp : -info.scoreCp) / 100;
  return `${score > 0 ? "+" : ""}${score.toFixed(2)}`;
}

export default function AnalysisPage() {
  const engineRef = useRef<StockfishEngine | null>(null);
  const currentFenRef = useRef(START_FEN);
  const searchIdRef = useRef(0);
  const boardStageRef = useRef<HTMLElement | null>(null);
  const reviewRunningRef = useRef(false);

  const [positions, setPositions] = useState<string[]>([START_FEN]);
  const [moves, setMoves] = useState<MoveItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [selected, setSelected] = useState<string | null>(null);
  const [draggedSquare, setDraggedSquare] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [promotionRequest, setPromotionRequest] =
    useState<PromotionRequest | null>(null);

  const [pgn, setPgn] = useState("");
  const [fenInput, setFenInput] = useState("");

  const [engineReady, setEngineReady] = useState(false);
  const [engineLoading, setEngineLoading] = useState(true);
  const [engineError, setEngineError] = useState("");

  const [analyzing, setAnalyzing] = useState(false);
  const [engineEnabled, setEngineEnabled] = useState(true);
  const [engineInfo, setEngineInfo] = useState<StockfishInfo>({});
  const [variations, setVariations] = useState<Variation[]>([]);
  const [bestMove, setBestMove] = useState("");
  const [depth, setDepth] = useState(14);
  const [message, setMessage] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reviewRunning, setReviewRunning] = useState(false);

  const [activeSection, setActiveSection] =
    useState<WorkspaceSection>("analysis");
  const [menuOpen, setMenuOpen] = useState(false);

  const currentFen = positions[currentIndex] || START_FEN;

  const game = useMemo(() => {
    try {
      return new Chess(currentFen);
    } catch {
      return new Chess();
    }
  }, [currentFen]);

  const board = game.board();
  const turn = game.turn();

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(
        document.fullscreenElement === boardStageRef.current
      );
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener(
        "fullscreenchange",
        handleFullscreenChange
      );
    };
  }, []);

  const toggleFullscreen = async () => {
    const element = boardStageRef.current;
    if (!element) return;

    try {
      if (document.fullscreenElement === element) {
        await document.exitFullscreen();
      } else if (!document.fullscreenElement && element.requestFullscreen) {
        await element.requestFullscreen();
      }
    } catch {
      setMessage("Fullscreen could not be opened by this browser.");
    }
  };

  useEffect(() => {
    currentFenRef.current = currentFen;
  }, [currentFen]);

  // Stockfish setup
  useEffect(() => {
    let mounted = true;

    const engine = new StockfishEngine({
      onInfo: (info) => {
        if (!mounted || reviewRunningRef.current) return;

        const fen = currentFenRef.current;

        if ((info.multipv ?? 1) === 1) {
          setEngineInfo(info);
        }

        if (info.pv?.length) {
          const san = uciToSan(fen, info.pv);

          if (san) {
            setVariations((previous) => {
              const next = previous.filter(
                (line) => line.multipv !== (info.multipv ?? 1)
              );

              next.push({
                multipv: info.multipv ?? 1,
                score: scoreText(info, new Chess(fen).turn()),
                san,
                pv: info.pv ?? [],
              });

              return next.sort((a, b) => a.multipv - b.multipv);
            });

            if ((info.multipv ?? 1) === 1) {
              const position = new Chess(fen);
              const uci = info.pv[0];

              if (uci && uci.length >= 4) {
                const move = position.move({
                  from: uci.slice(0, 2) as ChessSquare,
                  to: uci.slice(2, 4) as ChessSquare,
                  ...(uci[4] ? { promotion: uci[4] } : {}),
                });

                setBestMove(move?.san ?? "");
              }
            }
          }
        }
      },
      onError: (error) => {
        if (!mounted) return;
        setEngineError(error.message);
        setEngineLoading(false);
        setAnalyzing(false);
      },
    });

    engineRef.current = engine;

    engine
      .init()
      .then(() => {
        if (!mounted) return;
        setEngineReady(true);
        setEngineLoading(false);
        setEngineError("");
      })
      .catch((error) => {
        if (!mounted) return;
        setEngineError(
          error instanceof Error
            ? error.message
            : "Could not initialise Stockfish."
        );
        setEngineLoading(false);
      });

    return () => {
      mounted = false;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const legalMoves = useMemo(() => {
    if (!selected) return [];

    try {
      return game.moves({
        square: selected as ChessSquare,
        verbose: true,
      });
    } catch {
      return [];
    }
  }, [game, selected]);

  const legalTargets = legalMoves.map((move) => move.to);

  const resetAnalysis = useCallback(() => {
    searchIdRef.current += 1;
    engineRef.current?.stop();
    setAnalyzing(false);
    setBestMove("");
    setEngineInfo({});
    setVariations([]);
  }, []);

  const handleReviewStateChange = useCallback((running: boolean) => {
    reviewRunningRef.current = running;

    if (running) {
      searchIdRef.current += 1;
      engineRef.current?.stop();
      setAnalyzing(false);
      setEngineInfo({});
      setVariations([]);
      setBestMove("");
    }

    setReviewRunning(running);
  }, []);

  const updatePosition = useCallback(
    (fenList: string[], moveList: MoveItem[]) => {
      resetAnalysis();
      setPositions(fenList);
      setMoves(moveList);
      setCurrentIndex(fenList.length - 1);
      setSelected(null);
      setDraggedSquare(null);
      setPromotionRequest(null);
      setMessage("");
    },
    [resetAnalysis]
  );

  const commitMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      try {
        const nextGame = new Chess(currentFen);

        const result = nextGame.move({
          from: from as ChessSquare,
          to: to as ChessSquare,
          ...(promotion ? { promotion } : {}),
        });

        const newPositions = positions.slice(0, currentIndex + 1);
        const newMoves = moves.slice(0, currentIndex);

        newPositions.push(nextGame.fen());
        newMoves.push({
          san: result.san,
          color: result.color,
        });

        updatePosition(newPositions, newMoves);
      } catch {
        setMessage("That move is not legal.");
      }
    },
    [currentFen, positions, moves, currentIndex, updatePosition]
  );

  const attemptMove = useCallback(
    (from: string, to: string) => {
      const position = new Chess(currentFen);

      const candidate = position
        .moves({ square: from as ChessSquare, verbose: true })
        .find((move) => move.to === to);

      if (!candidate) return false;

      if (candidate.flags.includes("p")) {
        setPromotionRequest({ from, to });
        return true;
      }

      commitMove(from, to);
      return true;
    },
    [currentFen, commitMove]
  );

  const handleSquareClick = (square: string) => {
    const piece = game.get(square as ChessSquare);

    if (selected) {
      if (square === selected) {
        setSelected(null);
        return;
      }

      if (legalTargets.includes(square as never)) {
        attemptMove(selected, square);
        return;
      }
    }

    if (piece && piece.color === turn) {
      setSelected(square);
    } else {
      setSelected(null);
    }
  };

  const handleDrop = (target: string) => {
    if (!draggedSquare) return;

    if (draggedSquare !== target) {
      attemptMove(draggedSquare, target);
    }

    setDraggedSquare(null);
    setSelected(null);
  };

  // Automatically analyse displayed positions
  useEffect(() => {
    if (!engineReady || !engineEnabled || reviewRunning) return;

    const engine = engineRef.current;
    if (!engine) return;

    const requestedFen = currentFen;
    const thisSearch = ++searchIdRef.current;

    engine.stop();
    setAnalyzing(true);
    setEngineInfo({});
    setVariations([]);
    setBestMove("");

    const timer = window.setTimeout(async () => {
      try {
        await engine.analyze(requestedFen, depth, 3);

        if (
          searchIdRef.current === thisSearch &&
          currentFenRef.current === requestedFen &&
          !reviewRunningRef.current
        ) {
          setMessage("Position analysed.");
        }
      } catch (error) {
        if (
          searchIdRef.current === thisSearch &&
          !reviewRunningRef.current
        ) {
          setMessage(
            error instanceof Error ? error.message : "Analysis failed."
          );
        }
      } finally {
        if (searchIdRef.current === thisSearch) {
          setAnalyzing(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);

      if (!reviewRunningRef.current) {
        engine.stop();
      }
    };
  }, [currentFen, depth, engineReady, engineEnabled, reviewRunning]);

  const stopAnalysis = () => {
    searchIdRef.current += 1;
    engineRef.current?.stop();
    setAnalyzing(false);
    setMessage("Analysis stopped.");
  };

  const loadPGN = () => {
    try {
      const loaded = new Chess();
      loaded.loadPgn(pgn);

      const headers = loaded.header();
      const initialFen = headers.FEN || START_FEN;
      const history = loaded.history({ verbose: true });
      const replay = new Chess(initialFen);

      const fenList = [initialFen];
      const moveList: MoveItem[] = [];

      for (const move of history) {
        const result = replay.move(move.san);
        fenList.push(replay.fen());
        moveList.push({ san: result.san, color: result.color });
      }

      updatePosition(fenList, moveList);
      setMessage(`Loaded ${history.length} moves successfully.`);
      setPgn("");
      setActiveSection("analysis");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? `Invalid PGN: ${error.message}`
          : "Could not read this PGN."
      );
    }
  };

  const loadFEN = () => {
    try {
      const test = new Chess(fenInput.trim());
      updatePosition([test.fen()], []);
      setMessage("Position loaded successfully.");
      setFenInput("");
      setActiveSection("analysis");
    } catch {
      setMessage("Invalid FEN. Please check the position.");
    }
  };

  const loadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setPgn(await file.text());
      setMessage(`Loaded file: ${file.name}. Press Import PGN.`);
    } catch {
      setMessage("Could not read the selected file.");
    }

    event.target.value = "";
  };

  const restart = () => {
    updatePosition([START_FEN], []);
    setPgn("");
    setFenInput("");
    setMessage("Board reset.");
  };

  const goBack = () => {
    if (currentIndex > 0) {
      resetAnalysis();
      setCurrentIndex((value) => value - 1);
      setSelected(null);
    }
  };

  const goForward = () => {
    if (currentIndex < positions.length - 1) {
      resetAnalysis();
      setCurrentIndex((value) => value + 1);
      setSelected(null);
    }
  };

  const whiteScore =
    engineInfo.scoreCp === undefined
      ? null
      : (turn === "w" ? engineInfo.scoreCp : -engineInfo.scoreCp) / 100;

  const displayScore = scoreText(engineInfo, turn);

  const files = flipped
    ? ["h", "g", "f", "e", "d", "c", "b", "a"]
    : ["a", "b", "c", "d", "e", "f", "g", "h"];

  const ranks = flipped
    ? [1, 2, 3, 4, 5, 6, 7, 8]
    : [8, 7, 6, 5, 4, 3, 2, 1];

  const bestMoveUci = variations[0]?.pv?.[0];

  const arrowSquares =
    bestMoveUci && bestMoveUci.length >= 4
      ? {
          from: bestMoveUci.slice(0, 2),
          to: bestMoveUci.slice(2, 4),
        }
      : null;

  const arrowPoint = (square: string) => {
    const fileIndex = files.indexOf(square[0]);
    const rankIndex = ranks.indexOf(Number(square[1]));

    return {
      x: fileIndex * 100 + 50,
      y: rankIndex * 100 + 50,
    };
  };

  const navigationItems: {
    id: WorkspaceSection;
    label: string;
    description: string;
    icon: typeof BrainCircuit;
  }[] = [
    {
      id: "analysis",
      label: "Analysis",
      description: "Board and Stockfish engine",
      icon: BrainCircuit,
    },
    {
      id: "review",
      label: "Game Review",
      description: "Review the moves in your game",
      icon: ClipboardList,
    },
    {
      id: "import",
      label: "Import Game",
      description: "Load PGN games and FEN positions",
      icon: Upload,
    },
    {
      id: "saved",
      label: "My Saved Analysis",
      description: "Save and open your games",
      icon: FolderOpen,
    },
  ];

  const selectSection = (section: WorkspaceSection) => {
    setActiveSection(section);
    setMenuOpen(false);
    setMessage("");
  };

  return (
    <main className="min-h-screen bg-[#0b1120] text-white">
      <style jsx global>{`
        @keyframes piece-arrive {
          from {
            transform: scale(.82);
            opacity: .55;
          }
          to {
            transform: scale(1);
            opacity: 1;
          }
        }

        .piece-arrive {
          animation: piece-arrive 150ms ease-out;
        }

        .analysis-board-stage:fullscreen {
          width: 100%;
          height: 100%;
          overflow-y: auto;
          background: #0b1120;
        }
      `}</style>

      <div className="mx-auto max-w-[1240px] px-3 py-5 sm:px-5 lg:px-6">
        {/* HEADER */}
        <header className="relative mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-bold tracking-wider text-blue-400">
              <BrainCircuit size={16} />
              KANVIONT CHESS
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {navigationItems.find((item) => item.id === activeSection)?.label}
            </h1>

            <p className="mt-1 text-xs text-slate-400 sm:text-sm">
              Analyse positions, review games and manage your saved analysis.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  engineReady ? "bg-green-400" : "bg-amber-400"
                }`}
              />
              <span className="text-xs text-slate-300">
                {engineLoading
                  ? "Loading Stockfish"
                  : engineReady
                    ? reviewRunning
                      ? "Review in progress"
                      : engineEnabled
                        ? "Stockfish ready"
                        : "Engine paused"
                    : "Engine unavailable"}
              </span>
            </div>

            {/* THREE-LINE MENU */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((value) => !value)}
                aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={menuOpen}
                className="flex h-10 w-11 items-center justify-center rounded-lg border border-slate-700 bg-[#111d30] text-slate-200 transition hover:border-blue-500 hover:bg-slate-800"
              >
                {menuOpen ? <X size={21} /> : <Menu size={22} />}
              </button>

              {menuOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setMenuOpen(false)}
                  />

                  <div className="absolute right-0 z-50 mt-2 w-[min(290px,calc(100vw-24px))] rounded-xl border border-slate-700 bg-[#111d30] p-2 shadow-2xl">
                    <p className="px-3 py-2 text-[10px] font-bold tracking-[0.18em] text-slate-500">
                      ANALYSIS WORKSPACE
                    </p>

                    {navigationItems.map((item) => {
                      const Icon = item.icon;
                      const active = activeSection === item.id;

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectSection(item.id)}
                          className={`flex w-full items-center gap-3 rounded-lg p-3 text-left transition ${
                            active
                              ? "border border-blue-500/40 bg-blue-600/15"
                              : "border border-transparent hover:bg-slate-800"
                          }`}
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                              active
                                ? "bg-blue-600/20 text-blue-300"
                                : "bg-slate-800 text-slate-400"
                            }`}
                          >
                            <Icon size={17} />
                          </span>

                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-slate-100">
                              {item.label}
                            </span>
                            <span className="mt-0.5 block text-xs text-slate-400">
                              {item.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {engineError && (
          <div className="mb-4 rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-sm text-red-300">
            {engineError}
          </div>
        )}

        {/* MAIN WORKSPACE */}
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,650px)_minmax(0,360px)] lg:justify-center lg:gap-5 xl:gap-6">
          {/* LEFT: BOARD AND MOVE LIST */}
          <section
            ref={boardStageRef}
            className={`analysis-board-stage min-w-0 ${
              isFullscreen
                ? "fixed inset-0 z-[100] overflow-y-auto bg-[#0b1120] p-3 sm:p-6"
                : ""
            }`}
          >
            <div className="mx-auto w-full max-w-[551px]">
              {/* BOARD TOOLBAR */}
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-[#111d30] px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold tracking-wider text-slate-500">
                    CURRENT POSITION
                  </p>
                  <p className="text-sm font-semibold text-slate-100">
                    {game.isCheckmate()
                      ? "Checkmate"
                      : game.isDraw()
                        ? "Draw"
                        : turn === "w"
                          ? "White to move"
                          : "Black to move"}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => setFlipped((value) => !value)}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-2 text-xs text-slate-300 transition hover:bg-slate-800"
                  >
                    <FlipHorizontal size={14} />
                    Flip
                  </button>

                  <button
                    onClick={toggleFullscreen}
                    className="rounded-lg border border-slate-700 p-2 text-slate-300 transition hover:bg-slate-800"
                    title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                    aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                  >
                    {isFullscreen ? (
                      <Minimize2 size={15} />
                    ) : (
                      <Maximize2 size={15} />
                    )}
                  </button>
                </div>
              </div>

              {/* CHESSBOARD */}
              <div className="flex w-full items-stretch gap-1.5 sm:gap-2">
                <div className="relative w-2 shrink-0 overflow-hidden rounded-sm bg-[#303a4a] sm:w-3">
                  <div
                    className="absolute bottom-0 w-full bg-[#f4f4f4] transition-all duration-500"
                    style={{
                      height: `${
                        whiteScore === null
                          ? 50
                          : Math.max(4, Math.min(96, 50 + whiteScore * 12))
                      }%`,
                    }}
                  />
                </div>

                <div className="relative min-w-0 flex-1 overflow-hidden rounded-lg border-[3px] border-[#26364b] bg-[#26364b] shadow-[0_12px_35px_rgba(0,0,0,0.35)]">
                  <div className="grid aspect-square w-full grid-cols-8 grid-rows-8">
                    {ranks.map((rank) =>
                      files.map((file) => {
                        const square = `${file}${rank}`;
                        const fileIndex = file.charCodeAt(0) - 97;
                        const piece = board[8 - rank][fileIndex];
                        const isLight = (rank + fileIndex) % 2 === 0;
                        const isSelected = selected === square;
                        const isTarget = legalTargets.includes(
                          square as never
                        );

                        const isLastMove =
                          moves[currentIndex - 1] !== undefined &&
                          (() => {
                            try {
                              const previous = new Chess(
                                positions[currentIndex - 1]
                              );
                              const last = previous
                                .history({ verbose: true })
                                .slice(-1)[0];

                              return (
                                last?.from === square ||
                                last?.to === square
                              );
                            } catch {
                              return false;
                            }
                          })();

                        return (
                          <button
                            key={square}
                            type="button"
                            draggable={!!piece && piece.color === turn}
                            onClick={() => handleSquareClick(square)}
                            onDragStart={(event) => {
                              if (!piece || piece.color !== turn) {
                                event.preventDefault();
                                return;
                              }

                              setDraggedSquare(square);
                              setSelected(square);
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", square);
                            }}
                            onDragOver={(event) => {
                              if (draggedSquare) event.preventDefault();
                            }}
                            onDrop={(event) => {
                              event.preventDefault();
                              handleDrop(square);
                            }}
                            onDragEnd={() => setDraggedSquare(null)}
                            className={`relative flex aspect-square min-w-0 items-center justify-center select-none ${
                              isLight ? "bg-[#f0d9b5]" : "bg-[#b58863]"
                            } ${
                              isSelected
                                ? "ring-4 ring-inset ring-yellow-400"
                                : ""
                            } ${
                              isLastMove
                                ? "after:absolute after:inset-0 after:bg-yellow-300/25"
                                : ""
                            } ${
                              draggedSquare === square ? "opacity-40" : ""
                            }`}
                            aria-label={square}
                          >
                            {piece && (
                              <img
                                key={`${square}-${piece.color}${piece.type}`}
                                src={`/pieces/cburnett/${piece.color}${piece.type.toUpperCase()}.svg`}
                                alt=""
                                draggable={false}
                                className="piece-arrive pointer-events-none relative z-[1] h-[96%] w-[96%] select-none object-contain"
                              />
                            )}

                            {isTarget && !piece && (
                              <span className="absolute z-[2] h-[22%] w-[22%] rounded-full bg-green-800/60" />
                            )}

                            {isTarget && piece && (
                              <span className="absolute inset-1 z-[2] rounded-full border-[4px] border-green-800/60" />
                            )}

                            <span className="absolute bottom-0.5 left-1 z-[3] text-[9px] font-bold text-black/65 sm:text-[10px]">
                              {file === files[0] ? rank : ""}
                            </span>

                            <span className="absolute bottom-0.5 right-1 z-[3] text-[9px] font-bold text-black/65 sm:text-[10px]">
                              {rank === ranks[ranks.length - 1] ? file : ""}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* BEST MOVE ARROW */}
                  {arrowSquares && (
                    <svg
                      className="pointer-events-none absolute inset-0 z-10 h-full w-full"
                      viewBox="0 0 800 800"
                      preserveAspectRatio="none"
                    >
                      <defs>
                        <marker
                          id="best-move-arrow"
                          markerWidth="7"
                          markerHeight="7"
                          refX="5"
                          refY="3"
                          orient="auto"
                        >
                          <path d="M0,0 L6,3 L0,6 Z" fill="#16a34a" />
                        </marker>
                      </defs>

                      <line
                        x1={arrowPoint(arrowSquares.from).x}
                        y1={arrowPoint(arrowSquares.from).y}
                        x2={arrowPoint(arrowSquares.to).x}
                        y2={arrowPoint(arrowSquares.to).y}
                        stroke="#16a34a"
                        strokeWidth="13"
                        strokeLinecap="round"
                        opacity=".8"
                        markerEnd="url(#best-move-arrow)"
                      />
                    </svg>
                  )}
                </div>
              </div>

              {/* EVALUATION LABEL */}
              <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 sm:text-xs">
                <span>White advantage</span>
                <span className="font-semibold text-slate-300">
                  {displayScore}
                </span>
                <span>Black advantage</span>
              </div>

              {/* BOARD CONTROLS */}
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-700/70 bg-[#111d30] p-2">
                <button
                  onClick={goBack}
                  disabled={currentIndex === 0}
                  className="rounded-lg border border-slate-700 p-2.5 transition hover:bg-slate-800 disabled:opacity-30"
                  title="Previous position"
                >
                  <ChevronLeft size={18} />
                </button>

                <button
                  onClick={goForward}
                  disabled={currentIndex >= positions.length - 1}
                  className="rounded-lg border border-slate-700 p-2.5 transition hover:bg-slate-800 disabled:opacity-30"
                  title="Next position"
                >
                  <ChevronRight size={18} />
                </button>

                <button
                  onClick={restart}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2.5 text-xs transition hover:bg-slate-800"
                >
                  <RotateCcw size={14} />
                  Reset
                </button>

                <span className="ml-auto text-xs tabular-nums text-slate-400">
                  {currentIndex} / {moves.length}
                </span>
              </div>

              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500 sm:text-xs">
                <Grip size={13} />
                Drag pieces or select a piece and its destination.
              </p>

              {/* MOVE LIST - ALWAYS UNDER THE BOARD */}
              <section className="mt-4 rounded-xl border border-slate-700/80 bg-[#111d30] p-3 sm:p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-blue-400" />
                    <h2 className="text-sm font-bold">Move list</h2>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {moves.length} moves
                  </span>
                </div>

                <div className="max-h-64 overflow-y-auto">
                  {moves.length === 0 ? (
                    <p className="py-5 text-center text-xs text-slate-500">
                      No moves yet. Import a PGN or play a move.
                    </p>
                  ) : (
                    <div className="grid grid-cols-[35px_1fr_1fr] gap-y-1 text-xs">
                      {moves.map((move, index) => {
                        const number = Math.floor(index / 2) + 1;
                        const isCurrent = currentIndex === index + 1;

                        return (
                          <div
                            key={`${index}-${move.san}`}
                            className="contents"
                          >
                            {move.color === "w" ? (
                              <>
                                <span className="py-1.5 text-slate-500">
                                  {number}.
                                </span>
                                <button
                                  onClick={() => {
                                    resetAnalysis();
                                    setCurrentIndex(index + 1);
                                    setSelected(null);
                                  }}
                                  className={`rounded px-2 py-1.5 text-left ${
                                    isCurrent
                                      ? "bg-blue-600 font-bold text-white"
                                      : "hover:bg-slate-800"
                                  }`}
                                >
                                  {move.san}
                                </button>
                                <span />
                              </>
                            ) : (
                              <>
                                <span />
                                <button
                                  onClick={() => {
                                    resetAnalysis();
                                    setCurrentIndex(index + 1);
                                    setSelected(null);
                                  }}
                                  className={`rounded px-2 py-1.5 text-left ${
                                    isCurrent
                                      ? "bg-blue-600 font-bold text-white"
                                      : "hover:bg-slate-800"
                                  }`}
                                >
                                  {move.san}
                                </button>
                                <span />
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </section>

          {/* RIGHT: SELECTED WORKSPACE */}
          <aside className="min-w-0 space-y-3">
            {/* ANALYSIS SECTION */}
            {activeSection === "analysis" && (
              <section className="rounded-xl border border-slate-700/80 bg-[#111d30] p-3 sm:p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BrainCircuit size={18} className="text-blue-400" />
                    <h2 className="text-base font-bold">Engine analysis</h2>
                  </div>
                  <span className="rounded-md bg-blue-500/10 px-2 py-1 text-[10px] font-semibold text-blue-300">
                    Stockfish
                  </span>
                </div>

                <div className="mb-3 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-700/60 bg-[#19283d] p-3">
                    <p className="text-[10px] font-semibold tracking-wide text-slate-400">
                      EVALUATION
                    </p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {displayScore}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      White's perspective
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-700/60 bg-[#19283d] p-3">
                    <p className="text-[10px] font-semibold tracking-wide text-slate-400">
                      DEPTH
                    </p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {engineInfo.depth ?? "—"}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Search depth
                    </p>
                  </div>
                </div>

                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Analysis depth
                </label>

                <select
                  value={depth}
                  onChange={(event) => setDepth(Number(event.target.value))}
                  className="mb-3 w-full rounded-lg border border-slate-700 bg-[#19283d] p-2.5 text-sm text-white outline-none focus:border-blue-500"
                >
                  <option value={10}>Depth 10 — Fast</option>
                  <option value={12}>Depth 12</option>
                  <option value={14}>Depth 14 — Recommended</option>
                  <option value={16}>Depth 16</option>
                  <option value={18}>Depth 18 — Slower</option>
                  <option value={20}>Depth 20 — Intensive</option>
                </select>

                <button
                  onClick={() => {
                    if (engineEnabled) {
                      stopAnalysis();
                      setEngineEnabled(false);
                    } else {
                      setEngineEnabled(true);
                    }
                  }}
                  disabled={!engineReady || reviewRunning}
                  className={`flex w-full items-center justify-center gap-2 rounded-lg p-2.5 text-sm font-semibold transition disabled:opacity-40 ${
                    engineEnabled
                      ? "bg-red-600 hover:bg-red-500"
                      : "bg-blue-600 hover:bg-blue-500"
                  }`}
                >
                  {analyzing && engineEnabled ? (
                    <>
                      <StopIcon size={15} />
                      Pause engine
                    </>
                  ) : (
                    <>
                      <BrainCircuit size={16} />
                      Resume automatic analysis
                    </>
                  )}
                </button>

                {bestMove && (
                  <div className="mt-3 rounded-lg border border-green-500/30 bg-green-950/30 p-3">
                    <p className="text-[10px] font-semibold tracking-wide text-green-300">
                      ENGINE'S BEST MOVE
                    </p>
                    <p className="mt-1 text-xl font-bold text-green-200">
                      {bestMove}
                    </p>
                  </div>
                )}

                <div className="mt-4">
                  <h3 className="mb-2 text-sm font-semibold">
                    Top engine lines
                  </h3>

                  {variations.length === 0 ? (
                    <p className="rounded-lg bg-[#19283d] p-3 text-xs text-slate-500">
                      {reviewRunning
                        ? "Game review is using Stockfish..."
                        : engineEnabled
                          ? "Waiting for engine variations..."
                          : "Engine paused."}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {variations.map((line) => (
                        <div
                          key={line.multipv}
                          className="rounded-lg border border-slate-700/70 bg-[#19283d] p-3"
                        >
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-[10px] font-bold tracking-wide text-blue-300">
                              LINE {line.multipv}
                            </span>
                            <span className="text-xs font-bold tabular-nums">
                              {line.score}
                            </span>
                          </div>

                          <p className="text-xs leading-5 text-slate-200">
                            {line.san}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-700/70 pt-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Nodes searched</span>
                    <span className="tabular-nums text-white">
                      {engineInfo.nodes?.toLocaleString() ?? "—"}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-slate-400">Nodes per second</span>
                    <span className="tabular-nums text-white">
                      {engineInfo.nps?.toLocaleString() ?? "—"}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-slate-400">Search time</span>
                    <span className="tabular-nums text-white">
                      {engineInfo.timeMs !== undefined
                        ? `${(engineInfo.timeMs / 1000).toFixed(2)}s`
                        : "—"}
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* GAME REVIEW SECTION */}
            {activeSection === "review" && (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-700/80 bg-[#111d30] p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <ClipboardList size={18} className="text-blue-400" />
                    <h2 className="text-base font-bold">Game Review</h2>
                  </div>
                  <p className="text-xs leading-5 text-slate-400">
                    Review the current game using Stockfish. Select a move
                    below the board to jump to that position.
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Current game: {moves.length} moves
                  </p>
                </div>

                <GameReviewPanel
                  engine={engineRef.current}
                  engineReady={engineReady}
                  positions={positions}
                  moves={moves}
                  onSelectMove={(index) => {
                    resetAnalysis();
                    setCurrentIndex(index);
                    setSelected(null);
                  }}
                  onReviewStateChange={handleReviewStateChange}
                />
              </div>
            )}

            {/* IMPORT GAME SECTION */}
            {activeSection === "import" && (
              <section className="rounded-xl border border-slate-700/80 bg-[#111d30] p-3 sm:p-4">
                <div className="mb-4 flex items-center gap-2">
                  <Upload size={18} className="text-blue-400" />
                  <h2 className="text-base font-bold">Import a game</h2>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Paste PGN
                  </label>

                  <textarea
                    value={pgn}
                    onChange={(event) => setPgn(event.target.value)}
                    placeholder="1. e4 e5 2. Nf3 Nc6..."
                    rows={8}
                    className="w-full resize-y rounded-lg border border-slate-700 bg-[#19283d] p-3 text-xs text-white outline-none focus:border-blue-500"
                  />

                  <button
                    onClick={loadPGN}
                    disabled={!pgn.trim() || reviewRunning}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 p-2.5 text-sm font-semibold transition hover:bg-blue-500 disabled:opacity-40"
                  >
                    <Upload size={15} />
                    Import PGN
                  </button>

                  <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-700 p-3 text-xs text-slate-300 transition hover:bg-slate-800">
                    <FileText size={14} />
                    Upload PGN file
                    <input
                      type="file"
                      accept=".pgn,.txt"
                      className="hidden"
                      onChange={loadFile}
                      disabled={reviewRunning}
                    />
                  </label>
                </div>

                <div className="my-5 border-t border-slate-700/70" />

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Load FEN position
                  </label>

                  <input
                    value={fenInput}
                    onChange={(event) => setFenInput(event.target.value)}
                    placeholder="Paste FEN here..."
                    disabled={reviewRunning}
                    className="w-full rounded-lg border border-slate-700 bg-[#19283d] p-3 text-xs text-white outline-none focus:border-blue-500"
                  />

                  <button
                    onClick={loadFEN}
                    disabled={!fenInput.trim() || reviewRunning}
                    className="mt-2 w-full rounded-lg border border-slate-600 p-2.5 text-xs font-semibold transition hover:bg-slate-800 disabled:opacity-40"
                  >
                    Load position
                  </button>
                </div>
              </section>
            )}

            {/* SAVED ANALYSIS SECTION */}
            {activeSection === "saved" && (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-700/80 bg-[#111d30] p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <FolderOpen size={18} className="text-blue-400" />
                    <h2 className="text-base font-bold">My Saved Analysis</h2>
                  </div>
                  <p className="text-xs leading-5 text-slate-400">
                    Save the current game or load one of your previously saved
                    analyses.
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Current game: {moves.length} moves
                  </p>
                </div>

                <SaveAnalysisPanel
                  positions={positions}
                  moves={moves}
                />

                <SavedAnalysisLibrary
                  onLoad={(savedPositions, savedMoves) => {
                    updatePosition(savedPositions, savedMoves);
                    setPgn("");
                    setFenInput("");
                    setActiveSection("analysis");
                    setMessage("Saved analysis loaded successfully.");
                  }}
                />
              </div>
            )}

            {message && (
              <div className="rounded-lg border border-slate-700 bg-[#111d30] p-3 text-xs text-slate-300">
                {message}
              </div>
            )}
          </aside>
        </div>

        {/* PROMOTION SELECTOR */}
        {promotionRequest && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
              <h2 className="mb-4 text-lg font-bold">
                Promote your pawn
              </h2>

              <div className="grid grid-cols-4 gap-2">
                {(["q", "r", "b", "n"] as const).map((type) => (
                  <button
                    key={type}
                    onClick={() => {
                      commitMove(
                        promotionRequest.from,
                        promotionRequest.to,
                        type
                      );
                    }}
                    className="rounded-xl border border-slate-700 bg-slate-800 p-3 text-center transition hover:border-blue-400 hover:bg-slate-700"
                  >
                    <img
                      src={`/pieces/cburnett/${turn}${type.toUpperCase()}.svg`}
                      alt={
                        type === "q"
                          ? "Queen"
                          : type === "r"
                            ? "Rook"
                            : type === "b"
                              ? "Bishop"
                              : "Knight"
                      }
                      className="mx-auto h-14 w-14 object-contain"
                    />

                    <span className="mt-1 block text-xs capitalize text-slate-300">
                      {type === "q"
                        ? "Queen"
                        : type === "r"
                          ? "Rook"
                          : type === "b"
                            ? "Bishop"
                            : "Knight"}
                    </span>
                  </button>
                ))}
              </div>

              <button
                onClick={() => setPromotionRequest(null)}
                className="mt-4 w-full rounded-lg border border-slate-700 p-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {!isFullscreen && (
          <footer className="mt-7 border-t border-slate-800 py-4 text-center text-[10px] text-slate-500">
            Kanviont Chess Analysis · Powered by Stockfish
          </footer>
        )}
      </div>
    </main>
  );
}
