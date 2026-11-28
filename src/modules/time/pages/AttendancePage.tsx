import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { BrandLoader, MonthPicker, PageHeader, SectionCard, StatusBadge } from "@/components/kit";

interface AttendanceRow {
  id: string;
  employee_code: string;
  full_name: string;
  department_name: string;
  work_date: string;
  clock_in: string | null;
  clock_out: string | null;
  status: string;
  overtime_hours: number;
  overtime_approved: number;
  notes: string | null;
}

export default function AttendancePage() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  const query = useQuery({
    queryKey: ["time", "attendance", month],
    queryFn: () => apiFetch<{ attendance: AttendanceRow[] }>(`/api/attendance?month=${month}`),
  });

  const otMut = useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }) =>
      apiFetch(`/api/attendance/${id}/overtime`, { method: "PATCH", body: JSON.stringify({ approved }) }),
    onSuccess: () => {
      toast.success("Overtime status updated");
      void qc.invalidateQueries({ queryKey: ["time", "attendance", month] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (query.isLoading) return <BrandLoader />;

  const canApprove = role === "owner" || role === "hr";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance & Overtime Hours"
        subtitle="Track daily clock-ins and approve overtime hours before Finance prices them in payroll."
        actions={<MonthPicker value={month} onChange={setMonth} />}
      />

      <SectionCard>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-3 pr-4">Date</th>
                <th className="pb-3 pr-4">Employee</th>
                <th className="pb-3 pr-4">Clock In / Out</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3 pr-4">Overtime</th>
                <th className="pb-3 pr-4">Notes</th>
                {canApprove && <th className="pb-3">Approval</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {(query.data?.attendance ?? []).map((row) => (
                <tr key={row.id} className="hover:bg-paper-3/60">
                  <td className="py-3 pr-4 font-mono text-xs">{row.work_date}</td>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-ink">{row.full_name}</div>
                    <div className="font-mono text-xs text-muted">{row.employee_code}</div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs">
                    {row.clock_in || "—"} → {row.clock_out || "—"}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs">
                    {row.overtime_hours > 0 ? (
                      <span className={row.overtime_approved ? "font-semibold text-[var(--color-ok)]" : "text-ink"}>
                        {row.overtime_hours}h {row.overtime_approved ? "(Approved)" : "(Pending)"}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-3 pr-4 text-xs text-muted">{row.notes || "—"}</td>
                  {canApprove && (
                    <td className="py-3">
                      {row.overtime_hours > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => otMut.mutate({ id: row.id, approved: true })}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-rule text-[var(--color-ok)] hover:bg-[var(--color-ok-soft)]"
                            title="Approve overtime"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => otMut.mutate({ id: row.id, approved: false })}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-rule text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                            title="Reject overtime"
                          >
                            <X className="h-4 w-4" />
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
