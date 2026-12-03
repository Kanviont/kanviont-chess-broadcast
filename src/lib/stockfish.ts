
export type StockfishInfo = {
  depth?: number;
  seldepth?: number;
  scoreCp?: number;
  scoreMate?: number;
  nodes?: number;
  nps?: number;
  timeMs?: number;
  pv?: string[];
  multipv?: number;
};

export type StockfishResult = {
  bestMove: string;
  ponder?: string;
  info?: StockfishInfo;
};

type ActiveSearch = {
  resolve: (result: StockfishResult) => void;
  latestInfo: StockfishInfo;
};

export class StockfishEngine {
  private worker: Worker;
  private readyPromise: Promise<void>;
  private resolveReady!: () => void;
  private rejectReady!: (error: Error) => void;

  private activeSearch: ActiveSearch | null = null;
  private queue: Promise<void> = Promise.resolve();
  private requestId = 0;
  private disposed = false;
  private onInfo?: (info: StockfishInfo) => void;
  private onError?: (error: Error) => void;

  constructor(options?: {
    onInfo?: (info: StockfishInfo) => void;
    onError?: (error: Error) => void;
  }) {
    this.onInfo = options?.onInfo;
    this.onError = options?.onError;

    this.readyPromise = new Promise((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });

    this.worker = new Worker("/engine/stockfish-19-lite-single.js");

    this.worker.onmessage = (event: MessageEvent) => {
      const line = String(event.data).trim();

      if (line === "uciok") {
        this.worker.postMessage("isready");
        return;
      }

      if (line === "readyok") {
        this.resolveReady();
        return;
      }

      if (line.startsWith("info ")) {
        this.parseInfo(line);
        return;
      }

      if (line.startsWith("bestmove ")) {
        const parts = line.split(/\s+/);
        const search = this.activeSearch;
        this.activeSearch = null;

        search?.resolve({
          bestMove: parts[1] ?? "",
          ponder: parts[3],
          info: search.latestInfo,
        });
      }
    };

    this.worker.onerror = () => {
      const error = new Error("Stockfish engine failed to load.");

      this.rejectReady(error);
      this.onError?.(error);

      this.activeSearch?.resolve({ bestMove: "" });
      this.activeSearch = null;
    };
  }

  async init(): Promise<void> {
    if (this.disposed) {
      throw new Error("Stockfish has been disposed.");
    }

    this.worker.postMessage("uci");
    await this.readyPromise;
  }

  private parseInfo(line: string): void {
    const parts = line.split(/\s+/);
    const info: StockfishInfo = {};

    const readNumber = (key: string) => {
      const index = parts.indexOf(key);
      if (index < 0) return undefined;

      const value = Number(parts[index + 1]);
      return Number.isFinite(value) ? value : undefined;
    };

    info.depth = readNumber("depth");
    info.seldepth = readNumber("seldepth");
    info.nodes = readNumber("nodes");
    info.nps = readNumber("nps");
    info.timeMs = readNumber("time");
    info.multipv = readNumber("multipv") ?? 1;

    const scoreIndex = parts.indexOf("score");

    if (scoreIndex >= 0) {
      const type = parts[scoreIndex + 1];
      const value = Number(parts[scoreIndex + 2]);

      if (type === "cp" && Number.isFinite(value)) {
        info.scoreCp = value;
      }

      if (type === "mate" && Number.isFinite(value)) {
        info.scoreMate = value;
      }
    }

    const pvIndex = parts.indexOf("pv");

    if (pvIndex >= 0) {
      info.pv = parts.slice(pvIndex + 1);
    }

    if (this.activeSearch) {
      this.activeSearch.latestInfo = info;
    }

    this.onInfo?.(info);
  }

  async analyze(
    fen: string,
    depth = 14,
    multiPv = 3
  ): Promise<StockfishResult> {
    if (this.disposed) {
      throw new Error("Stockfish has been disposed.");
    }

    const id = ++this.requestId;

    if (this.activeSearch) {
      this.worker.postMessage("stop");
    }

    const task = this.queue.then(async () => {
      await this.readyPromise;

      if (this.disposed || id !== this.requestId) {
        return { bestMove: "" };
      }

      return new Promise<StockfishResult>((resolve) => {
        this.activeSearch = {
          resolve,
          latestInfo: {},
        };

        this.worker.postMessage(
          `setoption name MultiPV value ${multiPv}`
        );
        this.worker.postMessage(`position fen ${fen}`);
        this.worker.postMessage(`go depth ${depth}`);
      });
    });

    this.queue = task.then(
      () => undefined,
      () => undefined
    );

    return task;
  }

  stop(): void {
    ++this.requestId;

    if (this.activeSearch) {
      this.worker.postMessage("stop");
    }
  }

  dispose(): void {
    this.disposed = true;
    ++this.requestId;

    this.activeSearch?.resolve({ bestMove: "" });
    this.activeSearch = null;

    this.worker.terminate();
  }
}
