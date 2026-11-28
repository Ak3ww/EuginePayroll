import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { BrandLoader, PageHeader, SectionCard } from "@/components/kit";

interface AuditLog {
  id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  ip_address: string | null;
  created_at: string;
}

export default function AuditLogPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["platform", "audit-logs"],
    queryFn: () => apiFetch<{ logs: AuditLog[] }>("/api/platform/audit-logs"),
  });

  if (isLoading) return <BrandLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Activity Audit Log"
        subtitle="Immutable trail of logins, employee changes, approvals, and payroll actions (payroll.* events hidden from HR)."
      />

      <SectionCard>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-3 pr-4">Timestamp</th>
                <th className="pb-3 pr-4">Actor</th>
                <th className="pb-3 pr-4">Role</th>
                <th className="pb-3 pr-4">Action</th>
                <th className="pb-3 pr-4">Target</th>
                <th className="pb-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {(data?.logs ?? []).map((log) => (
                <tr key={log.id} className="hover:bg-paper-3/60">
                  <td className="whitespace-nowrap py-3 pr-4 font-mono text-xs text-muted">
                    {new Date(log.created_at).toLocaleString("id-ID")}
                  </td>
                  <td className="py-3 pr-4 font-medium text-ink">{log.actor_name}</td>
                  <td className="py-3 pr-4 font-mono text-xs uppercase text-muted">{log.actor_role}</td>
                  <td className="py-3 pr-4 font-mono text-xs font-medium text-accent">{log.action}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-muted">
                    {log.target_type ? `${log.target_type}:${log.target_id}` : "—"}
                  </td>
                  <td className="py-3 font-mono text-xs text-muted">{log.ip_address ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
