import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarPlus, Check, Plus, Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { BrandLoader, EmptyState, MonthPicker, PageHeader, SectionCard, StatTile, StatusBadge } from "@/components/kit";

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

interface EmployeeOption {
  id: string;
  employee_code: string;
  full_name: string;
}

export default function AttendancePage() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  const [showRecapModal, setShowRecapModal] = useState(false);
  const [showDailyModal, setShowDailyModal] = useState(false);

  // Recap form state
  const [recapEmpId, setRecapEmpId] = useState("");
  const [presentDays, setPresentDays] = useState(22);
  const [absentDays, setAbsentDays] = useState(0);
  const [recapOtHours, setRecapOtHours] = useState(0);
  const [recapAutoApprove, setRecapAutoApprove] = useState(true);
  const [recapNotes, setRecapNotes] = useState("");

  // Daily form state
  const [dailyEmpId, setDailyEmpId] = useState("");
  const [workDate, setWorkDate] = useState(new Date().toISOString().slice(0, 10));
  const [clockIn, setClockIn] = useState("09:00");
  const [clockOut, setClockOut] = useState("18:00");
  const [status, setStatus] = useState<"present" | "remote" | "late" | "absent">("present");
  const [dailyOtHours, setDailyOtHours] = useState(0);
  const [dailyAutoApprove, setDailyAutoApprove] = useState(true);
  const [dailyNotes, setDailyNotes] = useState("");

  const query = useQuery({
    queryKey: ["time", "attendance", month],
    queryFn: () => apiFetch<{ attendance: AttendanceRow[] }>(`/api/attendance?month=${month}`),
    enabled: /^\d{4}-\d{2}$/.test(month),
  });

  const empQuery = useQuery({
    queryKey: ["people", "employees"],
    queryFn: () => apiFetch<{ employees: EmployeeOption[] }>("/api/employees"),
  });

  const otMut = useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }) =>
      apiFetch(`/api/attendance/${id}/overtime`, { method: "PATCH", body: JSON.stringify({ approved }) }),
    onSuccess: () => {
      toast.success("Status lembur (OT) diperbarui");
      void qc.invalidateQueries({ queryKey: ["time", "attendance", month] });
    },
    onError: (e) => toast.error(e.message),
  });

  const recapMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/attendance/monthly-recap", {
        method: "POST",
        body: JSON.stringify({
          employeeId: recapEmpId || empQuery.data?.employees?.[0]?.id,
          periodMonth: month,
          presentDays: Number(presentDays),
          absentDays: Number(absentDays),
          overtimeHours: Number(recapOtHours),
          overtimeApproved: recapAutoApprove,
          notes: recapNotes || undefined,
        }),
      }),
    onSuccess: () => {
      toast.success(`Rekap kehadiran & OT bulan ${month} disimpan`);
      setShowRecapModal(false);
      setRecapNotes("");
      setRecapOtHours(0);
      void qc.invalidateQueries({ queryKey: ["time", "attendance", month] });
    },
    onError: (e) => toast.error(e.message),
  });

  const dailyMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/attendance", {
        method: "POST",
        body: JSON.stringify({
          employeeId: dailyEmpId || empQuery.data?.employees?.[0]?.id,
          workDate,
          clockIn,
          clockOut,
          status,
          overtimeHours: Number(dailyOtHours),
          overtimeApproved: dailyAutoApprove,
          notes: dailyNotes || undefined,
        }),
      }),
    onSuccess: () => {
      toast.success("Catatan kehadiran & OT ditambahkan");
      setShowDailyModal(false);
      setDailyNotes("");
      setDailyOtHours(0);
      void qc.invalidateQueries({ queryKey: ["time", "attendance", month] });
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/attendance/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Catatan dihapus");
      void qc.invalidateQueries({ queryKey: ["time", "attendance", month] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (query.isLoading) return <BrandLoader />;

  const canManage = role === "owner" || role === "hr";
  const rows = query.data?.attendance ?? [];
  const totalApprovedOt = rows
    .filter((r) => r.overtime_approved === 1)
    .reduce((sum, r) => sum + Number(r.overtime_hours || 0), 0);
  const totalPendingOt = rows
    .filter((r) => r.overtime_approved !== 1)
    .reduce((sum, r) => sum + Number(r.overtime_hours || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance & Overtime (Admin / Owner)"
        subtitle="Input catatan kehadiran dan jam lembur (OT) harian atau rekap akhir bulan — langsung terhitung saat generate payroll."
        actions={
          <>
            <MonthPicker value={month} onChange={setMonth} />
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => setShowRecapModal(true)}
                  className="inline-flex h-[44px] items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:opacity-95"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>Input Rekap Bulanan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDailyModal(true)}
                  className="inline-flex h-[44px] items-center gap-2 rounded border border-rule bg-paper-2 px-4 text-sm font-medium text-ink hover:border-accent hover:text-accent"
                >
                  <Plus className="h-4 w-4" />
                  <span>Input Harian</span>
                </button>
              </>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label="Total Catatan Bulan Ini" value={rows.length} hint={`Periode ${month}`} />
        <StatTile label="Total OT Disetujui" value={`${totalApprovedOt} jam`} hint="Masuk ke Tunjangan Lembur payroll" accent />
        <StatTile label="OT Menunggu Approval" value={`${totalPendingOt} jam`} hint="Klik centang untuk menyetujui" />
      </div>

      <SectionCard
        title={`Log Kehadiran & Lembur — ${month}`}
        description="Karyawan tidak perlu melakukan absensi harian di portal; seluruh catatan kehadiran & OT dikelola di sini."
      >
        {rows.length === 0 ? (
          <EmptyState
            title="Belum ada catatan kehadiran / OT bulan ini"
            description="Klik 'Input Rekap Bulanan' untuk memasukkan total kehadiran & lembur akhir bulan, atau 'Input Harian' untuk tanggal tertentu."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                  <th className="pb-3 pr-4">Tanggal / Periode</th>
                  <th className="pb-3 pr-4">Karyawan</th>
                  <th className="pb-3 pr-4">Detail / Jam</th>
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3 pr-4">Lembur (OT)</th>
                  <th className="pb-3 pr-4">Catatan</th>
                  {canManage && <th className="pb-3">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-paper-3/60">
                    <td className="py-3 pr-4 font-mono text-xs">{row.work_date}</td>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-ink">{row.full_name}</div>
                      <div className="font-mono text-xs text-muted">{row.employee_code}</div>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs">
                      {row.clock_in || "—"} · {row.clock_out || "—"}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs">
                      {row.overtime_hours > 0 ? (
                        <span className={row.overtime_approved ? "font-semibold text-[var(--color-ok)]" : "text-ink"}>
                          {row.overtime_hours} jam {row.overtime_approved ? "(Approved)" : "(Pending)"}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs text-muted">{row.notes || "—"}</td>
                    {canManage && (
                      <td className="py-3">
                        <div className="flex items-center gap-1.5">
                          {row.overtime_hours > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => otMut.mutate({ id: row.id, approved: true })}
                                className="inline-flex h-8 w-8 items-center justify-center rounded border border-rule text-[var(--color-ok)] hover:bg-[var(--color-ok-soft)]"
                                title="Setujui OT"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => otMut.mutate({ id: row.id, approved: false })}
                                className="inline-flex h-8 w-8 items-center justify-center rounded border border-rule text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                                title="Batalkan approval OT"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteMut.mutate(row.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-rule text-muted hover:text-[var(--color-danger)]"
                            title="Hapus catatan"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Modal: Input Rekap Akhir Bulan */}
      {showRecapModal && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]">
          <div className="wb-card w-full max-w-md p-6">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">Input Rekap Bulanan ({month})</h2>
                <p className="text-xs text-muted">Catat total hadir &amp; jam lembur akhir bulan untuk satu karyawan.</p>
              </div>
              <button type="button" onClick={() => setShowRecapModal(false)} className="rounded p-1 text-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                recapMut.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <label className="block text-xs font-medium text-ink">
                Karyawan
                <select
                  value={recapEmpId || empQuery.data?.employees?.[0]?.id || ""}
                  onChange={(e) => setRecapEmpId(e.target.value)}
                  className="wb-input mt-1 w-full text-sm"
                >
                  {(empQuery.data?.employees ?? []).map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employee_code} — {e.full_name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="block text-xs font-medium text-ink">
                  Hari Hadir
                  <input
                    type="number"
                    min={0}
                    max={31}
                    value={presentDays}
                    onChange={(e) => setPresentDays(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Tidak Hadir
                  <input
                    type="number"
                    min={0}
                    max={31}
                    value={absentDays}
                    onChange={(e) => setAbsentDays(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Total Jam OT
                  <input
                    type="number"
                    min={0}
                    max={300}
                    step="0.5"
                    value={recapOtHours}
                    onChange={(e) => setRecapOtHours(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={recapAutoApprove}
                  onChange={(e) => setRecapAutoApprove(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                <span>Langsung setujui OT agar otomatis masuk ke Payroll</span>
              </label>

              <input
                value={recapNotes}
                onChange={(e) => setRecapNotes(e.target.value)}
                placeholder="Catatan tambahan (opsional, mis. Maintenance NOC)"
                className="wb-input w-full text-sm"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRecapModal(false)}
                  className="h-[44px] rounded border border-rule px-4 text-sm text-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={recapMut.isPending}
                  className="h-[44px] rounded bg-accent px-5 text-sm font-medium text-accent-ink"
                >
                  Simpan Rekap
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Input Kehadiran / OT Harian */}
      {showDailyModal && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]">
          <div className="wb-card w-full max-w-md p-6">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <h2 className="font-display text-lg font-bold text-ink">Input Kehadiran &amp; OT Harian</h2>
              <button type="button" onClick={() => setShowDailyModal(false)} className="rounded p-1 text-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                dailyMut.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <select
                value={dailyEmpId || empQuery.data?.employees?.[0]?.id || ""}
                onChange={(e) => setDailyEmpId(e.target.value)}
                className="wb-input w-full text-sm"
              >
                {(empQuery.data?.employees ?? []).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.employee_code} — {e.full_name}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  value={workDate}
                  onChange={(e) => setWorkDate(e.target.value)}
                  className="wb-input font-mono text-sm"
                />
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "present" | "remote" | "late" | "absent")}
                  className="wb-input text-sm"
                >
                  <option value="present">Present (Hadir)</option>
                  <option value="remote">Remote</option>
                  <option value="late">Late (Terlambat)</option>
                  <option value="absent">Absent (Alpha)</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="block text-xs font-medium text-ink">
                  Masuk
                  <input type="time" value={clockIn} onChange={(e) => setClockIn(e.target.value)} className="wb-input mt-1 w-full font-mono text-sm" />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Pulang
                  <input type="time" value={clockOut} onChange={(e) => setClockOut(e.target.value)} className="wb-input mt-1 w-full font-mono text-sm" />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Jam OT
                  <input
                    type="number"
                    min={0}
                    max={24}
                    step="0.5"
                    value={dailyOtHours}
                    onChange={(e) => setDailyOtHours(Number(e.target.value))}
                    className="wb-input mt-1 w-full font-mono text-sm"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={dailyAutoApprove}
                  onChange={(e) => setDailyAutoApprove(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                <span>Langsung setujui OT untuk Payroll</span>
              </label>

              <input
                value={dailyNotes}
                onChange={(e) => setDailyNotes(e.target.value)}
                placeholder="Catatan kegiatan / lembur…"
                className="wb-input w-full text-sm"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDailyModal(false)}
                  className="h-[44px] rounded border border-rule px-4 text-sm text-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={dailyMut.isPending}
                  className="h-[44px] rounded bg-accent px-5 text-sm font-medium text-accent-ink"
                >
                  Simpan Catatan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
