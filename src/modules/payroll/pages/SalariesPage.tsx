import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Edit3, Plus, Settings2, Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { BrandLoader, Money, PageHeader, SectionCard } from "@/components/kit";

interface SalaryComponent {
  id: string;
  comp_key: string;
  label: string;
  kind: "allowance" | "deduction";
  enabled: number;
}

interface SalaryRow {
  employee_id: string;
  employee_code: string;
  full_name: string;
  position_title: string;
  department_name: string;
  ptkp_status: string;
  base_salary: number | null;
  component_values: Record<string, number>;
}

export default function SalariesPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<SalaryRow | null>(null);
  const [showConfig, setShowConfig] = useState(false);

  const [baseSalary, setBaseSalary] = useState(0);
  const [compValues, setCompValues] = useState<Record<string, number>>({});

  const [newCompLabel, setNewCompLabel] = useState("");
  const [newCompKind, setNewCompKind] = useState<"allowance" | "deduction">("allowance");

  const compQuery = useQuery({
    queryKey: ["payroll", "components"],
    queryFn: () => apiFetch<{ components: SalaryComponent[] }>("/api/payroll/components"),
  });

  const query = useQuery({
    queryKey: ["payroll", "salaries"],
    queryFn: () => apiFetch<{ salaries: SalaryRow[] }>("/api/payroll/salaries"),
  });

  const saveMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/payroll/salaries", {
        method: "POST",
        body: JSON.stringify({
          employeeId: editing!.employee_id,
          baseSalary: Number(baseSalary),
          componentValues: compValues,
          effectiveDate: new Date().toISOString().slice(0, 10),
          note: "Updated via Finance Salaries console",
        }),
      }),
    onSuccess: () => {
      toast.success("Salary structure updated");
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ["payroll", "salaries"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const addCompMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/payroll/components", {
        method: "POST",
        body: JSON.stringify({ label: newCompLabel, kind: newCompKind }),
      }),
    onSuccess: () => {
      toast.success("Salary title added");
      setNewCompLabel("");
      void qc.invalidateQueries({ queryKey: ["payroll", "components"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const toggleCompMut = useMutation({
    mutationFn: (payload: { id: string; enabled?: boolean; kind?: "allowance" | "deduction" }) =>
      apiFetch(`/api/payroll/components/${payload.id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["payroll", "components"] }),
  });

  const deleteCompMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/payroll/components/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["payroll", "components"] }),
  });

  if (query.isLoading || compQuery.isLoading) return <BrandLoader />;

  const allComponents = compQuery.data?.components ?? [];
  const enabledComponents = allComponents.filter((c) => c.enabled === 1);

  const openEdit = (row: SalaryRow) => {
    setEditing(row);
    setBaseSalary(Number(row.base_salary ?? 0));
    const vals: Record<string, number> = {};
    for (const c of allComponents) {
      vals[c.comp_key] = Number(row.component_values?.[c.comp_key] ?? 0);
    }
    setCompValues(vals);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salaries & Compensation Packages"
        subtitle="Configure which salary & BPJS component titles appear in Adjust Salary, and manage employee packages."
        actions={
          <button
            type="button"
            onClick={() => setShowConfig(true)}
            className="inline-flex h-[44px] items-center gap-2 rounded border border-rule bg-paper-2 px-4 text-sm font-medium text-ink hover:border-accent hover:text-accent"
          >
            <Settings2 className="h-4 w-4" />
            <span>Configure Salary Titles</span>
          </button>
        }
      />

      <SectionCard>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-3 pr-4">Employee</th>
                <th className="pb-3 pr-4">PTKP</th>
                <th className="pb-3 pr-4 text-right">Base Salary</th>
                <th className="pb-3 pr-4 text-right">Allowances (+)</th>
                <th className="pb-3 pr-4 text-right">BPJS / Deduct (-)</th>
                <th className="pb-3 pr-4 text-right">Net Package</th>
                <th className="pb-3">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {(query.data?.salaries ?? []).map((row) => {
                let allow = 0;
                let deduct = 0;
                for (const c of enabledComponents) {
                  const val = Number(row.component_values?.[c.comp_key] ?? 0);
                  if (c.kind === "allowance") allow += val;
                  else deduct += val;
                }
                const total = Number(row.base_salary ?? 0) + allow - deduct;
                return (
                  <tr key={row.employee_id} className="hover:bg-paper-3/60">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-ink">{row.full_name}</div>
                      <div className="font-mono text-xs text-muted">
                        {row.employee_code} · {row.department_name}
                      </div>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs">{row.ptkp_status}</td>
                    <td className="py-3 pr-4 text-right">
                      <Money amount={row.base_salary ?? 0} />
                    </td>
                    <td className="py-3 pr-4 text-right text-muted">
                      <Money amount={allow} />
                    </td>
                    <td className="py-3 pr-4 text-right text-[var(--color-danger)]">
                      <Money amount={deduct} />
                    </td>
                    <td className="py-3 pr-4 text-right font-semibold text-accent">
                      <Money amount={total} />
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-rule px-2.5 font-mono text-xs text-ink hover:border-accent hover:text-accent"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Adjust</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Adjust Salary Modal (Dynamic Configured Titles) */}
      {editing && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]">
          <div className="wb-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <h2 className="font-display text-lg font-bold text-ink">Adjust Salary — {editing.full_name}</h2>
              <button type="button" onClick={() => setEditing(null)} className="rounded p-1 text-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                saveMut.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <label className="block text-xs font-medium text-ink">
                Base Salary (IDR)
                <input
                  type="number"
                  value={baseSalary}
                  onChange={(e) => setBaseSalary(Number(e.target.value))}
                  className="wb-input mt-1 w-full font-mono text-sm"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {enabledComponents.map((c) => (
                  <label key={c.id} className="block text-xs font-medium text-ink">
                    <span className="flex items-center justify-between">
                      <span>{c.label}</span>
                      <span className="font-mono text-[10px] uppercase text-muted">
                        {c.kind === "allowance" ? "+ Earning" : "- Deduct"}
                      </span>
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={compValues[c.comp_key] ?? 0}
                      onChange={(e) =>
                        setCompValues({ ...compValues, [c.comp_key]: Number(e.target.value) })
                      }
                      className="wb-input mt-1 w-full font-mono text-sm"
                    />
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="h-[44px] rounded border border-rule px-4 text-sm text-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMut.isPending}
                  className="h-[44px] rounded bg-accent px-5 text-sm font-medium text-accent-ink"
                >
                  Save Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Configure Salary Titles Modal */}
      {showConfig && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]">
          <div className="wb-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">Configure Salary Titles</h2>
                <p className="text-xs text-muted">Choose which titles appear in Adjust Salary (allowances &amp; BPJS).</p>
              </div>
              <button type="button" onClick={() => setShowConfig(false)} className="rounded p-1 text-muted">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-rule">
              {allComponents.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                  <label className="flex items-center gap-2.5 text-sm font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={c.enabled === 1}
                      onChange={(e) => toggleCompMut.mutate({ id: c.id, enabled: e.target.checked })}
                      className="h-4 w-4 accent-accent"
                    />
                    <span>{c.label}</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={c.kind}
                      onChange={(e) =>
                        toggleCompMut.mutate({
                          id: c.id,
                          kind: e.target.value as "allowance" | "deduction",
                        })
                      }
                      className="rounded border border-rule bg-paper px-2 py-1 font-mono text-[11px] text-ink"
                    >
                      <option value="allowance">+ Earnings (A)</option>
                      <option value="deduction">- Deductions (B)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteCompMut.mutate(c.id)}
                      className="rounded p-1 text-muted hover:text-[var(--color-danger)]"
                      title="Remove title"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                addCompMut.mutate();
              }}
              className="mt-4 flex flex-wrap gap-2 border-t border-rule pt-4"
            >
              <input
                required
                value={newCompLabel}
                onChange={(e) => setNewCompLabel(e.target.value)}
                placeholder="New title (e.g. Tunjangan Internet)"
                className="wb-input flex-1 text-sm"
              />
              <select
                value={newCompKind}
                onChange={(e) => setNewCompKind(e.target.value as "allowance" | "deduction")}
                className="wb-input text-sm"
              >
                <option value="allowance">+ Allowance</option>
                <option value="deduction">- Deduction / BPJS</option>
              </select>
              <button
                type="submit"
                disabled={addCompMut.isPending}
                className="inline-flex h-[44px] items-center gap-1 rounded bg-accent px-4 text-sm font-medium text-accent-ink"
              >
                <Plus className="h-4 w-4" />
                <span>Add</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
