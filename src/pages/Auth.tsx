import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Lock, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function AuthPage() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("owner@euginemedia.id");
  const [password, setPassword] = useState("EugineAdmin!2026");
  const [totpCode, setTotpCode] = useState("");
  const [needs2fa, setNeeds2fa] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ requires2fa?: boolean }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, totpCode: needs2fa ? totpCode : undefined }),
      });

      if (res.requires2fa) {
        setNeeds2fa(true);
        toast.info("Enter your 6-digit authenticator code.");
        return;
      }

      await refresh();
      navigate("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col justify-between bg-paper px-4 py-8 sm:px-8">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded bg-accent font-mono text-xs font-bold text-accent-ink">
            EM
          </span>
          <span className="font-display text-base font-bold tracking-tight text-ink">EuginePayroll</span>
        </div>
        <Link
          to="/employee-login"
          className="whitespace-nowrap rounded border border-rule bg-paper-2 px-3.5 py-2 font-mono text-xs font-medium text-ink hover:border-accent hover:text-accent"
        >
          Employee Portal →
        </Link>
      </div>

      <div className="mx-auto my-8 grid w-full max-w-5xl gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6">
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Eugine Media Group</p>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Payroll &amp; People Operations, verified at the ledger.
          </h1>
          <p className="mt-4 max-w-[54ch] text-sm text-muted sm:text-base">
            Dual-mode Indonesian PPh 21 &amp; BPJS engine with custom slab overrides, role-isolated finance tables,
            TOTP two-factor security, and instant PDF payslips.
          </p>

          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-rule pt-5">
            <div>
              <span className="block font-mono text-xs text-muted">OWNER</span>
              <button
                type="button"
                onClick={() => {
                  setEmail("owner@euginemedia.id");
                  setPassword("EugineAdmin!2026");
                }}
                className="mt-1 font-mono text-xs font-medium text-accent hover:underline"
              >
                owner@euginemedia.id
              </button>
            </div>
            <div>
              <span className="block font-mono text-xs text-muted">HR (No Money)</span>
              <button
                type="button"
                onClick={() => {
                  setEmail("hr@euginemedia.id");
                  setPassword("EugineAdmin!2026");
                }}
                className="mt-1 font-mono text-xs font-medium text-accent hover:underline"
              >
                hr@euginemedia.id
              </button>
            </div>
            <div>
              <span className="block font-mono text-xs text-muted">FINANCE</span>
              <button
                type="button"
                onClick={() => {
                  setEmail("finance@euginemedia.id");
                  setPassword("EugineAdmin!2026");
                }}
                className="mt-1 font-mono text-xs font-medium text-accent hover:underline"
              >
                finance@euginemedia.id
              </button>
            </div>
          </div>
        </div>

        <div className="wb-card p-6 sm:p-8 lg:col-span-6">
          <div className="flex items-center gap-2 text-ink">
            <Lock className="h-4 w-4 text-accent" />
            <h2 className="font-display text-lg font-semibold">Staff Workspace Sign In</h2>
          </div>
          <p className="mt-1 text-xs text-muted">Owner, HR, and Finance teams sign in with corporate credentials.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="staff-email">
                Corporate Email
              </label>
              <input
                id="staff-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="wb-input w-full text-sm"
                placeholder="name@euginemedia.id"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="staff-password">
                Password
              </label>
              <input
                id="staff-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="wb-input w-full text-sm"
              />
            </div>

            {needs2fa && (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-accent" htmlFor="staff-2fa">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  2FA Authenticator Code
                </label>
                <input
                  id="staff-2fa"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  className="wb-input w-full font-mono text-sm tracking-widest"
                  placeholder="000000"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-[44px] w-full items-center justify-center rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {submitting ? "Verifying session…" : needs2fa ? "Verify 2FA & Sign In" : "Sign In to Workspace"}
            </button>
          </form>
        </div>
      </div>

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between border-t border-rule pt-4 font-mono text-xs text-muted">
        <span>PT Eugine Media Group · Cibinong, Kab. Bogor</span>
        <span>HTTP-Only Cookie + RBAC + Audit Trail</span>
      </footer>
    </div>
  );
}
