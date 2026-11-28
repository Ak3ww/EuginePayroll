import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { BrandLoader, Money, PageHeader, SectionCard, StatusBadge } from "@/components/kit";

interface ExpenseRow {
  id: string;
  employee_code: string;
  full_name: string;
  category: string;
  title: string;
  amount: number;
  claim_date: string;
  status: string;
}

export default function ExpensesPage() {
  const { role } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["expenses", "list"],
    queryFn: () => apiFetch<{ expenses: ExpenseRow[] }>("/api/expenses"),
  });

  const approveMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "approved" | "rejected" }) =>
      apiFetch(`/api/expenses/${id}/approve`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: () => {
      toast.success("Expense review saved");
      void qc.invalidateQueries({ queryKey: ["expenses", "list"] });
    },
  });

  const payMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/expenses/${id}/pay`, { method: "PATCH" }),
    onSuccess: () => {
      toast.success("Expense marked as paid");
      void qc.invalidateQueries({ queryKey: ["expenses", "list"] });
    },
  });

  if (query.isLoading) return <BrandLoader />;

  const canApprove = role === "owner" || role === "hr";
  const canPay = role === "owner" || role === "finance";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Production & Expense Claims"
        subtitle="Two-stage control: HR approves claim validity; Finance disburses or includes in payroll."
      />

      <SectionCard>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-3 pr-4">Date</th>
                <th className="pb-3 pr-4">Employee</th>
                <th className="pb-3 pr-4">Category &amp; Title</th>
                <th className="pb-3 pr-4">Amount</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {(query.data?.expenses ?? []).map((row) => (
                <tr key={row.id} className="hover:bg-paper-3/60">
                  <td className="py-3 pr-4 font-mono text-xs">{row.claim_date}</td>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-ink">{row.full_name}</div>
                    <div className="font-mono text-xs text-muted">{row.employee_code}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-ink">{row.title}</div>
                    <div className="font-mono text-xs text-muted">{row.category}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <Money amount={row.amount} className="font-medium text-ink" />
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
                      {canPay && row.status === "approved" && (
                        <button
                          type="button"
                          onClick={() => payMut.mutate(row.id)}
                          className="rounded bg-[var(--color-ok)] px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Mark Paid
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
    </div>
  );
}
