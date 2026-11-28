import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { BrandLoader, PageHeader, SectionCard, StatusBadge } from "@/components/kit";

interface PositionRow {
  id: string;
  title: string;
  department_id: string | null;
  department_name: string | null;
  role_level: string;
  description: string | null;
}

interface DepartmentRow {
  id: string;
  name: string;
  code: string;
  lead_name: string | null;
  employee_count: number;
}

export default function PositionsRolesPage() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const canEdit = role === "owner" || role === "hr";

  const [posTitle, setPosTitle] = useState("");
  const [posDept, setPosDept] = useState("dept_editorial");
  const [posLevel, setPosLevel] = useState("mid");
  const [posDesc, setPosDesc] = useState("");

  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptLead, setDeptLead] = useState("");

  const posQuery = useQuery({
    queryKey: ["people", "positions"],
    queryFn: () => apiFetch<{ positions: PositionRow[] }>("/api/positions"),
  });

  const deptQuery = useQuery({
    queryKey: ["people", "departments"],
    queryFn: () => apiFetch<{ departments: DepartmentRow[] }>("/api/employees/departments"),
  });

  const createPosMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/positions", {
        method: "POST",
        body: JSON.stringify({
          title: posTitle,
          departmentId: posDept,
          roleLevel: posLevel,
          description: posDesc || undefined,
        }),
      }),
    onSuccess: () => {
      toast.success("Position added");
      setPosTitle("");
      setPosDesc("");
      void qc.invalidateQueries({ queryKey: ["people", "positions"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const deletePosMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/positions/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Position removed");
      void qc.invalidateQueries({ queryKey: ["people", "positions"] });
    },
  });

  const createDeptMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/positions/departments", {
        method: "POST",
        body: JSON.stringify({ name: deptName, code: deptCode, leadName: deptLead || undefined }),
      }),
    onSuccess: () => {
      toast.success("Department added");
      setDeptName("");
      setDeptCode("");
      setDeptLead("");
      void qc.invalidateQueries({ queryKey: ["people", "departments"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (posQuery.isLoading || deptQuery.isLoading) return <BrandLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Positions & Role Levels"
        subtitle="Configure Eugine Media Group job titles, role hierarchy levels, and departments."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SectionCard title="Job Positions" description="Standardized titles and seniority levels" className="lg:col-span-7">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                  <th className="pb-2 pr-4">Position Title</th>
                  <th className="pb-2 pr-4">Department</th>
                  <th className="pb-2 pr-4">Role Level</th>
                  {canEdit && <th className="pb-2">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {(posQuery.data?.positions ?? []).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-ink">{p.title}</div>
                      {p.description && <div className="text-xs text-muted">{p.description}</div>}
                    </td>
                    <td className="py-2.5 pr-4 text-ink">{p.department_name || "—"}</td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge status={p.role_level} />
                    </td>
                    {canEdit && (
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={() => deletePosMut.mutate(p.id)}
                          className="rounded p-1.5 text-muted hover:bg-[var(--color-danger-soft)] hover:text-[var(--color-danger)]"
                          title="Delete position"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {canEdit && (
          <SectionCard title="Add Position" description="Create a new job position & role level" className="lg:col-span-5">
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createPosMut.mutate();
              }}
              className="space-y-3"
            >
              <input
                required
                value={posTitle}
                onChange={(e) => setPosTitle(e.target.value)}
                placeholder="e.g. Motion Designer"
                className="wb-input w-full text-sm"
              />
              <select value={posDept} onChange={(e) => setPosDept(e.target.value)} className="wb-input w-full text-sm">
                {(deptQuery.data?.departments ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select value={posLevel} onChange={(e) => setPosLevel(e.target.value)} className="wb-input w-full text-sm">
                <option value="executive">Executive / C-Level</option>
                <option value="lead">Lead / Manager</option>
                <option value="senior">Senior</option>
                <option value="mid">Mid-Level</option>
                <option value="junior">Junior</option>
                <option value="intern">Intern / Freelance</option>
              </select>
              <input
                value={posDesc}
                onChange={(e) => setPosDesc(e.target.value)}
                placeholder="Optional note / scope"
                className="wb-input w-full text-sm"
              />
              <button
                type="submit"
                disabled={createPosMut.isPending}
                className="inline-flex h-[44px] w-full items-center justify-center gap-2 rounded bg-accent text-sm font-medium text-accent-ink"
              >
                <Plus className="h-4 w-4" />
                <span>Add Position</span>
              </button>
            </form>
          </SectionCard>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SectionCard title="Departments" description="Active organizational units" className="lg:col-span-7">
          <div className="divide-y divide-rule">
            {(deptQuery.data?.departments ?? []).map((d) => (
              <div key={d.id} className="flex items-center justify-between py-3 text-sm">
                <div className="flex items-center gap-3">
                  <Building2 className="h-4 w-4 text-accent" />
                  <div>
                    <p className="font-medium text-ink">
                      {d.name} <span className="font-mono text-xs text-muted">({d.code})</span>
                    </p>
                    <p className="text-xs text-muted">Lead: {d.lead_name || "—"}</p>
                  </div>
                </div>
                <span className="font-mono text-xs text-muted">{d.employee_count} active</span>
              </div>
            ))}
          </div>
        </SectionCard>

        {canEdit && (
          <SectionCard title="Add Department" className="lg:col-span-5">
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createDeptMut.mutate();
              }}
              className="space-y-3"
            >
              <input
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="Department Name"
                className="wb-input w-full text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="Code (e.g. POD)"
                  className="wb-input font-mono text-sm uppercase"
                />
                <input
                  value={deptLead}
                  onChange={(e) => setDeptLead(e.target.value)}
                  placeholder="Lead Name"
                  className="wb-input text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-[44px] w-full items-center justify-center gap-2 rounded border border-accent text-sm font-medium text-accent hover:bg-accent-soft"
              >
                <Plus className="h-4 w-4" />
                <span>Create Department</span>
              </button>
            </form>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
