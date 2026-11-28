import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Save, Sliders } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { BrandLoader, PageHeader, SectionCard } from "@/components/kit";

interface PayrollRuleConfig {
  mode: "ID_STANDARD" | "CUSTOM";
  currency: string;
  enablePph21: boolean;
  enableBpjsKesehatan: boolean;
  enableBpjsTk: boolean;
  bpjsKesCap: number;
  bpjsJpCap: number;
  overtimeDivisor: number;
  customTaxMethod: "FLAT" | "BRACKETS";
  customFlatTaxPercent: number;
  customEmployeeBpjsPercent: number;
  customEmployerBpjsPercent: number;
  customOvertimeMultiplier: number;
  customFixedDeduction: number;
  customFixedAllowance: number;
}

export default function TaxRulesPage() {
  const qc = useQueryClient();
  const [rules, setRules] = useState<PayrollRuleConfig | null>(null);
  const [workingDays, setWorkingDays] = useState(22);

  const query = useQuery({
    queryKey: ["payroll", "rules"],
    queryFn: () => apiFetch<{ rules: PayrollRuleConfig; workingDays: number }>("/api/payroll/rules"),
  });

  useEffect(() => {
    if (query.data) {
      setRules(query.data.rules);
      setWorkingDays(query.data.workingDays);
    }
  }, [query.data]);

  const saveMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/payroll/rules", {
        method: "PUT",
        body: JSON.stringify({ rules, workingDays }),
      }),
    onSuccess: () => {
      toast.success(`Payroll engine saved (${rules?.mode})`);
      void qc.invalidateQueries({ queryKey: ["payroll", "rules"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (query.isLoading || !rules) return <BrandLoader />;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMut.mutate();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <PageHeader
        title="Tax & Payroll Rules Engine"
        subtitle="Switch between Indonesian Statutory Standard (PPh 21 + BPJS + Depnaker) and Custom Company Rules."
        actions={
          <button
            type="submit"
            disabled={saveMut.isPending}
            className="inline-flex h-[44px] items-center gap-2 rounded bg-accent px-5 text-sm font-medium text-accent-ink"
          >
            <Save className="h-4 w-4" />
            <span>Save Rule Configuration</span>
          </button>
        }
      />

      {/* Mode Toggle */}
      <SectionCard
        title="Calculation Mode"
        description="Choose how EuginePayroll computes taxes, social security, and overtime."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setRules({ ...rules, mode: "ID_STANDARD" })}
            className={`rounded border p-4 text-left transition-colors duration-150 ${
              rules.mode === "ID_STANDARD"
                ? "border-accent bg-accent-soft"
                : "border-rule bg-paper hover:border-neutral"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-base font-bold text-ink">Standar Indonesia (ID_STANDARD)</span>
              <span className="font-mono text-xs font-semibold text-accent">
                {rules.mode === "ID_STANDARD" ? "ACTIVE" : "SELECT"}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted">
              UU HPP PPh 21 progresif + PTKP (TK/0–K/3), BPJS Kesehatan (1%/4%), BPJS Ketenagakerjaan (JHT, JP, JKK,
              JKM), dan Lembur Depnaker (1/173 × 1.5x / 2x).
            </p>
          </button>

          <button
            type="button"
            onClick={() => setRules({ ...rules, mode: "CUSTOM" })}
            className={`rounded border p-4 text-left transition-colors duration-150 ${
              rules.mode === "CUSTOM"
                ? "border-accent bg-accent-soft"
                : "border-rule bg-paper hover:border-neutral"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-base font-bold text-ink">Custom Mode (CUSTOM)</span>
              <span className="font-mono text-xs font-semibold text-accent">
                {rules.mode === "CUSTOM" ? "ACTIVE" : "SELECT"}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted">
              Atur tarif pajak flat atau bracket kustom, persentase iuran asuransi/BPJS kustom, multiplier lembur, serta
              tunjangan/potongan tetap perusahaan.
            </p>
          </button>
        </div>
      </SectionCard>

      {rules.mode === "ID_STANDARD" ? (
        <SectionCard title="Indonesia Statutory Parameters" description="Toggle individual statutory components">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="flex items-center justify-between rounded border border-rule p-3.5">
              <span className="text-sm font-medium text-ink">PPh 21 (Pasal 17)</span>
              <input
                type="checkbox"
                checked={rules.enablePph21}
                onChange={(e) => setRules({ ...rules, enablePph21: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
            </label>
            <label className="flex items-center justify-between rounded border border-rule p-3.5">
              <span className="text-sm font-medium text-ink">BPJS Kesehatan</span>
              <input
                type="checkbox"
                checked={rules.enableBpjsKesehatan}
                onChange={(e) => setRules({ ...rules, enableBpjsKesehatan: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
            </label>
            <label className="flex items-center justify-between rounded border border-rule p-3.5">
              <span className="text-sm font-medium text-ink">BPJS Ketenagakerjaan</span>
              <input
                type="checkbox"
                checked={rules.enableBpjsTk}
                onChange={(e) => setRules({ ...rules, enableBpjsTk: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
            </label>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block text-xs font-medium text-ink">
              BPJS Kesehatan Cap (IDR)
              <input
                type="number"
                value={rules.bpjsKesCap}
                onChange={(e) => setRules({ ...rules, bpjsKesCap: Number(e.target.value) })}
                className="wb-input mt-1 w-full font-mono text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-ink">
              BPJS JP Cap (IDR)
              <input
                type="number"
                value={rules.bpjsJpCap}
                onChange={(e) => setRules({ ...rules, bpjsJpCap: Number(e.target.value) })}
                className="wb-input mt-1 w-full font-mono text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-ink">
              Working Days / Month
              <input
                type="number"
                min={15}
                max={31}
                value={workingDays}
                onChange={(e) => setWorkingDays(Number(e.target.value))}
                className="wb-input mt-1 w-full font-mono text-sm"
              />
            </label>
          </div>
        </SectionCard>
      ) : (
        <SectionCard
          title="Custom Rule Parameters"
          description="Override statutory formulas with Eugine Media Group custom policy"
          actions={<Sliders className="h-4 w-4 text-accent" />}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block text-xs font-medium text-ink">
              Tax Method
              <select
                value={rules.customTaxMethod}
                onChange={(e) => setRules({ ...rules, customTaxMethod: e.target.value as "FLAT" | "BRACKETS" })}
                className="wb-input mt-1 w-full text-sm"
              >
                <option value="FLAT">Flat Percentage</option>
                <option value="BRACKETS">Progressive Custom Brackets</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-ink">
              Flat Tax Rate (%)
              <input
                type="number"
                step="0.1"
                value={rules.customFlatTaxPercent}
                onChange={(e) => setRules({ ...rules, customFlatTaxPercent: Number(e.target.value) })}
                className="wb-input mt-1 w-full font-mono text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-ink">
              Overtime Multiplier (×)
              <input
                type="number"
                step="0.1"
                value={rules.customOvertimeMultiplier}
                onChange={(e) => setRules({ ...rules, customOvertimeMultiplier: Number(e.target.value) })}
                className="wb-input mt-1 w-full font-mono text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-ink">
              Employee Insurance / BPJS (%)
              <input
                type="number"
                step="0.1"
                value={rules.customEmployeeBpjsPercent}
                onChange={(e) => setRules({ ...rules, customEmployeeBpjsPercent: Number(e.target.value) })}
                className="wb-input mt-1 w-full font-mono text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-ink">
              Custom Fixed Allowance (IDR)
              <input
                type="number"
                value={rules.customFixedAllowance}
                onChange={(e) => setRules({ ...rules, customFixedAllowance: Number(e.target.value) })}
                className="wb-input mt-1 w-full font-mono text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-ink">
              Custom Fixed Deduction (IDR)
              <input
                type="number"
                value={rules.customFixedDeduction}
                onChange={(e) => setRules({ ...rules, customFixedDeduction: Number(e.target.value) })}
                className="wb-input mt-1 w-full font-mono text-sm"
              />
            </label>
          </div>
        </SectionCard>
      )}
    </form>
  );
}
