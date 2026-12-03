"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ShieldCheck,
  Save,
  RefreshCw,
  Loader2,
  Package,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type BroadcastPackage = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  max_rounds: number | null;
  max_boards: number | null;
  price_usd: number | null;
  is_active: boolean;
};

export default function AdminPackagesPage() {
  const [packages, setPackages] = useState<BroadcastPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [authorised, setAuthorised] = useState(false);

  async function loadPackages() {
    setLoading(true);
    setMessage("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setMessage("Please log in first.");
      setLoading(false);
      return;
    }

    const { data: isAdmin, error: adminError } =
      await supabase.rpc("is_platform_admin");

    if (adminError || !isAdmin) {
      setMessage("Access denied. Founder Admin access is required.");
      setLoading(false);
      return;
    }

    setAuthorised(true);

    const { data, error } = await supabase
      .from("broadcast_packages")
      .select(
        "id, name, slug, description, max_rounds, max_boards, price_usd, is_active"
      )
      .order("price_usd", { ascending: true, nullsFirst: false });

    if (error) {
      setMessage(error.message);
    } else {
      setPackages(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadPackages();
  }, []);

  function updatePackage(
    id: string,
    field: keyof BroadcastPackage,
    value: string | boolean
  ) {
    setPackages((current) =>
      current.map((item) => {
        if (item.id !== id) return item;

        if (field === "max_rounds" || field === "max_boards") {
          return {
            ...item,
            [field]: value === "" ? null : Number(value),
          };
        }

        if (field === "price_usd") {
          return {
            ...item,
            price_usd: value === "" ? null : Number(value),
          };
        }

        return { ...item, [field]: value };
      })
    );
  }

  async function savePackage(item: BroadcastPackage) {
    setSavingId(item.id);
    setMessage("");

    const { error } = await supabase
      .from("broadcast_packages")
      .update({
        price_usd: item.price_usd,
        max_rounds: item.max_rounds,
        max_boards: item.max_boards,
        is_active: item.is_active,
      })
      .eq("id", item.id);

    if (error) {
      setMessage(`Could not save ${item.name}: ${error.message}`);
    } else {
      setMessage(`${item.name} updated successfully.`);
    }

    setSavingId(null);
  }

  return (
    <main className="min-h-screen bg-[#070b14] px-5 py-10 text-white">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/admin"
          className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft size={16} />
          Back to Admin Centre
        </Link>

        <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-amber-400">
              <ShieldCheck size={17} />
              Founder controls
            </div>

            <h1 className="text-3xl font-bold sm:text-4xl">
              Broadcast packages
            </h1>

            <p className="mt-2 text-slate-400">
              Manage package prices, board limits and round limits.
            </p>
          </div>

          <button
            onClick={loadPackages}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm hover:bg-white/5"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {message && (
          <div className="mb-6 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-200">
            {message}
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-3 py-16 text-slate-400">
            <Loader2 className="animate-spin" size={20} />
            Loading packages...
          </div>
        ) : !authorised ? (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-red-300">
            {message || "You are not authorised to access this page."}
          </div>
        ) : (
          <>
            <div className="mb-6 rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5">
              <div className="flex items-center gap-3">
                <Package className="text-amber-400" size={22} />
                <div>
                  <h2 className="font-semibold">Package configuration</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Prices are in USD. Set a limit to zero only if you
                    intentionally want to allow no rounds or boards.
                    Leave a limit empty for unlimited.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-6">
              {packages.map((item) => (
                <section
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-[#101827] p-6"
                >
                  <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold">{item.name}</h2>
                      <p className="mt-1 text-sm text-slate-500">
                        Package slug: {item.slug}
                      </p>
                    </div>

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={item.is_active}
                        onChange={(e) =>
                          updatePackage(
                            item.id,
                            "is_active",
                            e.target.checked
                          )
                        }
                        className="h-4 w-4 accent-amber-400"
                      />
                      Active
                    </label>
                  </div>

                  {item.description && (
                    <p className="mb-5 text-sm text-slate-400">
                      {item.description}
                    </p>
                  )}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <label className="text-sm text-slate-400">
                      Price (USD)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.price_usd ?? ""}
                        onChange={(e) =>
                          updatePackage(
                            item.id,
                            "price_usd",
                            e.target.value
                          )
                        }
                        placeholder="Enter price"
                        className="mt-2 w-full rounded-xl border border-white/10 bg-[#070b14] px-4 py-3 text-white outline-none focus:border-amber-400"
                      />
                    </label>

                    <label className="text-sm text-slate-400">
                      Maximum rounds
                      <input
                        type="number"
                        min="1"
                        value={item.max_rounds ?? ""}
                        onChange={(e) =>
                          updatePackage(
                            item.id,
                            "max_rounds",
                            e.target.value
                          )
                        }
                        placeholder="Unlimited"
                        className="mt-2 w-full rounded-xl border border-white/10 bg-[#070b14] px-4 py-3 text-white outline-none focus:border-amber-400"
                      />
                    </label>

                    <label className="text-sm text-slate-400">
                      Maximum boards
                      <input
                        type="number"
                        min="1"
                        value={item.max_boards ?? ""}
                        onChange={(e) =>
                          updatePackage(
                            item.id,
                            "max_boards",
                            e.target.value
                          )
                        }
                        placeholder="Unlimited"
                        className="mt-2 w-full rounded-xl border border-white/10 bg-[#070b14] px-4 py-3 text-white outline-none focus:border-amber-400"
                      />
                    </label>
                  </div>

                  <div className="mt-6 flex justify-end">
                    <button
                      onClick={() => savePackage(item)}
                      disabled={savingId === item.id}
                      className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-semibold text-black transition hover:bg-amber-300 disabled:opacity-50"
                    >
                      {savingId === item.id ? (
                        <Loader2 className="animate-spin" size={17} />
                      ) : (
                        <Save size={17} />
                      )}
                      Save package
                    </button>
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}