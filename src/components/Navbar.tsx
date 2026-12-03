
"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Menu,
  X,
  House,
  Radio,
  Trophy,
  Database,
  Brain,
  Medal,
  Users,
} from "lucide-react";

const navigation = [
  { name: "Home", href: "/", icon: House },
  { name: "Broadcast", href: "/broadcast", icon: Radio },
  { name: "Tournaments", href: "/tournaments", icon: Trophy },
  { name: "Database", href: "/database", icon: Database },
  { name: "Analysis", href: "/analysis", icon: Brain },
  { name: "Rankings", href: "/rankings", icon: Medal },
  { name: "Clubs", href: "/clubs", icon: Users },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#101827]/95 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-3 sm:px-6">

        <Link
          href="/"
          onClick={() => setOpen(false)}
          className="flex shrink-0 items-center gap-2"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-xl font-black text-[#101827]">
            K
          </div>

          <div>
            <p className="text-lg font-black tracking-wide">
              KANVIONT
            </p>
            <p className="-mt-1 text-[9px] font-semibold tracking-[0.25em] text-amber-400">
              CHESS
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 xl:flex">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.name}
                href={item.href}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-300 transition hover:bg-white/10 hover:text-amber-400"
              >
                <Icon size={16} />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 sm:flex">
          <Link
            href="/login"
            className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-300 hover:text-white"
          >
            Log in
          </Link>

          <Link
            href="/register"
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-[#101827] transition hover:bg-amber-400"
          >
            Join Kanviont
          </Link>
        </div>

        <button
          onClick={() => setOpen(!open)}
          aria-label="Toggle navigation"
          className="rounded-lg border border-white/10 p-2 hover:bg-white/10 xl:hidden"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {open && (
        <nav className="border-t border-white/10 bg-[#101827] p-3 xl:hidden">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {navigation.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 rounded-lg p-3 text-sm font-medium text-gray-300 hover:bg-white/10 hover:text-amber-400"
                >
                  <Icon size={17} />
                  {item.name}
                </Link>
              );
            })}
          </div>

          <div className="mt-3 flex gap-2 border-t border-white/10 pt-3 sm:hidden">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="flex-1 rounded-lg bg-white/10 p-3 text-center text-sm"
            >
              Log in
            </Link>

            <Link
              href="/register"
              onClick={() => setOpen(false)}
              className="flex-1 rounded-lg bg-amber-500 p-3 text-center text-sm font-bold text-[#101827]"
            >
              Join Kanviont
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
