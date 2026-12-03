
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Swords,
  Trophy,
  Users,
  Shuffle,
  ClipboardList,
  CalendarDays,
  ChevronDown,
} from "lucide-react";

const sections = [
  "U8", "U10", "U12", "U14", "U15",
  "U16", "U17", "U18", "U20", "Open", "Women",
];

export default function PairingsPage() {
  const [section, setSection] = useState("U14");
  const [rounds, setRounds] = useState("5");
  const [currentRound, setCurrentRound] = useState("1");
  const [message, setMessage] = useState("");

  return (
    <main className="min-h-screen bg-[#080f1c] px-5 py-10 text-white">
      <div className="mx-auto max-w-7xl">

        <Link
          href="/tournaments/manage"
          className="mb-8 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"
        >
          <ArrowLeft size={16} />
          Organiser dashboard
        </Link>

        <div className="mb-10">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[#d8ad58]">
            <Swords size={15} />
            Tournament administration
          </div>

          <h1 className="text-3xl font-black md:text-5xl">
            Swiss Pairings
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-6 text-gray-400">
            Organise tournament rounds, pair competitors and manage board assignments.
          </p>
        </div>

        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          {[
            { label: "Registered players", value: "—", icon: Users },
            { label: "Rounds planned", value: rounds, icon: CalendarDays },
            { label: "Current round", value: currentRound, icon: Trophy },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-white/10 bg-[#101a2a] p-5">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm text-gray-400">{stat.label}</span>
                <stat.icon size={19} className="text-[#d8ad58]" />
              </div>
              <div className="text-3xl font-black">{stat.value}</div>
            </div>
          ))}
        </div>

        <section className="mb-8 rounded-2xl border border-white/10 bg-[#101a2a] p-6">
          <h2 className="mb-6 text-xl font-bold">Pairing configuration</h2>

          <div className="grid gap-5 md:grid-cols-3">
            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Competition section
              </label>
              <div className="relative">
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 pr-10 text-sm outline-none focus:border-[#d8ad58]"
                >
                  {sections.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
                <ChevronDown size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500" />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Number of rounds
              </label>
              <select
                value={rounds}
                onChange={(e) => setRounds(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
              >
                {[3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => (
                  <option key={n} value={n}>{n} rounds</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Select round
              </label>
              <select
                value={currentRound}
                onChange={(e) => setCurrentRound(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
              >
                {Array.from({ length: Number(rounds) }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>Round {n}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              disabled
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-[#d8ad58]/40 px-5 py-3 text-sm font-bold text-[#080f1c]/70"
            >
              <Shuffle size={17} />
              Generate pairings
            </button>
            <span className="self-center text-xs text-gray-500">
              Pairing generation will activate after player data is connected.
            </span>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#101a2a]">
          <div className="flex flex-col justify-between gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold">
                Round {currentRound} · {section}
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Tournament pairings and board allocation
              </p>
            </div>
            <span className="w-fit rounded-full border border-[#d8ad58]/30 px-3 py-1.5 text-xs font-semibold text-[#d8ad58]">
              Awaiting player data
            </span>
          </div>

          <div className="px-6 py-16 text-center">
            <ClipboardList size={38} className="mx-auto mb-4 text-[#d8ad58]" />
            <h3 className="text-lg font-bold">No pairings generated</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-400">
              Registered competitors will appear here once player registrations
              are connected. Pairings will be generated separately for each section.
            </p>
          </div>
        </section>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#101a2a] p-5">
            <h3 className="mb-2 font-bold">Swiss pairing rules</h3>
            <p className="text-sm leading-6 text-gray-400">
              The pairing engine will consider points, previous opponents,
              colour balance and bye allocation.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#101a2a] p-5">
            <h3 className="mb-2 font-bold">Result management</h3>
            <p className="text-sm leading-6 text-gray-400">
              Organisers will record 1–0, 0–1, ½–½ and approved forfeits.
              Results will update standings.
            </p>
          </div>
        </div>

        <p className="mt-6 text-xs text-gray-500">
          Pairings are not yet generated or stored. This page is the initial interface.
        </p>
      </div>
    </main>
  );
}
