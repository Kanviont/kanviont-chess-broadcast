
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  Users,
  Settings,
  CalendarDays,
  Save,
  Loader2,
  Package,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type HostingRequest = {
  id: string;
  tournament_id: string;
  organiser_user_id: string;
  requested_rounds: number;
  requested_boards: number;
  quoted_price_usd: number | null;
  status: string;
  payment_status: string;
  organiser_message: string | null;
  created_at: string;
  tournaments: {
    name: string;
    tournament_year: number;
    start_date: string | null;
  } | null;
  broadcast_packages: {
    name: string;
    price_usd: number | null;
  } | null;
};

type OrganiserApplication = {
  id: string;
  user_id: string;
  full_name: string;
  organisation_name: string | null;
  reason: string | null;
  status: string;
  created_at: string;
};

type BillingSettings = {
  early_access_ends_at: string;
  billing_enabled: boolean;
};

export default function AdminPage() {
  const [requests, setRequests] = useState<HostingRequest[]>([]);
  const [applications, setApplications] = useState<OrganiserApplication[]>([]);

  const [loading, setLoading] = useState(true);
  const [admin, setAdmin] = useState(false);
  const [message, setMessage] = useState("");

  const [filter, setFilter] = useState("pending");
  const [applicationFilter, setApplicationFilter] = useState("pending");
  const [processing, setProcessing] = useState<string | null>(null);

  const [billingSettings, setBillingSettings] =
    useState<BillingSettings | null>(null);

  const [billingDate, setBillingDate] = useState("2027-02-01T00:00");
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [savingBilling, setSavingBilling] = useState(false);

  async function loadApplications() {
    const { data, error } = await supabase
      .from("organizer_applications")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(`Could not load organiser applications: ${error.message}`);
      return;
    }

    setApplications(data || []);
  }

  async function loadBillingSettings() {
    const { data, error } = await supabase
      .from("platform_billing_settings")
      .select("early_access_ends_at, billing_enabled")
      .eq("id", true)
      .single();

    if (error) {
      setMessage(`Could not load billing settings: ${error.message}`);
      return;
    }

    setBillingSettings(data);

    const localDate = new Date(data.early_access_ends_at);

    const year = localDate.getFullYear();
    const month = String(localDate.getMonth() + 1).padStart(2, "0");
    const day = String(localDate.getDate()).padStart(2, "0");
    const hours = String(localDate.getHours()).padStart(2, "0");
    const minutes = String(localDate.getMinutes()).padStart(2, "0");

    setBillingDate(`${year}-${month}-${day}T${hours}:${minutes}`);
    setBillingEnabled(data.billing_enabled);
  }

  async function saveBillingSettings() {
    if (!billingDate) {
      setMessage("Please select a valid paid launch date.");
      return;
    }

    const selectedDate = new Date(billingDate);

    if (Number.isNaN(selectedDate.getTime())) {
      setMessage("The selected launch date is invalid.");
      return;
    }

    setSavingBilling(true);
    setMessage("");

    try {
      const { error } = await supabase
        .from("platform_billing_settings")
        .update({
          early_access_ends_at: selectedDate.toISOString(),
          billing_enabled: billingEnabled,
          updated_at: new Date().toISOString(),
        })
        .eq("id", true);

      if (error) {
        setMessage(`Could not save billing settings: ${error.message}`);
        return;
      }

      setMessage("Billing and launch settings saved.");

      setBillingSettings({
        early_access_ends_at: selectedDate.toISOString(),
        billing_enabled: billingEnabled,
      });
    } finally {
      setSavingBilling(false);
    }
  }

  async function loadRequests() {
    setLoading(true);
    setMessage("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        setAdmin(false);
        setMessage("Please sign in with your administrator account.");
        return;
      }

      const { data: isAdmin, error: adminError } =
        await supabase.rpc("is_platform_admin");

      if (adminError || !isAdmin) {
        setAdmin(false);
        setMessage(
          "Access denied. This account is not a platform administrator."
        );
        return;
      }

      setAdmin(true);

      const { data, error } = await supabase
        .from("tournament_hosting_requests")
        .select(`
          id,
          tournament_id,
          organiser_user_id,
          requested_rounds,
          requested_boards,
          quoted_price_usd,
          status,
          payment_status,
          organiser_message,
          created_at,
          tournaments (
            name,
            tournament_year,
            start_date
          ),
          broadcast_packages (
            name,
            price_usd
          )
        `)
        .order("created_at", { ascending: false });

      if (error) {
        setMessage(`Could not load hosting requests: ${error.message}`);
      } else {
        setRequests((data || []) as unknown as HostingRequest[]);
      }

      await Promise.all([
        loadApplications(),
        loadBillingSettings(),
      ]);
    } finally {
      setLoading(false);
    }
  }

  // Atomic organiser application review through Supabase RPC.
  async function reviewApplication(
    application: OrganiserApplication,
    decision: "approved" | "rejected"
  ) {
    const notes = window.prompt("Admin notes (optional):");

    if (notes === null) return;

    const confirmation = window.confirm(
      decision === "approved"
        ? `Approve ${application.full_name} as a Kanviont Chess organiser?`
        : `Reject ${application.full_name}'s organiser application?`
    );

    if (!confirmation) return;

    setProcessing(application.id);
    setMessage("");

    try {
      const { error } = await supabase.rpc(
        "review_organizer_application",
        {
          p_application_id: application.id,
          p_decision: decision,
          p_admin_notes: notes.trim() || null,
        }
      );

      if (error) {
        setMessage(
          `Could not review application: ${error.message}`
        );
        return;
      }

      setMessage(
        decision === "approved"
          ? `${application.full_name} has been approved as an organiser.`
          : `${application.full_name}'s application has been rejected.`
      );

      await loadApplications();
    } finally {
      setProcessing(null);
    }
  }

  async function updateRequest(
    id: string,
    status: "approved" | "rejected" | "changes_requested"
  ) {
    const notes =
      status === "rejected"
        ? window.prompt("Reason for rejection (optional):")
        : status === "changes_requested"
          ? window.prompt("What changes should the organiser make?")
          : "";

    if (status !== "approved" && notes === null) return;

    if (
      status === "approved" &&
      !window.confirm("Approve this tournament hosting request?")
    ) {
      return;
    }

    setProcessing(id);
    setMessage("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        setMessage("Your administrator session has expired.");
        return;
      }

      const { error } = await supabase
        .from("tournament_hosting_requests")
        .update({
          status,
          admin_notes: notes || null,
          reviewed_by: authData.user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (error) {
        setMessage(`Could not update request: ${error.message}`);
        return;
      }

      setMessage(`Request ${status.replace("_", " ")} successfully.`);
      await loadRequests();
    } finally {
      setProcessing(null);
    }
  }

  useEffect(() => {
    void loadRequests();
  }, []);

  const filtered = requests.filter((request) =>
    filter === "all" ? true : request.status === filter
  );

  const filteredApplications = applications.filter((application) =>
    applicationFilter === "all"
      ? true
      : application.status === applicationFilter
  );

  const pendingCount = requests.filter(
    (request) => request.status === "pending"
  ).length;

  const approvedCount = requests.filter(
    (request) => request.status === "approved"
  ).length;

  const rejectedCount = requests.filter(
    (request) => request.status === "rejected"
  ).length;

  const pendingApplications = applications.filter(
    (application) => application.status === "pending"
  ).length;

  const paidLaunchDate = billingSettings
    ? new Date(billingSettings.early_access_ends_at)
    : null;

  const paidPhaseStarted =
    !!billingSettings &&
    billingSettings.billing_enabled &&
    paidLaunchDate !== null &&
    new Date() >= paidLaunchDate;

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <div className="mx-auto max-w-7xl px-5 py-10">

        {/* HEADER */}
        <div className="mb-10 flex flex-wrap items-center justify-between gap-5">
          <div>
            <Link
              href="/"
              className="mb-5 inline-block text-sm text-gray-400 hover:text-white"
            >
              ← Back to Kanviont Chess
            </Link>

            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-[#d6ad60]/30 bg-[#d6ad60]/10 p-3">
                <ShieldCheck className="h-7 w-7 text-[#d6ad60]" />
              </div>

              <div>
                <h1 className="text-3xl font-bold">Admin Centre</h1>
                <p className="text-sm text-gray-400">
                  Kanviont Chess platform management
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={loadRequests}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm hover:bg-white/5 disabled:opacity-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-white/10 p-10 text-center text-gray-400">
            Checking administrator access...
          </div>
        ) : !admin ? (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-8">
            <XCircle className="mb-3 h-8 w-8 text-red-400" />

            <h2 className="text-xl font-semibold">
              Administrator access required
            </h2>

            <p className="mt-2 text-sm text-gray-400">{message}</p>

            <Link
              href="/login"
              className="mt-5 inline-block rounded-xl bg-[#d6ad60] px-5 py-3 font-semibold text-black"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <>
            {message && (
              <div className="mb-6 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-gray-300">
                {message}
              </div>
            )}

            {/* PLATFORM OVERVIEW */}
            <div className="mb-8 grid gap-4 sm:grid-cols-4">
              {[
                {
                  label: "Pending tournament requests",
                  value: pendingCount,
                  color: "text-yellow-400",
                },
                {
                  label: "Approved tournaments",
                  value: approvedCount,
                  color: "text-green-400",
                },
                {
                  label: "Rejected requests",
                  value: rejectedCount,
                  color: "text-red-400",
                },
                {
                  label: "Pending organiser applications",
                  value: pendingApplications,
                  color: "text-[#d6ad60]",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/10 bg-[#101827] p-6"
                >
                  <p className="text-sm text-gray-400">{item.label}</p>
                  <p className={`mt-2 text-3xl font-bold ${item.color}`}>
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            {/* BROADCAST PACKAGE MANAGEMENT */}
            <section className="mb-8 rounded-2xl border border-[#d6ad60]/20 bg-[#101827] p-6">
              <div className="flex flex-wrap items-center justify-between gap-5">
                <div className="flex items-center gap-4">
                  <div className="rounded-xl bg-[#d6ad60]/10 p-3">
                    <Package className="h-6 w-6 text-[#d6ad60]" />
                  </div>

                  <div>
                    <h2 className="text-xl font-bold">
                      Broadcast Packages
                    </h2>
                    <p className="mt-1 text-sm text-gray-400">
                      Manage package pricing, maximum boards and tournament rounds.
                    </p>
                  </div>
                </div>

                <Link
                  href="/admin/packages"
                  className="rounded-xl bg-[#d6ad60] px-5 py-3 font-semibold text-black transition hover:bg-[#e7c27d]"
                >
                  Manage packages →
                </Link>
              </div>
            </section>

            {/* BILLING AND LAUNCH SETTINGS */}
            <section className="mb-8 rounded-2xl border border-[#d6ad60]/20 bg-[#101827]">
              <div className="flex items-center gap-3 border-b border-white/10 p-6">
                <Settings className="h-6 w-6 text-[#d6ad60]" />

                <div>
                  <h2 className="text-xl font-bold">
                    Billing & launch settings
                  </h2>
                  <p className="mt-1 text-sm text-gray-400">
                    Control when Kanviont Chess starts charging for broadcasting.
                  </p>
                </div>
              </div>

              <div className="space-y-6 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#080d18] p-5">
                  <div>
                    <p className="font-semibold">
                      Paid broadcasting status
                    </p>

                    <p className="mt-1 text-sm text-gray-400">
                      {paidPhaseStarted
                        ? "The scheduled paid launch date has arrived."
                        : billingEnabled
                          ? "Paid broadcasting is scheduled but has not started."
                          : "Billing is disabled. Broadcasting remains free."}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-4 py-2 text-sm font-semibold ${
                      paidPhaseStarted
                        ? "bg-yellow-500/10 text-yellow-300"
                        : "bg-green-500/10 text-green-300"
                    }`}
                  >
                    {paidPhaseStarted ? "Paid phase active" : "Free access"}
                  </span>
                </div>

                <label className="block">
                  <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-300">
                    <CalendarDays className="h-4 w-4 text-[#d6ad60]" />
                    Scheduled paid launch date and time
                  </span>

                  <input
                    type="datetime-local"
                    value={billingDate}
                    onChange={(event) => setBillingDate(event.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-white outline-none focus:border-[#d6ad60] sm:max-w-md"
                  />

                  <span className="mt-2 block text-xs text-gray-500">
                    Uses your browser's local time. The saved timestamp is converted to UTC.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-[#080d18] p-5">
                  <input
                    type="checkbox"
                    checked={billingEnabled}
                    onChange={(event) => setBillingEnabled(event.target.checked)}
                    className="mt-1 h-5 w-5 accent-[#d6ad60]"
                  />

                  <span>
                    <span className="block font-semibold">
                      Enable paid broadcasting
                    </span>

                    <span className="mt-1 block text-sm text-gray-400">
                      When enabled, paid broadcasting will activate automatically once the scheduled date and time arrive. Turn this off to keep early access free.
                    </span>
                  </span>
                </label>

                <button
                  onClick={saveBillingSettings}
                  disabled={savingBilling || !billingDate}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#d6ad60] px-6 py-3 font-bold text-black transition hover:bg-[#e7c27d] disabled:opacity-50"
                >
                  {savingBilling ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Save billing settings
                    </>
                  )}
                </button>
              </div>
            </section>

            {/* ORGANISER APPLICATIONS */}
            <section className="mb-8 rounded-2xl border border-white/10 bg-[#101827]">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 p-6">
                <div className="flex items-center gap-3">
                  <Users className="h-6 w-6 text-[#d6ad60]" />

                  <div>
                    <h2 className="text-xl font-bold">
                      Organiser applications
                    </h2>
                    <p className="mt-1 text-sm text-gray-400">
                      Approve or reject people requesting organiser access.
                    </p>
                  </div>
                </div>

                <select
                  value={applicationFilter}
                  onChange={(event) => setApplicationFilter(event.target.value)}
                  className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-2 text-sm"
                >
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="all">All applications</option>
                </select>
              </div>

              <div className="divide-y divide-white/10">
                {filteredApplications.length === 0 ? (
                  <div className="p-12 text-center">
                    <Clock className="mx-auto mb-3 h-9 w-9 text-gray-500" />
                    <p className="font-medium">
                      No organiser applications here
                    </p>
                    <p className="mt-2 text-sm text-gray-500">
                      New applications will appear here.
                    </p>
                  </div>
                ) : (
                  filteredApplications.map((application) => (
                    <div key={application.id} className="p-6">
                      <div className="flex flex-wrap items-start justify-between gap-5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-3">
                            <h3 className="text-lg font-bold">
                              {application.full_name}
                            </h3>

                            <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-gray-300">
                              {application.status}
                            </span>
                          </div>

                          <p className="mt-2 text-sm text-gray-400">
                            Organisation: {application.organisation_name || "Not provided"}
                          </p>

                          {application.reason && (
                            <p className="mt-3 max-w-2xl text-sm text-gray-300">
                              Reason: {application.reason}
                            </p>
                          )}

                          <p className="mt-3 break-all text-xs text-gray-500">
                            Account ID: {application.user_id}
                          </p>

                          <p className="mt-1 text-xs text-gray-500">
                            Submitted: {new Date(application.created_at).toLocaleDateString()}
                          </p>
                        </div>

                        {application.status === "pending" && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              disabled={processing === application.id}
                              onClick={() => reviewApplication(application, "approved")}
                              className="flex items-center gap-2 rounded-lg bg-green-500/15 px-4 py-2 text-sm text-green-300 hover:bg-green-500/25 disabled:opacity-50"
                            >
                              {processing === application.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-4 w-4" />
                              )}
                              Approve organiser
                            </button>

                            <button
                              disabled={processing === application.id}
                              onClick={() => reviewApplication(application, "rejected")}
                              className="flex items-center gap-2 rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                            >
                              <XCircle className="h-4 w-4" />
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* TOURNAMENT HOSTING REQUESTS */}
            <section className="rounded-2xl border border-white/10 bg-[#101827]">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 p-6">
                <div>
                  <h2 className="text-xl font-bold">
                    Tournament applications
                  </h2>
                  <p className="mt-1 text-sm text-gray-400">
                    Review and manage broadcasting requests.
                  </p>
                </div>

                <select
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-2 text-sm"
                >
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="changes_requested">Changes requested</option>
                  <option value="rejected">Rejected</option>
                  <option value="all">All requests</option>
                </select>
              </div>

              <div className="divide-y divide-white/10">
                {filtered.length === 0 ? (
                  <div className="p-12 text-center">
                    <Clock className="mx-auto mb-3 h-9 w-9 text-gray-500" />
                    <p className="font-medium">
                      No applications here yet
                    </p>
                    <p className="mt-2 text-sm text-gray-500">
                      New tournament hosting applications will appear here.
                    </p>
                  </div>
                ) : (
                  filtered.map((request) => (
                    <div key={request.id} className="p-6">
                      <div className="flex flex-wrap items-start justify-between gap-5">
                        <div>
                          <div className="flex flex-wrap items-center gap-3">
                            <h3 className="text-lg font-bold">
                              {request.tournaments?.name || "Unnamed tournament"}
                            </h3>

                            <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-gray-300">
                              {request.status.replace("_", " ")}
                            </span>
                          </div>

                          <p className="mt-2 text-sm text-gray-400">
                            {request.tournaments?.tournament_year || "Year not set"}
                            {" · "}
                            {request.broadcast_packages?.name || "Package unavailable"}
                            {" · "}
                            {request.requested_rounds} rounds
                            {" · "}
                            {request.requested_boards} boards
                          </p>

                          <p className="mt-2 text-sm text-gray-400">
                            Requested price: $
                            {Number(
                              request.quoted_price_usd ??
                                request.broadcast_packages?.price_usd ??
                                0
                            ).toFixed(2)}
                          </p>

                          <p className="mt-1 break-all text-xs text-gray-500">
                            Organiser account: {request.organiser_user_id}
                          </p>

                          {request.organiser_message && (
                            <p className="mt-3 max-w-2xl text-sm text-gray-300">
                              Message: {request.organiser_message}
                            </p>
                          )}

                          <p className="mt-2 text-xs text-gray-500">
                            Payment: {request.payment_status}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {request.status === "pending" && (
                            <>
                              <button
                                disabled={processing === request.id}
                                onClick={() => updateRequest(request.id, "approved")}
                                className="flex items-center gap-2 rounded-lg bg-green-500/15 px-4 py-2 text-sm text-green-300 hover:bg-green-500/25 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                Approve
                              </button>

                              <button
                                disabled={processing === request.id}
                                onClick={() => updateRequest(request.id, "changes_requested")}
                                className="rounded-lg border border-yellow-500/30 px-4 py-2 text-sm text-yellow-300 hover:bg-yellow-500/10 disabled:opacity-50"
                              >
                                Request changes
                              </button>

                              <button
                                disabled={processing === request.id}
                                onClick={() => updateRequest(request.id, "rejected")}
                                className="flex items-center gap-2 rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                              >
                                <XCircle className="h-4 w-4" />
                                Reject
                              </button>
                            </>
                          )}

                          <Link
                            href="/broadcast"
                            className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-gray-300 hover:bg-white/5"
                          >
                            View broadcasts
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* QUICK LINKS */}
            <div className="mt-8 flex flex-wrap gap-3 text-sm">
              <Link
                href="/tournaments"
                className="text-gray-400 hover:text-white"
              >
                Public tournaments →
              </Link>

              <Link
                href="/tournaments/manage"
                className="text-gray-400 hover:text-white"
              >
                Organiser dashboard →
              </Link>

              <Link
                href="/admin/packages"
                className="text-gray-400 hover:text-white"
              >
                Broadcast packages →
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
