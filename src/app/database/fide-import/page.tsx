"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Upload,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Database,
  Users,
  Search,
  X,
  Filter,
} from "lucide-react";

type FideRecord = {
  fide_id: string;
  name: string;
  federation: string;
  title: string;
  sex: string;
  birth_year: number | null;
  standard_rating: number | null;
  standard_games: number | null;
  standard_k: number | null;
  rapid_rating: number | null;
  rapid_games: number | null;
  rapid_k: number | null;
  blitz_rating: number | null;
  blitz_games: number | null;
  blitz_k: number | null;
  inactive_flag: string;
  source_record: Record<string, string>;
};

type PreviewRecord = FideRecord & {
  errors: string[];
};

const MAX_FILE_SIZE = 100 * 1024 * 1024;

function normalizeHeader(value: string) {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(field.trim());
      field = "";
    } else if (char === "\n") {
      row.push(field.trim());
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (quoted) {
    throw new Error("The CSV contains an unclosed quoted field.");
  }

  row.push(field.trim());
  if (row.some((value) => value !== "")) rows.push(row);

  return rows;
}

function getValue(
  record: Record<string, string>,
  ...names: string[]
) {
  for (const name of names) {
    const value = record[name];
    if (value !== undefined && value.trim() !== "") {
      return value.trim();
    }
  }

  return "";
}

function numberValue(value: string | undefined): number | null {
  if (!value || !value.trim()) return null;

  const cleaned = value.trim().replace(/,/g, "");

  if (!/^\d+$/.test(cleaned)) return null;

  const result = Number(cleaned);

  return Number.isSafeInteger(result) ? result : null;
}

function mapRecord(
  headers: string[],
  values: string[]
): FideRecord {
  const source: Record<string, string> = {};

  headers.forEach((header, index) => {
    source[header] = values[index] || "";
  });

  return {
    fide_id: getValue(source, "fide_id", "fideid", "id", "player_id"),
    name: getValue(source, "name", "player_name", "full_name"),
    federation: getValue(source, "federation", "fed", "country"),
    title: getValue(source, "title", "player_title"),
    sex: getValue(source, "sex", "gender"),
    birth_year: numberValue(
      getValue(source, "birth_year", "birthyear", "year_of_birth")
    ),

    standard_rating: numberValue(
      getValue(source, "standard_rating", "standard", "rating")
    ),
    standard_games: numberValue(
      getValue(source, "standard_games", "standardgames")
    ),
    standard_k: numberValue(
      getValue(source, "standard_k", "standardk")
    ),

    rapid_rating: numberValue(
      getValue(source, "rapid_rating", "rapid")
    ),
    rapid_games: numberValue(
      getValue(source, "rapid_games", "rapidgames")
    ),
    rapid_k: numberValue(
      getValue(source, "rapid_k", "rapidk")
    ),

    blitz_rating: numberValue(
      getValue(source, "blitz_rating", "blitz")
    ),
    blitz_games: numberValue(
      getValue(source, "blitz_games", "blitzgames")
    ),
    blitz_k: numberValue(
      getValue(source, "blitz_k", "blitzk")
    ),

    inactive_flag: getValue(
      source,
      "inactive_flag",
      "inactive",
      "flag"
    ),

    source_record: source,
  };
}

function validateRecord(record: FideRecord): string[] {
  const errors: string[] = [];

  if (!/^\d{1,12}$/.test(record.fide_id)) {
    errors.push("Invalid FIDE ID");
  }

  if (!record.name) {
    errors.push("Missing player name");
  }

  if (
    record.birth_year !== null &&
    (record.birth_year < 1800 || record.birth_year > 2100)
  ) {
    errors.push("Invalid birth year");
  }

  const ratings = [
    record.standard_rating,
    record.rapid_rating,
    record.blitz_rating,
  ];

  if (
    ratings.some(
      (rating) => rating !== null && (rating < 0 || rating > 4000)
    )
  ) {
    errors.push("Rating outside expected range");
  }

  return errors;
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <div className="flex items-center justify-between text-slate-400">
        <span className="text-sm">{label}</span>
        {icon}
      </div>
      <p className="mt-3 text-3xl font-bold">
        {value.toLocaleString()}
      </p>
    </div>
  );
}

