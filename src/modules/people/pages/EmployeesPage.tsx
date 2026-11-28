import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { BrandLoader, PageHeader, SectionCard, StatusBadge } from "@/components/kit";

interface Employee {
  id: string;
  employee_code: string;
  nik: string;
  npwp: string | null;
  ptkp_status: string;
  full_name: string;
  email: string;
  department_name: string;
  position_title: string;
  employment_type: string;
  status: string;
  join_date: string;
  bank_name: string | null;
  bank_account: string | null;
}

interface Department {
  id: string;
  name: string;
  code: string;
}

export default function EmployeesPage() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [nik, setNik] = useState("");
  const [npwp, setNpwp] = useState("");
  const [ptkpStatus, setPtkpStatus] = useState("TK/0");
  const [departmentId, setDepartmentId] = useState("dept_editorial");
  const [positionTitle, setPositionTitle] = useState("");
  const [joinDate, setJoinDate] = useState(new Date().toISOString().slice(0, 10));

  const empQuery = useQuery({
    queryKey: ["people", "employees"],
    queryFn: () => apiFetch<{ employees: Employee[] }>("/api/employees"),
  });

  const deptQuery = useQuery({
    queryKey: ["people", "departments"],
    queryFn: () => apiFetch<{ departments: Department[] }>("/api/employees/departments"),
  });

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/employees", {
        method: "POST",
        body: JSON.stringify({
          fullName,
          email,
          nik,
          npwp: npwp || undefined,
          ptkpStatus,
          departmentId,
          positionTitle,
          joinDate,
        }),
      }),
    onSuccess: () => {
      toast.success("Employee added to Eugine Media Group");
      setShowAdd(false);
      setFullName("");
      setEmail("");
      setNik("");
      setNpwp("");
      setPositionTitle("");
      void qc.invalidateQueries({ queryKey: ["people", "employees"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const toggleStatusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/employees/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["people", "employees"] });
    },
  });

  if (empQuery.isLoading) return <BrandLoader />;

  const filtered = (empQuery.data?.employees ?? []).filter(
    (e) =>
      e.full_name.toLowerCase().includes(search.toLowerCase()) ||
      e.employee_code.toLowerCase().includes(search.toLowerCase()) ||
      e.department_name.toLowerCase().includes(search.toLowerCase())
  );

  const canEdit = role === "owner" || role === "hr";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Directory"
        subtitle="Manage Eugine Media Group staff, PTKP tax status, NIK, and department assignments."
        actions={
          canEdit && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex h-[44px] items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink"
            >
              <Plus className="h-4 w-4" />
              <span>Add Employee</span>
            </button>
          )
        }
      />

      <SectionCard
        actions={
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, department…"
            className="wb-input w-64 text-sm"
          />
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-3 pr-4">Code</th>
                <th className="pb-3 pr-4">Name</th>
                <th className="pb-3 pr-4">Department</th>
                <th className="pb-3 pr-4">PTKP</th>
                <th className="pb-3 pr-4">Bank</th>
                <th className="pb-3 pr-4">Status</th>
                {canEdit && <th className="pb-3">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {filtered.map((e) => (
                <tr key={e.id} className="hover:bg-paper-3/60">
                  <td className="py-3 pr-4 font-mono text-xs font-semibold text-accent">{e.employee_code}</td>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-ink">{e.full_name}</div>
                    <div className="text-xs text-muted">{e.position_title}</div>
                  </td>
                  <td className="py-3 pr-4 text-ink">{e.department_name}</td>
                  <td className="py-3 pr-4 font-mono text-xs">{e.ptkp_status}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-muted">
                    {role === "hr" ? "Hidden (HR)" : e.bank_name ? `${e.bank_name} · ${e.bank_account}` : "—"}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={e.status} />
                  </td>
                  {canEdit && (
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() =>
                          toggleStatusMut.mutate({
                            id: e.id,
                            status: e.status === "active" ? "inactive" : "active",
                          })
                        }
                        className="rounded border border-rule px-2.5 py-1 font-mono text-xs text-muted hover:border-ink hover:text-ink"
                      >
                        {e.status === "active" ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {showAdd && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]">
          <div className="wb-card w-full max-w-lg p-6">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <h2 className="font-display text-lg font-bold text-ink">New Employee</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="rounded p-1 text-muted hover:bg-paper-3">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(ev: FormEvent) => {
                ev.preventDefault();
                createMut.mutate();
              }}
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="wb-input text-sm sm:col-span-2"
              />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="wb-input text-sm"
              />
              <input
                required
                value={nik}
                onChange={(e) => setNik(e.target.value)}
                placeholder="NIK (16 digits)"
                className="wb-input font-mono text-sm"
              />
              <input
                value={npwp}
                onChange={(e) => setNpwp(e.target.value)}
                placeholder="NPWP (optional)"
                className="wb-input font-mono text-sm"
              />
              <select value={ptkpStatus} onChange={(e) => setPtkpStatus(e.target.value)} className="wb-input text-sm">
                <option value="TK/0">PTKP: TK/0</option>
                <option value="TK/1">PTKP: TK/1</option>
                <option value="K/0">PTKP: K/0</option>
                <option value="K/1">PTKP: K/1</option>
                <option value="K/2">PTKP: K/2</option>
                <option value="K/3">PTKP: K/3</option>
              </select>
              <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="wb-input text-sm">
                {(deptQuery.data?.departments ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <input
                required
                value={positionTitle}
                onChange={(e) => setPositionTitle(e.target.value)}
                placeholder="Position Title"
                className="wb-input text-sm"
              />
              <input
                required
                type="date"
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                className="wb-input font-mono text-sm sm:col-span-2"
              />
              <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="h-[44px] rounded border border-rule px-4 text-sm text-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMut.isPending}
                  className="h-[44px] rounded bg-accent px-5 text-sm font-medium text-accent-ink"
                >
                  Save Employee
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
