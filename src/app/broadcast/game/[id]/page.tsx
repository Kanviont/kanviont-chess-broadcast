
import { Suspense } from "react";
import PublicGameClient from "./PublicGameClient";

function GameLoading() {
  return (
    <main className="min-h-screen bg-[#080f1c] px-4 py-20 text-center text-white">
      <div className="mx-auto max-w-6xl">
        <p className="text-amber-400 font-bold tracking-widest">
          KANVIONT CHESS
        </p>
        <p className="mt-4 text-gray-400">Loading broadcast...</p>
      </div>
    </main>
  );
}

export default function PublicGamePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<GameLoading />}>
      <GamePage params={params} />
    </Suspense>
  );
}

async function GamePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <PublicGameClient id={id} />;
}