export default function FideImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [records, setRecords] = useState<FideRecord[]>([]);
  const [listDate, setListDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [showInvalidOnly, setShowInvalidOnly] = useState(false);
useEffect(() => {
  setListDate(new Date().toISOString().slice(0, 10));
}, []);
  const prepareFile = useCallback(
    async (selected: File) => {
      setError("");
      setNotice("");
      setRecords([]);

      if (!selected.name.toLowerCase().endsWith(".csv")) {
        setError("Upload a CSV file.");
        return;
      }

      if (selected.size > MAX_FILE_SIZE) {
        setError("The file exceeds the 100 MB upload limit.");
        return;
      }

      if (selected.size === 0) {
        setError("The selected file is empty.");
        return;
      }

      if (!listDate || Number.isNaN(Date.parse(listDate))) {
        setError("Select a valid rating list date.");
        return;
      }

      setLoading(true);
      setFile(selected);

      try {
        const text = await selected.text();
        const rows = parseCsv(text);

        if (rows.length < 2) {
          throw new Error(
            "The CSV must contain headers and player records."
          );
        }

        const headers = rows[0].map(normalizeHeader);

        if (
          !headers.includes("fide_id") &&
          !headers.includes("fideid") &&
          !headers.includes("id") &&
          !headers.includes("player_id")
        ) {
          throw new Error(
            "Could not identify the FIDE ID column in this CSV."
          );
        }

        const importedRecords = rows
          .slice(1)
          .map((row) => mapRecord(headers, row));

        setRecords(importedRecords);

        setNotice(
          `${importedRecords.length.toLocaleString()} records loaded for validation.`
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not read the CSV file."
        );
      } finally {
        setLoading(false);
      }
    },
    [listDate]
  );

  const validated = useMemo<PreviewRecord[]>(() => {
    return records.map((record) => ({
      ...record,
      errors: validateRecord(record),
    }));
  }, [records]);

  const duplicateIds = useMemo(() => {
    const counts = new Map<string, number>();

    validated.forEach((record) => {
      if (record.fide_id) {
        counts.set(
          record.fide_id,
          (counts.get(record.fide_id) || 0) + 1
        );
      }
    });

    return new Set(
      [...counts.entries()]
        .filter(([, count]) => count > 1)
        .map(([id]) => id)
    );
  }, [validated]);

  const validCount = validated.filter(
    (record) =>
      record.errors.length === 0 &&
      !duplicateIds.has(record.fide_id)
  ).length;

  const invalidCount = validated.length - validCount;

  const visibleRecords = useMemo(() => {
    const term = search.trim().toLowerCase();

    return validated
      .filter((record) => {
        const matchesSearch =
          !term ||
          record.name.toLowerCase().includes(term) ||
          record.fide_id.includes(term) ||
          record.federation.toLowerCase().includes(term);

        const invalid =
          record.errors.length > 0 ||
          duplicateIds.has(record.fide_id);

        return matchesSearch && (!showInvalidOnly || invalid);
      })
      .slice(0, 500);
  }, [validated, search, showInvalidOnly, duplicateIds]);

  function reset() {
    setFile(null);
    setRecords([]);
    setError("");
    setNotice("");
    setSearch("");
    setShowInvalidOnly(false);
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-white md:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/database"
              className="mb-4 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
            >
              <ArrowLeft size={16} />
              Games Database
            </Link>

            <h1 className="text-3xl font-bold">
              FIDE Ratings Import
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Import and validate official FIDE player and rating records.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-sm">
            <Database size={17} />
            FIDE Database
          </div>
        </div>

        <section className="grid gap-4 md:grid-cols-3">
          <StatCard
            label="Records loaded"
            value={validated.length}
            icon={<Users size={20} />}
          />
          <StatCard
            label="Valid records"
            value={validCount}
            icon={<CheckCircle2 size={20} />}
          />
          <StatCard
            label="Invalid / duplicate"
            value={invalidCount}
            icon={<AlertCircle size={20} />}
          />
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-2 text-lg font-semibold">
            1. Select FIDE rating list
          </h2>

          <p className="mb-4 text-sm text-slate-400">
            Select the official rating list date.
          </p>

          <input
            type="date"
            value={listDate}
            onChange={(event) => {
              setListDate(event.target.value);
              setRecords([]);
              setNotice("");
            }}
            className="mb-6 w-full max-w-xs rounded-lg border border-slate-700 bg-slate-950 px-3 py-3 text-white"
          />

          <h2 className="mb-3 text-lg font-semibold">
            2. Upload FIDE CSV file
          </h2>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-950 p-10 text-center transition hover:border-blue-500">
            <Upload size={32} className="mb-3 text-blue-400" />

            <span className="font-medium">
              {file ? file.name : "Choose FIDE CSV file"}
            </span>

            <span className="mt-2 text-sm text-slate-500">
              CSV format · Maximum 100 MB
            </span>

            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              disabled={loading}
              onChange={(event) => {
                const selected = event.target.files?.[0];
                if (selected) void prepareFile(selected);
                event.target.value = "";
              }}
            />
          </label>

          {loading && (
            <div className="mt-4 flex items-center gap-2 text-sm text-blue-400">
              <RefreshCw size={16} className="animate-spin" />
              Reading and validating records...
            </div>
          )}

          {file && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 p-3">
              <div className="flex items-center gap-2 text-sm text-slate-300">
                <FileSpreadsheet size={18} />
                {(file.size / 1024 / 1024).toFixed(2)} MB
              </div>

              <button
                type="button"
                onClick={reset}
                className="flex items-center gap-2 text-sm text-red-400 hover:text-red-300"
              >
                <X size={16} />
                Remove file
              </button>
            </div>
          )}
        </section>

        {error && (
          <div className="flex items-start gap-3 rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-300">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-3 rounded-lg border border-emerald-900 bg-emerald-950/30 p-4 text-sm text-emerald-300">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
            {notice}
          </div>
        )}

        {records.length > 0 && (
          <section className="space-y-5 rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">
                  3. Validate import preview
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {file?.name} · List date {listDate}
                </p>
              </div>

              <span className="rounded-lg border border-amber-800 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
                Preview only — not imported
              </span>
            </div>

            <div className="rounded-lg border border-amber-800 bg-amber-950/20 p-4 text-sm text-amber-200">
              Database writing is not enabled yet. No FIDE records have been saved.
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setShowInvalidOnly(!showInvalidOnly)}
                className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm ${
                  showInvalidOnly
                    ? "border-amber-500 bg-amber-950"
                    : "border-slate-700 hover:bg-slate-800"
                }`}
              >
                <Filter size={16} />
                {showInvalidOnly ? "Show all records" : "Show invalid only"}
              </button>

              <div className="relative min-w-56 flex-1">
                <Search
                  size={17}
                  className="absolute left-3 top-3 text-slate-500"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, FIDE ID or federation"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full min-w-[1000px] text-left text-sm">
                <thead className="bg-slate-950 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">FIDE ID</th>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-4 py-3">Federation</th>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Standard</th>
                    <th className="px-4 py-3">Rapid</th>
                    <th className="px-4 py-3">Blitz</th>
                    <th className="px-4 py-3">Validation</th>
                  </tr>
                </thead>

                <tbody>
                  {visibleRecords.map((record, index) => {
                    const duplicate = duplicateIds.has(record.fide_id);
                    const invalid =
                      record.errors.length > 0 || duplicate;

                    return (
                      <tr
                        key={`${record.fide_id}-${index}`}
                        className="border-t border-slate-800"
                      >
                        <td className="px-4 py-3 font-mono text-blue-300">
                          {record.fide_id || "—"}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {record.name || "Missing name"}
                        </td>
                        <td className="px-4 py-3">
                          {record.federation || "—"}
                        </td>
                        <td className="px-4 py-3">
                          {record.title || "—"}
                        </td>
                        <td className="px-4 py-3">
                          {record.standard_rating ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          {record.rapid_rating ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          {record.blitz_rating ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          {invalid ? (
                            <span className="text-red-400">
                              {duplicate
                                ? "Duplicate FIDE ID"
                                : record.errors.join(", ")}
                            </span>
                          ) : (
                            <span className="text-emerald-400">
                              Valid
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-slate-500">
              Showing {visibleRecords.length.toLocaleString()} of{" "}
              {validated.length.toLocaleString()} records. Preview is limited to the first 500 matching rows.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}