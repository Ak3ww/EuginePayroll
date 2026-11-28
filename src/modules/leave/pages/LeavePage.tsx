import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { BrandLoader, PageHeader, SectionCard, StatusBadge } from "@/components/kit";

interface LeaveRow {
  id: string;
  employee_code: string;
  full_name: string;
  department_name: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count: number;
  is_paid: number;
  reason: string | null;
  status: string;
}

export default function LeavePage() {
  const { role } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["leave", "requests"],
    queryFn: () => apiFetch<{ leaves: LeaveRow[] }>("/api/attendance/leaves"),
  });

  const reviewMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "approved" | "rejected" }) =>
      apiFetch(`/api/attendance/leaves/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: () => {
      toast.success("Leave request updated");
      void qc.invalidateQueries({ queryKey: ["leave", "requests"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (query.isLoading) return <BrandLoader />;
  const canApprove = role === "owner" || role === "hr";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leave Requests"
        subtitle="Review paid & unpaid leave requests. Approved unpaid leaves automatically deduct in payroll."
      />

      <SectionCard>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-3 pr-4">Employee</th>
                <th className="pb-3 pr-4">Type</th>
                <th className="pb-3 pr-4">Dates</th>
                <th className="pb-3 pr-4">Days</th>
                <th className="pb-3 pr-4">Reason</th>
                <th className="pb-3 pr-4">Status</th>
                {canApprove && <th className="pb-3">Decision</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {(query.data?.leaves ?? []).map((row) => (
                <tr key={row.id} className="hover:bg-paper-3/60">
                  <td className="py-3 pr-4">
                    <div className="font-medium text-ink">{row.full_name}</div>
                    <div className="font-mono text-xs text-muted">{row.employee_code}</div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs uppercase">
                    {row.leave_type} {row.is_paid ? "(Paid)" : "(Unpaid)"}
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs">
                    {row.start_date} → {row.end_date}
                  </td>
                  <td className="py-3 pr-4 font-mono tabular-nums">{row.days_count}d</td>
                  <td className="py-3 pr-4 text-xs text-muted">{row.reason || "—"}</td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={row.status} />
                  </td>
                  {canApprove && (
                    <td className="py-3">
                      {row.status === "pending" && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => reviewMut.mutate({ id: row.id, status: "approved" })}
                            className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-accent-ink"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => reviewMut.mutate({ id: row.id, status: "rejected" })}
                            className="rounded border border-rule px-2.5 py-1 text-xs text-muted hover:text-ink"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
