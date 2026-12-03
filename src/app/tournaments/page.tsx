
import { Suspense } from "react";
import Link from "next/link";
import {
  Trophy,
  MapPin,
  Users,
  ArrowRight,
  Radio,
  Plus,
  ChevronRight,
  Crown,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

function formatDate(date: string | null) {
  if (!date) return "Date to be announced";

  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatStatus(status: string | null) {
  if (!status) return "Status unavailable";

  return status.replace(/_/g, " ").replace(/\b\w/g, (letter) =>
    letter.toUpperCase()
  );
}

async function TournamentContent() {
  const { data: tournaments, error } = await supabase
    .from("tournaments")
    .select("id, name, tournament_year, start_date, status")
    .order("start_date", { ascending: true, nullsFirst: false });

  if (error) {
    console.error("SUPABASE TOURNAMENT ERROR:", {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint,
    });
  }

  const events = tournaments ?? [];
  const liveEvents = events.filter((event) => event.status === "live").length;
  const years = new Set(
    events.map((event) => event.tournament_year).filter(Boolean)
  ).size;

  return (
    <main className="min-h-screen bg-[#080f1c] text-white">
      <section className="border-b border-white/10 bg-[#0b1524]">
        <div className="mx-auto max-w-[1450px] px-5 py-14 sm:px-8 lg:py-20">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-[#D6AD63]">
                <Trophy size={16} />
                THE COMPETITIVE ARENA
              </div>

              <h1 className="text-4xl font-black sm:text-6xl">
                Chess <span className="text-[#D6AD63]">Tournaments.</span>
              </h1>

              <p className="mt-5 max-w-2xl leading-8 text-gray-400">
                Discover competitions, follow events and explore tournament
                information from chess communities across Africa and beyond.
              </p>
            </div>

            <Link
              href="/tournaments/manage"
              className="inline-flex w-fit items-center gap-3 rounded-xl bg-[#D6AD63] px-6 py-4 font-bold text-[#101827] transition hover:bg-[#E7C17D]"
            >
              <Plus size={19} />
              Organiser dashboard
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1450px] gap-4 px-5 py-9 sm:grid-cols-3 sm:px-8">
        {[
          {
            label: "Events listed",
            value: String(events.length).padStart(2, "0"),
            icon: Trophy,
          },
          {
            label: "Years represented",
            value: String(years).padStart(2, "0"),
            icon: Crown,
          },
          {
            label: "Live broadcasts",
            value: String(liveEvents).padStart(2, "0"),
            icon: Radio,
          },
        ].map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.label}
              className="rounded-2xl border border-white/10 bg-[#0d1726] p-6"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-400">{stat.label}</span>
                <Icon size={20} className="text-[#D6AD63]" />
              </div>
              <p className="mt-4 text-3xl font-black">{stat.value}</p>
            </div>
          );
        })}
      </section>

      <section className="mx-auto max-w-[1450px] px-5 pb-20 sm:px-8">
        <div className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold">Explore tournaments</h2>
            <p className="mt-2 text-sm text-gray-500">
              Find competitions and follow their progress.
            </p>
          </div>
        </div>

        {error ? (
          <div className="mt-8 rounded-2xl border border-red-500/20 bg-red-500/5 p-7">
            <h3 className="font-bold text-red-300">
              Unable to load tournaments
            </h3>
            <p className="mt-2 text-sm text-gray-300">
              {error.message || "An unknown database error occurred."}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              Error code: {error.code || "Not provided"}
            </p>
            {error.details && (
              <p className="mt-2 text-xs text-gray-500">
                Details: {error.details}
              </p>
            )}
            {error.hint && (
              <p className="mt-2 text-xs text-gray-500">
                Hint: {error.hint}
              </p>
            )}
          </div>
        ) : events.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-white/10 bg-[#0d1726] px-6 py-16 text-center">
            <Trophy size={40} className="mx-auto text-[#D6AD63]" />
            <h3 className="mt-5 text-xl font-bold">No tournaments yet</h3>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-gray-400">
              Tournaments created through the organiser system will appear
              here.
            </p>
            <Link
              href="/tournaments/manage"
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#D6AD63] px-5 py-3 font-bold text-[#101827] hover:bg-[#E7C17D]"
            >
              Create a tournament
              <ArrowRight size={17} />
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 lg:grid-cols-2">
            {events.map((tournament, index) => (
              <article
                key={tournament.id}
                className="group overflow-hidden rounded-2xl border border-white/10 bg-[#0d1726] transition hover:border-[#D6AD63]/40"
              >
                <div className="flex min-h-[130px] items-center justify-between bg-gradient-to-br from-[#17283d] to-[#101827] p-7">
                  <div>
                    <span className="rounded-full border border-[#D6AD63]/30 bg-[#D6AD63]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D6AD63]">
                      {tournament.tournament_year ?? "Year unavailable"}
                    </span>
                    <p className="mt-5 text-sm text-gray-400">
                      KANVIONT CHESS EVENTS
                    </p>
                  </div>

                  <Trophy
                    size={55}
                    strokeWidth={1}
                    className="text-[#D6AD63]/70"
                  />
                </div>

                <div className="p-7">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      {formatStatus(tournament.status)}
                    </span>
                    <span className="text-xs text-gray-500">
                      {formatDate(tournament.start_date)}
                    </span>
                  </div>

                  <h3 className="mt-4 text-xl font-bold transition group-hover:text-[#D6AD63]">
                    {tournament.name}
                  </h3>

                  <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-sm text-gray-400">
                    <span className="flex items-center gap-2">
                      <MapPin size={16} className="text-[#D6AD63]" />
                      Location not provided
                    </span>
                    <span className="flex items-center gap-2">
                      <Users size={16} className="text-[#D6AD63]" />
                      Registration details unavailable
                    </span>
                  </div>

                  <div className="mt-7 flex items-center justify-between border-t border-white/10 pt-5">
                    <span className="text-xs text-gray-500">
                      Event #{String(index + 1).padStart(3, "0")}
                    </span>

                    <Link
                      href="/broadcast"
                      className="inline-flex items-center gap-2 text-sm font-bold text-[#D6AD63] hover:text-[#E7C17D]"
                    >
                      View event
                      <ChevronRight size={17} />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="mt-12 rounded-2xl border border-[#D6AD63]/20 bg-gradient-to-r from-[#17283d] to-[#101827] p-8 sm:p-10">
          <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-center">
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-[#D6AD63]">
                ORGANISE WITH KANVIONT
              </p>
              <h2 className="mt-3 text-2xl font-black sm:text-3xl">
                Bring your next tournament online.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-7 text-gray-400">
                Manage your chess events and give spectators a place to follow
                the action.
              </p>
            </div>

            <Link
              href="/tournaments/manage"
              className="inline-flex w-fit shrink-0 items-center gap-3 rounded-xl bg-[#D6AD63] px-6 py-4 font-bold text-[#101827] hover:bg-[#E7C17D]"
            >
              Get started
              <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

export default function TournamentsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#080f1c] p-10 text-white">
          <p className="text-[#D6AD63]">Loading tournaments...</p>
        </main>
      }
    >
      <TournamentContent />
    </Suspense>
  );
}
