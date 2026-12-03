
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

type AnalysisGameState = {
  pgn: string;
  fen: string;
};

type AnalysisWorkspaceContextType = {
  game: AnalysisGameState;
  updateGame: (updates: Partial<AnalysisGameState>) => void;
  clearGame: () => void;
};

const DEFAULT_GAME: AnalysisGameState = {
  pgn: "",
  fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
};

const AnalysisWorkspaceContext =
  createContext<AnalysisWorkspaceContextType | null>(null);

export function AnalysisWorkspaceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [game, setGame] = useState<AnalysisGameState>(DEFAULT_GAME);

  const updateGame = useCallback(
    (updates: Partial<AnalysisGameState>) => {
      setGame((current) => ({
        ...current,
        ...updates,
      }));
    },
    []
  );

  const clearGame = useCallback(() => {
    setGame(DEFAULT_GAME);
  }, []);

  return (
    <AnalysisWorkspaceContext.Provider
      value={{ game, updateGame, clearGame }}
    >
      {children}
    </AnalysisWorkspaceContext.Provider>
  );
}

export function useAnalysisWorkspace() {
  const context = useContext(AnalysisWorkspaceContext);

  if (!context) {
    throw new Error(
      "useAnalysisWorkspace must be used inside AnalysisWorkspaceProvider"
    );
  }

  return context;
}
