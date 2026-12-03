
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  UserPlus,
  Users,
  Trash2,
  Trophy,
  ShieldCheck,
} from "lucide-react";

type Player = {
  id: number;
  name: string;
  fideId: string;
  rating: string;
  federation: string;
  birthYear: number;
  tournamentYear: number;
  division: string;
};

const sections = [
  "U8", "U10", "U12", "U14", "U15",
  "U16", "U17", "U18", "U20", "Open", "Women",
];

function getAge(birthYear: number, tournamentYear: number) {
  return tournamentYear - 1 - birthYear;
}

function getAgeSection(age: number) {
  if (age < 0) return "Invalid";
  if (age <= 7) return "U8";
  if (age <= 9) return "U10";
  if (age <= 11) return "U12";
  if (age <= 13) return "U14";
  if (age === 14) return "U15";
  if (age === 15) return "U16";
  if (age === 16) return "U17";
  if (age === 17) return "U18";
  if (age <= 19) return "U20";
  return "Open";
}

export default function PlayerManagement() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const [name, setName] = useState("");
  const [fideId, setFideId] = useState("");
  const [rating, setRating] = useState("");
  const [federation, setFederation] = useState("Zimbabwe");
  const [birthYear, setBirthYear] = useState("");
  const [tournamentYear, setTournamentYear] = useState("2026");
  const [division, setDivision] = useState("Automatic");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");

  const calculatedAge =
    birthYear && tournamentYear
      ? getAge(Number(birthYear), Number(tournamentYear))
      : null;

  const automaticSection =
    calculatedAge !== null && calculatedAge >= 0
      ? getAgeSection(calculatedAge)
      : "—";

  const selectedSection =
    division === "Automatic" ? automaticSection : division;

  function addPlayer() {
    if (!name.trim()) {
      setError("Please enter the player's name.");
      return;
    }

    if (!birthYear || !tournamentYear) {
      setError("Please enter the player's birth year and tournament year.");
      return;
    }

    const birth = Number(birthYear);
    const year = Number(tournamentYear);

    if (
      !Number.isInteger(birth) ||
      !Number.isInteger(year) ||
      birth < 1900 ||
      birth >= year ||
      year < 2020 ||
      year > 2100
    ) {
      setError("Please enter valid birth and tournament years.");
      return;
    }

    if (players.some((p) => p.fideId && p.fideId === fideId.trim())) {
      setError("A player with this FIDE ID is already registered.");
      return;
    }

    setPlayers((current) => [
      ...current,
      {
        id: Date.now(),
        name: name.trim(),
        fideId: fideId.trim(),
        rating: rating.trim(),
        federation: federation.trim(),
        birthYear: birth,
        tournamentYear: year,
        division,
      },
    ]);

    setName("");
    setFideId("");
    setRating("");
    setFederation("Zimbabwe");
    setBirthYear("");
    setTournamentYear("2026");
    setDivision("Automatic");
    setError("");
    setShowForm(false);
  }

  function removePlayer(id: number) {
    setPlayers((current) => current.filter((p) => p.id !== id));
  }

  const filteredPlayers = useMemo(() => {
    return players.filter((player) => {
      const matchesSearch =
        player.name.toLowerCase().includes(search.toLowerCase()) ||
        player.fideId.toLowerCase().includes(search.toLowerCase());

      const ageSection = getAgeSection(
        getAge(player.birthYear, player.tournamentYear)
      );

      const actualSection =
        player.division === "Automatic" ? ageSection : player.division;

      return matchesSearch &&
        (filter === "All" || actualSection === filter);
    });
  }, [players, search, filter]);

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

        <div className="mb-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[#d8ad58]">
              <Users size={15} />
              Tournament administration
            </div>
            <h1 className="text-3xl font-black md:text-5xl">
              Player Registration
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-gray-400">
              Register competitors and automatically calculate their eligible age sections.
            </p>
          </div>

          <button
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#d8ad58] px-5 py-3 text-sm font-bold text-[#080f1c] hover:bg-[#edc777]"
          >
            <UserPlus size={18} />
            Register player
          </button>
        </div>

        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          {[
            { label: "Total players", value: players.length, icon: Users },
            { label: "U10 players", value: players.filter(p => {
              const s = p.division === "Automatic"
                ? getAgeSection(getAge(p.birthYear, p.tournamentYear))
                : p.division;
              return s === "U10";
            }).length, icon: Trophy },
            { label: "U18 players", value: players.filter(p => {
              const s = p.division === "Automatic"
                ? getAgeSection(getAge(p.birthYear, p.tournamentYear))
                : p.division;
              return s === "U18";
            }).length, icon: ShieldCheck },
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

        {showForm && (
          <section className="mb-8 rounded-2xl border border-[#d8ad58]/30 bg-[#101a2a] p-6">
            <h2 className="mb-6 text-xl font-bold">Register a competitor</h2>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm text-gray-400">Player name *</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">FIDE ID</label>
                <input
                  value={fideId}
                  onChange={(e) => setFideId(e.target.value)}
                  placeholder="Optional FIDE ID"
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">Birth year *</label>
                <input
                  type="number"
                  min="1900"
                  max="2100"
                  value={birthYear}
                  onChange={(e) => setBirthYear(e.target.value)}
                  placeholder="e.g. 2008"
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">Tournament year *</label>
                <input
                  type="number"
                  min="2020"
                  max="2100"
                  value={tournamentYear}
                  onChange={(e) => setTournamentYear(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">FIDE rating</label>
                <input
                  type="number"
                  min="0"
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  placeholder="Optional rating"
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">Federation</label>
                <input
                  value={federation}
                  onChange={(e) => setFederation(e.target.value)}
                  placeholder="Federation"
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">Competition section</label>
                <select
                  value={division}
                  onChange={(e) => setDivision(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080f1c] px-4 py-3 text-sm outline-none focus:border-[#d8ad58]"
                >
                  <option>Automatic</option>
                  <option>Open</option>
                  <option>Women</option>
                </select>
                <p className="mt-2 text-xs text-gray-500">
                  Automatic uses the player's age. Open and Women are alternative competition sections.
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-[#d8ad58]/20 bg-[#d8ad58]/5 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#d8ad58]">
                Automatic age calculation
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span className="text-sm text-gray-300">
                  Eligible age: {calculatedAge !== null && calculatedAge >= 0 ? calculatedAge : "—"}
                </span>
                <span className="rounded-lg bg-[#d8ad58] px-3 py-1.5 text-sm font-black text-[#080f1c]">
                  {selectedSection}
                </span>
              </div>
              <p className="mt-2 text-xs leading-5 text-gray-500">
                Eligibility is calculated as at 31 December of the year before the tournament.
              </p>
            </div>

            {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={addPlayer}
                className="rounded-xl bg-[#d8ad58] px-6 py-3 text-sm font-bold text-[#080f1c] hover:bg-[#edc777]"
              >
                Add player
              </button>
              <button
                onClick={() => {
                  setShowForm(false);
                  setError("");
                }}
                className="rounded-xl border border-white/10 px-6 py-3 text-sm text-gray-300 hover:bg-white/5"
              >
                Cancel
              </button>
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#101a2a]">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 p-5 md:flex-row md:items-center">
            <div>
              <h2 className="text-lg font-bold">Registered competitors</h2>
              <p className="mt-1 text-xs text-gray-500">
                {filteredPlayers.length} player(s) displayed
              </p>
            </div>

            <div className="relative w-full md:max-w-xs">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or FIDE ID..."
                className="w-full rounded-xl border border-white/10 bg-[#080f1c] py-3 pl-10 pr-4 text-sm outline-none focus:border-[#d8ad58]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-white/10 px-5 py-4">
            {["All", ...sections].map((item) => (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`rounded-lg px-4 py-2 text-xs font-bold ${
                  filter === item
                    ? "bg-[#d8ad58] text-[#080f1c]"
                    : "bg-white/5 text-gray-400 hover:text-white"
                }`}
              >
                {item === "All" ? "All sections" : item}
              </button>
            ))}
          </div>

          {filteredPlayers.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Users size={36} className="mx-auto mb-4 text-gray-600" />
              <h3 className="font-bold">
                {players.length === 0 ? "No players registered" : "No matching players"}
              </h3>
              <p className="mt-2 text-sm text-gray-500">
                Register a competitor to populate this list.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-[#080f1c] text-xs uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-5 py-4">Player</th>
                    <th className="px-5 py-4">Birth year</th>
                    <th className="px-5 py-4">FIDE ID</th>
                    <th className="px-5 py-4">Rating</th>
                    <th className="px-5 py-4">Federation</th>
                    <th className="px-5 py-4">Section</th>
                    <th className="px-5 py-4">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPlayers.map((player) => {
                    const ageSection = getAgeSection(
                      getAge(player.birthYear, player.tournamentYear)
                    );
                    const actualSection =
                      player.division === "Automatic" ? ageSection : player.division;

                    return (
                      <tr key={player.id} className="border-t border-white/5 hover:bg-white/[0.02]">
                        <td className="px-5 py-4 font-semibold">{player.name}</td>
                        <td className="px-5 py-4 text-gray-400">{player.birthYear}</td>
                        <td className="px-5 py-4 text-gray-400">{player.fideId || "—"}</td>
                        <td className="px-5 py-4 text-gray-400">{player.rating || "—"}</td>
                        <td className="px-5 py-4 text-gray-400">{player.federation || "—"}</td>
                        <td className="px-5 py-4">
                          <span className="rounded-md bg-[#d8ad58]/10 px-2.5 py-1 text-xs font-bold text-[#d8ad58]">
                            {actualSection}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <button
                            onClick={() => removePlayer(player.id)}
                            title="Remove player"
                            className="rounded-lg p-2 text-gray-500 hover:bg-red-500/10 hover:text-red-400"
                          >
                            <Trash2 size={16} />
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

        <p className="mt-5 text-xs text-gray-500">
          Prototype: registrations are currently held in page memory. Supabase persistence will be added later.
        </p>
      </div>
    </main>
  );
}
