import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { BrandLoader, Money, PageHeader, SectionCard, StatusBadge } from "@/components/kit";

interface CashbonRow {
  id: string;
  employee_code: string;
  full_name: string;
  department_name: string;
  amount: number;
  remaining_amount: number;
  installments: number;
  monthly_deduction: number;
  reason: string;
  status: string;
  created_at: string;
}

interface EmployeeOption {
  id: string;
  employee_code: string;
  full_name: string;
}

export default function CashbonPage() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [amount, setAmount] = useState(1_000_000);
  const [installments, setInstallments] = useState(1);
  const [reason, setReason] = useState("");

  const query = useQuery({
    queryKey: ["expenses", "cashbons"],
    queryFn: () => apiFetch<{ cashbons: CashbonRow[] }>("/api/cashbons"),
  });

  const empQuery = useQuery({
    queryKey: ["people", "employees"],
    queryFn: () => apiFetch<{ employees: EmployeeOption[] }>("/api/employees"),
  });

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/cashbons", {
        method: "POST",
        body: JSON.stringify({
          employeeId: employeeId || empQuery.data?.employees?.[0]?.id,
          amount: Number(amount),
          installments: Number(installments),
          reason,
        }),
      }),
    onSuccess: () => {
      toast.success("Cashbon created & activated for payroll deduction");
      setShowAdd(false);
      setReason("");
      void qc.invalidateQueries({ queryKey: ["expenses", "cashbons"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const approveMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "approved" | "rejected" }) =>
      apiFetch(`/api/cashbons/${id}/approve`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: () => {
      toast.success("Cashbon approval updated");
      void qc.invalidateQueries({ queryKey: ["expenses", "cashbons"] });
    },
  });

  const disburseMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/cashbons/${id}/disburse`, { method: "PATCH" }),
    onSuccess: () => {
      toast.success("Cashbon activated — will auto-deduct in monthly payroll");
      void qc.invalidateQueries({ queryKey: ["expenses", "cashbons"] });
    },
  });

  if (query.isLoading) return <BrandLoader />;

  const canApprove = role === "owner" || role === "hr";
  const canDisburse = role === "owner" || role === "finance";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cashbon & Salary Advances"
        subtitle="Active cashbons automatically deduct monthly installments during payroll generation."
        actions={
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex h-[44px] items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink"
          >
            <Plus className="h-4 w-4" />
            <span>New Cashbon</span>
          </button>
        }
      />

      <SectionCard>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-3 pr-4">Employee</th>
                <th className="pb-3 pr-4">Reason</th>
                <th className="pb-3 pr-4 text-right">Total</th>
                <th className="pb-3 pr-4 text-right">Remaining</th>
                <th className="pb-3 pr-4 text-right">Monthly Cut</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {(query.data?.cashbons ?? []).map((row) => (
                <tr key={row.id} className="hover:bg-paper-3/60">
                  <td className="py-3 pr-4">
                    <div className="font-medium text-ink">{row.full_name}</div>
                    <div className="font-mono text-xs text-muted">{row.employee_code}</div>
                  </td>
                  <td className="py-3 pr-4 text-xs text-muted">{row.reason}</td>
                  <td className="py-3 pr-4 text-right">
                    <Money amount={row.amount} />
                  </td>
                  <td className="py-3 pr-4 text-right font-semibold text-ink">
                    <Money amount={row.remaining_amount} />
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-xs text-muted">
                    <Money amount={row.monthly_deduction} /> ({row.installments}x)
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="py-3">
                    <div className="flex gap-2">
                      {canApprove && row.status === "pending" && (
                        <>
                          <button
                            type="button"
                            onClick={() => approveMut.mutate({ id: row.id, status: "approved" })}
                            className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-accent-ink"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => approveMut.mutate({ id: row.id, status: "rejected" })}
                            className="rounded border border-rule px-2.5 py-1 text-xs text-muted"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {canDisburse && row.status === "approved" && (
                        <button
                          type="button"
                          onClick={() => disburseMut.mutate(row.id)}
                          className="rounded bg-[var(--color-ok)] px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Disburse &amp; Activate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {showAdd && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]">
          <div className="wb-card w-full max-w-md p-6">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <h2 className="font-display text-lg font-bold text-ink">Record Cashbon</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="rounded p-1 text-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createMut.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <select
                value={employeeId || empQuery.data?.employees?.[0]?.id || ""}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="wb-input w-full text-sm"
              >
                {(empQuery.data?.employees ?? []).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.employee_code} — {e.full_name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-ink">
                  Amount (IDR)
                  <input
                    type="number"
                    min={50000}
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Installments (Months)
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={installments}
                    onChange={(e) => setInstallments(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
              </div>
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason (e.g. Kebutuhan mendesak)"
                className="wb-input w-full text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="h-[44px] rounded border border-rule px-4 text-sm text-muted">
                  Cancel
                </button>
                <button type="submit" disabled={createMut.isPending} className="h-[44px] rounded bg-accent px-5 text-sm font-medium text-accent-ink">
                  Save &amp; Activate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
