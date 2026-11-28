import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ShieldCheck, UserPlus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { BrandLoader, PageHeader, SectionCard, StatusBadge } from "@/components/kit";

interface StaffRow {
  id: string;
  email: string;
  name: string;
  role: string;
  totp_enabled: number;
  is_active: number;
}

export default function UsersSecurityPage() {
  const { user, role, refresh } = useAuth();
  const qc = useQueryClient();
  const [setupSecret, setSetupSecret] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<"hr" | "finance" | "owner">("hr");
  const [newPassword, setNewPassword] = useState("");

  const usersQuery = useQuery({
    queryKey: ["platform", "users"],
    queryFn: () => apiFetch<{ users: StaffRow[] }>("/api/platform/users"),
    enabled: role === "owner",
  });

  const setup2faMut = useMutation({
    mutationFn: () => apiFetch<{ secret: string; otpauthUri: string }>("/api/auth/2fa/setup", { method: "POST" }),
    onSuccess: (d) => setSetupSecret(d),
    onError: (e) => toast.error(e.message),
  });

  const verify2faMut = useMutation({
    mutationFn: (code: string) => apiFetch("/api/auth/2fa/verify", { method: "POST", body: JSON.stringify({ code }) }),
    onSuccess: async () => {
      toast.success("Two-factor authentication enabled");
      setSetupSecret(null);
      setTotpCode("");
      await refresh();
      void qc.invalidateQueries({ queryKey: ["platform", "users"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const disable2faMut = useMutation({
    mutationFn: () => apiFetch("/api/auth/2fa/disable", { method: "POST" }),
    onSuccess: async () => {
      toast.success("Two-factor authentication disabled");
      await refresh();
      void qc.invalidateQueries({ queryKey: ["platform", "users"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const createUserMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/platform/users", {
        method: "POST",
        body: JSON.stringify({ name: newName, email: newEmail, role: newRole, password: newPassword }),
      }),
    onSuccess: () => {
      toast.success("Staff account created");
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      void qc.invalidateQueries({ queryKey: ["platform", "users"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const handleCreateUser = (e: FormEvent) => {
    e.preventDefault();
    createUserMut.mutate();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Access Control"
        subtitle="Manage TOTP two-factor authentication and staff workspace roles."
      />

      <SectionCard
        title="My Two-Factor Authentication (TOTP)"
        description="Protect your staff account with Google Authenticator, 1Password, or Authy."
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className={`h-5 w-5 ${user?.totpEnabled ? "text-[var(--color-ok)]" : "text-muted"}`} />
            <div>
              <p className="text-sm font-medium text-ink">
                Status: {user?.totpEnabled ? "Enabled (Active)" : "Not Enabled"}
              </p>
              <p className="text-xs text-muted">RFC 6238 6-digit time-based one-time password</p>
            </div>
          </div>

          {user?.totpEnabled ? (
            <button
              type="button"
              onClick={() => disable2faMut.mutate()}
              className="h-[44px] rounded border border-rule px-4 text-sm font-medium text-ink hover:bg-paper-3"
            >
              Disable 2FA
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setup2faMut.mutate()}
              className="h-[44px] rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:opacity-95"
            >
              Enable 2FA
            </button>
          )}
        </div>

        {setupSecret && (
          <div className="mt-5 space-y-3 border-t border-rule pt-4">
            <p className="text-xs text-muted">
              Add this secret key manually in your authenticator app, then enter the 6-digit code to activate:
            </p>
            <div className="rounded border border-rule bg-paper px-3 py-2 font-mono text-xs text-ink">
              Secret: <span className="font-bold text-accent">{setupSecret.secret}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="6-digit code"
                className="wb-input w-44 font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => verify2faMut.mutate(totpCode)}
                className="h-[44px] rounded bg-accent px-4 text-sm font-medium text-accent-ink"
              >
                Verify &amp; Activate
              </button>
            </div>
          </div>
        )}
      </SectionCard>

      {role === "owner" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SectionCard title="Staff Accounts" description="Owner-managed workspace access" className="lg:col-span-7">
            {usersQuery.isLoading ? (
              <BrandLoader />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                      <th className="pb-2 pr-4">Name</th>
                      <th className="pb-2 pr-4">Email</th>
                      <th className="pb-2 pr-4">Role</th>
                      <th className="pb-2">2FA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {(usersQuery.data?.users ?? []).map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-4 font-medium text-ink">{u.name}</td>
                        <td className="py-2.5 pr-4 font-mono text-xs text-muted">{u.email}</td>
                        <td className="py-2.5 pr-4">
                          <StatusBadge status={u.role} />
                        </td>
                        <td className="py-2.5 font-mono text-xs">{u.totp_enabled ? "ON" : "OFF"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Invite Staff Member" description="Assign Owner, HR, or Finance role" className="lg:col-span-5">
            <form onSubmit={handleCreateUser} className="space-y-3">
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full name"
                className="wb-input w-full text-sm"
              />
              <input
                required
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="email@euginemedia.id"
                className="wb-input w-full text-sm"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "hr" | "finance" | "owner")}
                className="wb-input w-full text-sm"
              >
                <option value="hr">HR (People &amp; Attendance, No Money)</option>
                <option value="finance">Finance (Payroll &amp; Salaries)</option>
                <option value="owner">Owner (Full Access)</option>
              </select>
              <input
                required
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Initial password (min 8 chars)"
                className="wb-input w-full text-sm"
              />
              <button
                type="submit"
                disabled={createUserMut.isPending}
                className="inline-flex h-[44px] w-full items-center justify-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink"
              >
                <UserPlus className="h-4 w-4" />
                <span>Create Staff Account</span>
              </button>
            </form>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
