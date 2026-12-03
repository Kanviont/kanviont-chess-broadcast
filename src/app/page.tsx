
import Link from "next/link";
import {
  ArrowRight,
  Radio,
  Trophy,
  Database,
  BrainCircuit,
  Globe2,
  Users,
  ShieldCheck,
  Crown,
  ChevronRight,
  Swords,
} from "lucide-react";

import ChessBoard from "@/components/ChessBoard";

const features = [
  {
    icon: Radio,
    title: "Live broadcasts",
    description:
      "Follow tournament games live and watch the action unfold across multiple boards.",
    href: "/broadcast",
  },
  {
    icon: Trophy,
    title: "Tournament management",
    description:
      "A platform for organisers to manage players, pairings, rounds and results.",
    href: "/tournaments",
  },
  {
    icon: Database,
    title: "Chess database",
    description:
      "Explore chess games, build a personal collection and discover past encounters.",
    href: "/database",
  },
  {
    icon: BrainCircuit,
    title: "Chess analysis",
    description:
      "Study positions, explore variations and improve your understanding of the game.",
    href: "/analysis",
  },
  {
    icon: Users,
    title: "Chess community",
    description:
      "Connect players, clubs, schools, coaches and chess organisations.",
    href: "/clubs",
  },
  {
    icon: Globe2,
    title: "African chess",
    description:
      "A platform built with Africa in mind, connecting chess communities worldwide.",
    href: "/rankings",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#080f1c] text-white">
      {/* HERO */}
      <section className="relative border-b border-white/10">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_40%,rgba(183,133,59,0.12),transparent_55%)]" />

        <div className="relative mx-auto grid max-w-[1450px] items-center gap-14 px-5 py-16 sm:px-8 lg:min-h-[650px] lg:grid-cols-2 lg:gap-12 lg:py-20">
          {/* LEFT SIDE */}
          <div className="relative z-10 flex flex-col justify-center">
            <div className="mb-7 inline-flex w-fit items-center gap-2 rounded-full border border-[#D6AD63]/40 bg-[#D6AD63]/10 px-4 py-2">
              <span className="h-2 w-2 rounded-full bg-[#D6AD63]" />
              <span className="text-xs font-bold tracking-[0.18em] text-[#E4BC78]">
                A NEW ERA OF CHESS
              </span>
            </div>

            <h1 className="max-w-[700px] text-5xl font-black leading-[1.08] tracking-tight sm:text-6xl lg:text-7xl">
              Chess deserves
              <span className="block text-[#DDAA5D]">
                a bigger stage.
              </span>
            </h1>

            <p className="mt-7 max-w-[540px] text-base leading-8 text-gray-400 sm:text-lg">
              Discover live chess, follow tournaments, explore games and
              connect with the global chess community. Built with Africa
              in mind.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <Link
                href="/broadcast"
                className="inline-flex items-center gap-3 rounded-xl bg-[#D6AD63] px-6 py-4 font-bold text-[#101827] transition hover:bg-[#E7C17D]"
              >
                Explore broadcasts
                <ArrowRight size={19} />
              </Link>

              <Link
                href="/tournaments"
                className="inline-flex items-center gap-3 rounded-xl border border-white/20 px-6 py-4 font-semibold text-white transition hover:border-[#D6AD63] hover:bg-white/5"
              >
                Discover the platform
                <ChevronRight size={19} />
              </Link>
            </div>

            <div className="mt-12 flex flex-wrap items-center gap-x-7 gap-y-3 text-sm text-gray-400">
              <span className="flex items-center gap-2">
                <ShieldCheck size={17} className="text-[#D6AD63]" />
                Built for organisers
              </span>
              <span className="flex items-center gap-2">
                <Globe2 size={17} className="text-[#D6AD63]" />
                Africa and beyond
              </span>
            </div>
          </div>

          {/* RIGHT SIDE — PLAYABLE CHESSBOARD */}
          <div className="relative z-10 mx-auto w-full max-w-[570px]">
            <div className="absolute -inset-8 rounded-full bg-[#D6AD63]/10 blur-3xl" />

            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#111c2d] p-4 shadow-2xl shadow-black/40 sm:p-6">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <Crown size={17} className="text-[#D6AD63]" />
                    KANVIONT CHESS
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    Experience the game
                  </p>
                </div>

                <span className="rounded-full border border-[#D6AD63]/30 bg-[#D6AD63]/10 px-3 py-1 text-[10px] font-bold tracking-wider text-[#E4BC78]">
                  PLAY DEMO
                </span>
              </div>

              <ChessBoard />

              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-gray-500">
                <span className="flex items-center gap-2">
                  <Swords size={14} className="text-[#D6AD63]" />
                  Playable chessboard
                </span>
                <span>Kanviont Chess</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PLATFORM INTRODUCTION */}
      <section className="mx-auto max-w-[1450px] px-5 py-20 sm:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-bold tracking-[0.22em] text-[#D6AD63]">
            ONE PLATFORM. MANY POSSIBILITIES.
          </p>

          <h2 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">
            Everything chess needs,
            <span className="text-[#D6AD63]"> in one place.</span>
          </h2>

          <p className="mt-5 max-w-2xl leading-8 text-gray-400">
            From live tournament broadcasts to game databases and analysis,
            Kanviont brings the chess ecosystem together.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;

            return (
              <Link
                key={feature.title}
                href={feature.href}
                className="group rounded-2xl border border-white/10 bg-[#0d1726] p-7 transition duration-300 hover:-translate-y-1 hover:border-[#D6AD63]/50 hover:bg-[#111e30]"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#D6AD63]/20 bg-[#D6AD63]/10 text-[#D6AD63]">
                  <Icon size={23} />
                </div>

                <h3 className="mt-6 text-xl font-bold">
                  {feature.title}
                </h3>

                <p className="mt-3 min-h-[72px] text-sm leading-7 text-gray-400">
                  {feature.description}
                </p>

                <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-[#D6AD63]">
                  Explore
                  <ArrowRight
                    size={16}
                    className="transition group-hover:translate-x-1"
                  />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ORGANISER SECTION */}
      <section className="border-y border-white/10 bg-[#0c1625]">
        <div className="mx-auto grid max-w-[1450px] items-center gap-10 px-5 py-20 sm:px-8 lg:grid-cols-2">
          <div>
            <p className="text-xs font-bold tracking-[0.22em] text-[#D6AD63]">
              FOR CHESS ORGANISERS
            </p>

            <h2 className="mt-4 text-3xl font-black leading-tight sm:text-5xl">
              Give your tournaments
              <span className="block text-[#D6AD63]">
                a bigger audience.
              </span>
            </h2>

            <p className="mt-6 max-w-xl leading-8 text-gray-400">
              Bring tournament information, pairings, results and live
              broadcasts together. Make it easier for spectators to follow
              the games and for organisers to manage events.
            </p>

            <Link
              href="/tournaments"
              className="mt-8 inline-flex items-center gap-3 rounded-xl bg-[#D6AD63] px-6 py-4 font-bold text-[#101827] transition hover:bg-[#E7C17D]"
            >
              Explore tournament tools
              <ArrowRight size={19} />
            </Link>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#111e30] p-8 sm:p-10">
            <div className="absolute right-0 top-0 h-48 w-48 rounded-full bg-[#D6AD63]/10 blur-3xl" />

            <div className="relative">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#D6AD63]/10 text-[#D6AD63]">
                  <Trophy size={24} />
                </div>
                <div>
                  <p className="font-bold">Tournament control</p>
                  <p className="text-xs text-gray-500">
                    Organiser-focused tools
                  </p>
                </div>
              </div>

              <div className="mt-8 space-y-3">
                {[
                  "Player registration",
                  "Pairings and round management",
                  "Results and standings",
                  "Live game broadcasting",
                ].map((item, index) => (
                  <div
                    key={item}
                    className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0b1422] p-4"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#D6AD63]/10 text-xs font-bold text-[#D6AD63]">
                      {index + 1}
                    </span>
                    <span className="text-sm font-medium text-gray-300">
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BRAND STATEMENT */}
      <section className="mx-auto max-w-[1450px] px-5 py-20 text-center sm:px-8">
        <Crown size={34} className="mx-auto text-[#D6AD63]" />

        <p className="mt-6 text-xs font-bold tracking-[0.25em] text-[#D6AD63]">
          THE FUTURE OF CHESS
        </p>

        <h2 className="mx-auto mt-4 max-w-3xl text-3xl font-black sm:text-5xl">
          Innovating Africa.
          <span className="text-[#D6AD63]"> Together.</span>
        </h2>

        <p className="mx-auto mt-5 max-w-xl leading-8 text-gray-400">
          A new home for players, organisers and chess communities.
          The journey starts here.
        </p>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1450px] flex-col items-center justify-between gap-4 px-5 py-8 text-center sm:flex-row sm:px-8 sm:text-left">
          <div>
            <p className="font-black tracking-wider">
              KANVIONT <span className="text-[#D6AD63]">CHESS</span>
            </p>
            <p className="mt-1 text-xs text-gray-500">
              THE FUTURE OF CHESS
            </p>
          </div>

          <p className="text-xs text-gray-500">
            © 2026 Kanviont Chess. All rights reserved.
          </p>

          <p className="text-xs text-gray-500">
            Innovating Africa. Together.
          </p>
        </div>
      </footer>
    </main>
  );
}
