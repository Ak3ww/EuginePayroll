import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatEmploymentStatus } from "@/lib/format";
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

interface Position {
  id: string;
  title: string;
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
  const [employmentType, setEmploymentType] = useState("PKT II");
  const [bankName, setBankName] = useState("BCA");
  const [bankAccount, setBankAccount] = useState("");
  const [joinDate, setJoinDate] = useState(new Date().toISOString().slice(0, 10));

  const empQuery = useQuery({
    queryKey: ["people", "employees"],
    queryFn: () => apiFetch<{ employees: Employee[] }>("/api/employees"),
  });

  const deptQuery = useQuery({
    queryKey: ["people", "departments"],
    queryFn: () => apiFetch<{ departments: Department[] }>("/api/employees/departments"),
  });

  const posQuery = useQuery({
    queryKey: ["people", "positions"],
    queryFn: () => apiFetch<{ positions: Position[] }>("/api/positions"),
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
          employmentType,
          bankName: bankName || undefined,
          bankAccount: bankAccount || undefined,
          joinDate,
        }),
      }),
    onSuccess: () => {
      toast.success("Karyawan ditambahkan ke PT Eugine Media Group");
      setShowAdd(false);
      setFullName("");
      setEmail("");
      setNik("");
      setNpwp("");
      setPositionTitle("");
      setBankAccount("");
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
        title="Data Karyawan"
        subtitle="Kelola NIK / ID Karyawan, Jabatan, Departemen, Status Karyawan (PKT), dan Rekening Transfer."
        actions={
          canEdit && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex h-[44px] items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Karyawan</span>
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
            placeholder="Cari nama, NIK/ID, departemen…"
            className="wb-input w-64 text-sm"
          />
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-3 pr-4">ID / NIK</th>
                <th className="pb-3 pr-4">Nama &amp; Jabatan</th>
                <th className="pb-3 pr-4">Departemen</th>
                <th className="pb-3 pr-4">Status Karyawan</th>
                <th className="pb-3 pr-4">PTKP</th>
                <th className="pb-3 pr-4">Rekening Transfer</th>
                <th className="pb-3 pr-4">Aktif</th>
                {canEdit && <th className="pb-3">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {filtered.map((e) => (
                <tr key={e.id} className="hover:bg-paper-3/60">
                  <td className="py-3 pr-4">
                    <div className="font-mono text-xs font-semibold text-accent">{e.employee_code}</div>
                    <div className="font-mono text-[11px] text-muted">{e.nik}</div>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-ink">{e.full_name}</div>
                    <div className="text-xs text-muted">{e.position_title}</div>
                  </td>
                  <td className="py-3 pr-4 text-ink">{e.department_name}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-ink">{formatEmploymentStatus(e.employment_type)}</td>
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
                        {e.status === "active" ? "Nonaktifkan" : "Aktifkan"}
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
          <div className="wb-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <h2 className="font-display text-lg font-bold text-ink">Tambah Karyawan</h2>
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
                placeholder="Nama Lengkap"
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
                placeholder="NIK / ID Karyawan"
                className="wb-input font-mono text-sm"
              />
              <input
                value={npwp}
                onChange={(e) => setNpwp(e.target.value)}
                placeholder="NPWP (opsional)"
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
              <div>
                <input
                  required
                  list="positions-datalist"
                  value={positionTitle}
                  onChange={(e) => setPositionTitle(e.target.value)}
                  placeholder="Jabatan (mis. Head NOC & ADMIN)"
                  className="wb-input w-full text-sm"
                />
                <datalist id="positions-datalist">
                  {(posQuery.data?.positions ?? []).map((p) => (
                    <option key={p.id} value={p.title} />
                  ))}
                </datalist>
              </div>
              <select value={employmentType} onChange={(e) => setEmploymentType(e.target.value)} className="wb-input text-sm">
                <option value="PKT II">Status: PKT II</option>
                <option value="PKT I">Status: PKT I</option>
                <option value="PKWT">Status: PKWT (Kontrak)</option>
                <option value="Tetap">Status: Karyawan Tetap</option>
                <option value="Freelance">Status: Freelance</option>
              </select>
              <input
                required
                type="date"
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                className="wb-input font-mono text-sm"
              />
              <input
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Bank Tujuan (mis. BCA)"
                className="wb-input text-sm"
              />
              <input
                value={bankAccount}
                onChange={(e) => setBankAccount(e.target.value)}
                placeholder="Nomor Rekening"
                className="wb-input font-mono text-sm"
              />
              <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="h-[44px] rounded border border-rule px-4 text-sm text-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createMut.isPending}
                  className="h-[44px] rounded bg-accent px-5 text-sm font-medium text-accent-ink"
                >
                  Simpan Karyawan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
