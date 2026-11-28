import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { UserCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useEmployeeAuth } from "@/context/EmployeeAuthContext";

export default function EmployeeLoginPage() {
  const { refresh } = useEmployeeAuth();
  const navigate = useNavigate();
  const [nik, setNik] = useState("EMG-001");
  const [password, setPassword] = useState("Karyawan!2026");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/api/portal/login", {
        method: "POST",
        body: JSON.stringify({ nik, password }),
      });
      await refresh();
      navigate("/portal");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Portal login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col justify-between bg-paper px-4 py-8 sm:px-8">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded bg-accent font-mono text-xs font-bold text-accent-ink">
            EM
          </span>
          <span className="font-display text-base font-bold text-ink">Employee Self-Service</span>
        </div>
        <Link
          to="/auth"
          className="whitespace-nowrap rounded border border-rule bg-paper-2 px-3.5 py-2 font-mono text-xs font-medium text-ink hover:border-accent hover:text-accent"
        >
          ← Staff Login
        </Link>
      </div>

      <div className="mx-auto my-8 w-full max-w-md">
        <div className="wb-card p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-accent" />
            <h1 className="font-display text-xl font-bold text-ink">Employee Portal</h1>
          </div>
          <p className="mt-1 text-xs text-muted">
            Access your payslips, attendance clock, leave balance, and expense claims using your NIK or Employee Code.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="emp-nik">
                NIK or Employee Code
              </label>
              <input
                id="emp-nik"
                type="text"
                required
                value={nik}
                onChange={(e) => setNik(e.target.value)}
                className="wb-input w-full font-mono text-sm"
                placeholder="EMG-001 or 3174..."
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="emp-pw">
                Portal Password
              </label>
              <input
                id="emp-pw"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="wb-input w-full text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-[44px] w-full items-center justify-center rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {submitting ? "Signing in…" : "Open My Portal"}
            </button>
          </form>

          <div className="mt-5 border-t border-rule pt-4 font-mono text-[11px] text-muted">
            Demo: <span className="text-ink">EMG-001</span> (or <span className="text-ink">3174011205950001</span>) ·{" "}
            <span className="text-ink">Karyawan!2026</span>
          </div>
        </div>
      </div>

      <footer className="mx-auto flex w-full max-w-4xl items-center justify-between border-t border-rule pt-4 font-mono text-xs text-muted">
        <span>Eugine Media Group</span>
        <span>SHA-256 Token Session</span>
      </footer>
    </div>
  );
}
