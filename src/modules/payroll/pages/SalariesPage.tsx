import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Edit3, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { BrandLoader, Money, PageHeader, SectionCard } from "@/components/kit";

interface SalaryRow {
  employee_id: string;
  employee_code: string;
  full_name: string;
  position_title: string;
  department_name: string;
  ptkp_status: string;
  base_salary: number | null;
  allowance_transport: number | null;
  allowance_meal: number | null;
  allowance_position: number | null;
  allowance_creative: number | null;
  effective_date: string | null;
}

export default function SalariesPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<SalaryRow | null>(null);
  const [baseSalary, setBaseSalary] = useState(0);
  const [transport, setTransport] = useState(0);
  const [meal, setMeal] = useState(0);
  const [position, setPosition] = useState(0);
  const [creative, setCreative] = useState(0);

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
          allowanceTransport: Number(transport),
          allowanceMeal: Number(meal),
          allowancePosition: Number(position),
          allowanceCreative: Number(creative),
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

  if (query.isLoading) return <BrandLoader />;

  const openEdit = (row: SalaryRow) => {
    setEditing(row);
    setBaseSalary(Number(row.base_salary ?? 0));
    setTransport(Number(row.allowance_transport ?? 0));
    setMeal(Number(row.allowance_meal ?? 0));
    setPosition(Number(row.allowance_position ?? 0));
    setCreative(Number(row.allowance_creative ?? 0));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salaries & Compensation Packages"
        subtitle="Manage base salary and allowances (Transport, Meal, Position, Creative). Strictly isolated from HR."
      />

      <SectionCard>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-3 pr-4">Employee</th>
                <th className="pb-3 pr-4">PTKP</th>
                <th className="pb-3 pr-4 text-right">Base Salary</th>
                <th className="pb-3 pr-4 text-right">Allowances</th>
                <th className="pb-3 pr-4 text-right">Total Package</th>
                <th className="pb-3">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {(query.data?.salaries ?? []).map((row) => {
                const allow =
                  Number(row.allowance_transport ?? 0) +
                  Number(row.allowance_meal ?? 0) +
                  Number(row.allowance_position ?? 0) +
                  Number(row.allowance_creative ?? 0);
                const total = Number(row.base_salary ?? 0) + allow;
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

      {editing && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]">
          <div className="wb-card w-full max-w-md p-6">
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
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-ink">
                  Transport
                  <input
                    type="number"
                    value={transport}
                    onChange={(e) => setTransport(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Meal
                  <input
                    type="number"
                    value={meal}
                    onChange={(e) => setMeal(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Position
                  <input
                    type="number"
                    value={position}
                    onChange={(e) => setPosition(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Creative / Production
                  <input
                    type="number"
                    value={creative}
                    onChange={(e) => setCreative(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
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
    </div>
  );
}
