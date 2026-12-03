
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  ShieldCheck,
  UserPlus,
  RefreshCw,
  Users,
} from "lucide-react";

type Tournament = {
  id: string;
  name: string;
};

type Organisation = {
  id: string;
  name: string;
  organisation_type: string;
};

const roleOptions = [
  { label: "Organiser", value: "organiser" },
  { label: "Official", value: "official" },
  { label: "Federation Official", value: "federation_official" },
];

const organisationTypes = [
  { label: "Club", value: "club" },
  { label: "School", value: "school" },
  { label: "Academy", value: "academy" },
];

export default function AdminRolesPage() {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("organiser");
  const [organisationType, setOrganisationType] = useState("club");
  const [scopeId, setScopeId] = useState("");

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);

  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [message, setMessage] = useState("");

  const [assignments, setAssignments] = useState<any[]>([]);

  const isTournamentRole = role === "organiser";
  const isFederationRole = role === "federation_official";
  const selectedScopeType = isTournamentRole
    ? "tournament"
    : isFederationRole
      ? "federation"
      : organisationType;

  const availableOrganisations = organisations.filter(
    (item) => item.organisation_type === selectedScopeType
  );

  useEffect(() => {
    async function initialise() {
      const { data: auth } = await supabase.auth.getUser();

      if (!auth.user) {
        window.location.href = "/login";
        return;
      }

      const { data: admin, error: adminError } =
        await supabase.rpc("is_platform_admin");

      if (adminError || !admin) {
        setIsAdmin(false);
        setChecking(false);
        return;
      }

      setIsAdmin(true);

      const [tournamentResult, organisationResult, roleResult] =
        await Promise.all([
          supabase
            .from("tournaments")
            .select("id, name")
            .order("name"),

          supabase
            .from("organisations")
            .select("id, name, organisation_type")
            .eq("is_active", true)
            .order("name"),

          supabase
            .from("user_roles")
            .select("id, user_id, role_name, scope_type, scope_id, is_active, created_at")
            .order("created_at", { ascending: false }),
        ]);

      if (tournamentResult.error) {
        setMessage("Could not load tournaments: " + tournamentResult.error.message);
      } else {
        setTournaments(tournamentResult.data || []);
      }

      if (organisationResult.error) {
        setMessage("Could not load organisations: " + organisationResult.error.message);
      } else {
        setOrganisations(organisationResult.data || []);
      }

      if (roleResult.error) {
        setMessage("Could not load role assignments: " + roleResult.error.message);
      } else {
        setAssignments(roleResult.data || []);
      }

      setChecking(false);
    }

    initialise();
  }, []);

  async function assignRole(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    if (!scopeId) {
      setMessage("Please select a tournament or organisation.");
      setLoading(false);
      return;
    }

    const { error } = await supabase.rpc("admin_assign_user_role", {
      p_email: email.trim(),
      p_role_name: role,
      p_scope_type: selectedScopeType,
      p_scope_id: scopeId,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage(`Successfully assigned ${role.replaceAll("_", " ")} to ${email}.`);
      setEmail("");
      setScopeId("");

      const { data } = await supabase
        .from("user_roles")
        .select("id, user_id, role_name, scope_type, scope_id, is_active, created_at")
        .order("created_at", { ascending: false });

      setAssignments(data || []);
    }

    setLoading(false);
  }

  async function deactivateRole(id: string) {
    const confirmed = window.confirm("Deactivate this role assignment?");
    if (!confirmed) return;

    const { error } = await supabase
      .from("user_roles")
      .update({ is_active: false })
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setAssignments((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, is_active: false } : item
      )
    );

    setMessage("Role assignment deactivated.");
  }

  if (checking) {
    return (
      <main className="min-h-screen bg-[#080f1c] p-10 text-white">
        Checking admin access...
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="min-h-screen bg-[#080f1c] p-10 text-white">
        <h1 className="text-2xl font-bold">Access denied</h1>
        <p className="mt-2 text-slate-400">
          Admin permission is required to manage roles.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080f1c] px-5 py-12 text-white">
      <div className="mx-auto max-w-5xl space-y-10">
        <header className="flex items-center gap-3">
          <ShieldCheck size={34} className="text-amber-400" />
          <div>
            <h1 className="text-3xl font-bold">Role Management</h1>
            <p className="text-sm text-slate-400">
              Manage Kanviont Chess user permissions
            </p>
          </div>
        </header>

        <form
          onSubmit={assignRole}
          className="space-y-6 rounded-2xl border border-slate-700 bg-[#101c2e] p-6"
        >
          <h2 className="text-xl font-semibold">Assign a role</h2>

          <div>
            <label className="mb-2 block text-sm text-slate-300">
              User email address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@example.com"
              className="w-full rounded-lg border border-slate-600 bg-[#080f1c] p-3 text-white"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-slate-300">
              Role
            </label>
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setScopeId("");
              }}
              className="w-full rounded-lg border border-slate-600 bg-[#080f1c] p-3 text-white"
            >
              {roleOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {role === "official" && (
            <div>
              <label className="mb-2 block text-sm text-slate-300">
                Official type
              </label>
              <select
                value={organisationType}
                onChange={(e) => {
                  setOrganisationType(e.target.value);
                  setScopeId("");
                }}
                className="w-full rounded-lg border border-slate-600 bg-[#080f1c] p-3 text-white"
              >
                {organisationTypes.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm text-slate-300">
              {isTournamentRole
                ? "Select tournament"
                : isFederationRole
                  ? "Select federation"
                  : `Select ${organisationType}`}
            </label>

            <select
              required
              value={scopeId}
              onChange={(e) => setScopeId(e.target.value)}
              className="w-full rounded-lg border border-slate-600 bg-[#080f1c] p-3 text-white"
            >
              <option value="">Choose an option</option>

              {isTournamentRole
                ? tournaments.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))
                : availableOrganisations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
            </select>

            {isTournamentRole && tournaments.length === 0 && (
              <p className="mt-2 text-xs text-amber-300">
                No tournaments found.
              </p>
            )}

            {!isTournamentRole && availableOrganisations.length === 0 && (
              <p className="mt-2 text-xs text-amber-300">
                No matching organisations found. Add one before assigning this role.
              </p>
            )}
          </div>

          {message && (
            <p className="rounded-lg bg-slate-800 p-3 text-sm text-amber-300">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 p-3 font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
          >
            {loading ? (
              <RefreshCw size={18} className="animate-spin" />
            ) : (
              <UserPlus size={18} />
            )}
            {loading ? "Assigning..." : "Assign Role"}
          </button>
        </form>

        <section className="rounded-2xl border border-slate-700 bg-[#101c2e] p-6">
          <div className="mb-5 flex items-center gap-3">
            <Users className="text-amber-400" />
            <h2 className="text-xl font-semibold">Role assignments</h2>
          </div>

          {assignments.length === 0 ? (
            <p className="text-sm text-slate-400">
              No role assignments yet.
            </p>
          ) : (
            <div className="space-y-3">
              {assignments.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 p-4"
                >
                  <div>
                    <p className="font-semibold capitalize">
                      {item.role_name.replaceAll("_", " ")}
                    </p>
                    <p className="text-xs text-slate-400">
                      {item.scope_type.replaceAll("_", " ")} · {item.scope_id}
                    </p>
                    <p className="text-xs text-slate-500">
                      User ID: {item.user_id}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className={item.is_active ? "text-green-400 text-sm" : "text-slate-500 text-sm"}>
                      {item.is_active ? "Active" : "Inactive"}
                    </span>

                    {item.is_active && (
                      <button
                        type="button"
                        onClick={() => deactivateRole(item.id)}
                        className="rounded-lg border border-red-500/40 px-3 py-2 text-sm text-red-300 hover:bg-red-500/10"
                      >
                        Deactivate
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
