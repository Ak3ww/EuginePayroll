import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { db } from "./index.js";
import { DEFAULT_PAYROLL_RULES } from "../services/payrollEngine.js";

let initialized = false;

export async function ensureDatabase(): Promise<void> {
  if (initialized) return;

  const statements = [
    `CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      npwp TEXT,
      address TEXT,
      payroll_rules_json TEXT NOT NULL,
      working_days_per_month INTEGER NOT NULL DEFAULT 22,
      require_2fa INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      lead_name TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS staff_users (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      totp_secret TEXT,
      totp_enabled INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      employee_code TEXT NOT NULL UNIQUE,
      nik TEXT NOT NULL UNIQUE,
      npwp TEXT,
      ptkp_status TEXT NOT NULL DEFAULT 'TK/0',
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      department_id TEXT NOT NULL,
      position_title TEXT NOT NULL,
      employment_type TEXT NOT NULL DEFAULT 'full_time',
      status TEXT NOT NULL DEFAULT 'active',
      join_date TEXT NOT NULL,
      bank_name TEXT,
      bank_account TEXT,
      bank_holder TEXT,
      portal_password_hash TEXT,
      portal_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS employee_sessions (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS salary_structures (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      base_salary REAL NOT NULL,
      allowance_transport REAL NOT NULL DEFAULT 0,
      allowance_meal REAL NOT NULL DEFAULT 0,
      allowance_position REAL NOT NULL DEFAULT 0,
      allowance_creative REAL NOT NULL DEFAULT 0,
      effective_date TEXT NOT NULL,
      note TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS attendance_logs (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      work_date TEXT NOT NULL,
      clock_in TEXT,
      clock_out TEXT,
      status TEXT NOT NULL DEFAULT 'present',
      overtime_hours REAL NOT NULL DEFAULT 0,
      overtime_approved INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS leave_requests (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      leave_type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      days_count INTEGER NOT NULL,
      is_paid INTEGER NOT NULL DEFAULT 1,
      reason TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS expense_claims (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      claim_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      hr_approved_by TEXT,
      paid_by TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS payroll_runs (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      period_month TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      rule_mode TEXT NOT NULL DEFAULT 'ID_STANDARD',
      total_gross REAL NOT NULL DEFAULT 0,
      total_deductions REAL NOT NULL DEFAULT 0,
      total_net REAL NOT NULL DEFAULT 0,
      employee_count INTEGER NOT NULL DEFAULT 0,
      finalized_by TEXT,
      paid_at TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS payslips (
      id TEXT PRIMARY KEY,
      payroll_run_id TEXT NOT NULL,
      employee_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      period_month TEXT NOT NULL,
      base_salary REAL NOT NULL,
      allowances REAL NOT NULL DEFAULT 0,
      overtime_hours REAL NOT NULL DEFAULT 0,
      overtime_pay REAL NOT NULL DEFAULT 0,
      bonus REAL NOT NULL DEFAULT 0,
      reimbursements REAL NOT NULL DEFAULT 0,
      unpaid_leave_days INTEGER NOT NULL DEFAULT 0,
      unpaid_leave_deduction REAL NOT NULL DEFAULT 0,
      gross_salary REAL NOT NULL,
      pph21_tax REAL NOT NULL DEFAULT 0,
      bpjs_kes_employee REAL NOT NULL DEFAULT 0,
      bpjs_tk_employee REAL NOT NULL DEFAULT 0,
      bpjs_kes_employer REAL NOT NULL DEFAULT 0,
      bpjs_tk_employer REAL NOT NULL DEFAULT 0,
      other_deductions REAL NOT NULL DEFAULT 0,
      total_deductions REAL NOT NULL DEFAULT 0,
      net_salary REAL NOT NULL,
      rule_mode_used TEXT NOT NULL,
      breakdown_note TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      metadata_json TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS positions (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      title TEXT NOT NULL,
      department_id TEXT,
      role_level TEXT NOT NULL DEFAULT 'staff',
      description TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS salary_components (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      comp_key TEXT NOT NULL,
      label TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'allowance',
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 10,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS salary_component_values (
      id TEXT PRIMARY KEY,
      salary_structure_id TEXT NOT NULL,
      comp_key TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0
    );`,
    `CREATE TABLE IF NOT EXISTS cashbons (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      amount REAL NOT NULL,
      remaining_amount REAL NOT NULL,
      installments INTEGER NOT NULL DEFAULT 1,
      monthly_deduction REAL NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      approved_by TEXT,
      disbursed_by TEXT,
      created_at TEXT NOT NULL
    );`,
  ];

  for (const stmt of statements) {
    await db.exec(stmt);
  }

  await seedInitialData();
  await seedExtendedData();
  initialized = true;
}

async function seedInitialData(): Promise<void> {
  const existing = await db.queryOne<{ id: string }>(
    `SELECT id FROM companies WHERE slug = $1`,
    ["eugine-media-group"]
  );
  if (existing) return;

  const now = new Date().toISOString();
  const companyId = "comp_eugine_01";

  await db.query(
    `INSERT INTO companies (id, name, slug, npwp, address, payroll_rules_json, working_days_per_month, require_2fa, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      companyId,
      "PT Eugine Media Group",
      "eugine-media-group",
      "09.452.118.4-012.000",
      "Puri Nirwana 3 Blok CC No.1, Karadenan, Cibinong, Kab. Bogor",
      JSON.stringify(DEFAULT_PAYROLL_RULES),
      22,
      0,
      now,
    ]
  );

  // Departments
  const depts = [
    { id: "dept_editorial", name: "Editorial & Content", code: "EDT", lead: "Raka Pratama" },
    { id: "dept_video", name: "Video & Broadcast", code: "VID", lead: "Nadia Kusuma" },
    { id: "dept_growth", name: "Digital Marketing", code: "MKT", lead: "Dimas Wijaya" },
    { id: "dept_eng", name: "Product & Engineering", code: "ENG", lead: "Budi Santoso" },
    { id: "dept_ops", name: "Finance & People Ops", code: "OPS", lead: "Siti Rahayu" },
  ];
  for (const d of depts) {
    await db.query(
      `INSERT INTO departments (id, company_id, name, code, lead_name, created_at) VALUES ($1, $2, $3, $4, $5, $6)`,
      [d.id, companyId, d.name, d.code, d.lead, now]
    );
  }

  // Staff Users (Owner, HR, Finance)
  const staffPasswordHash = await bcrypt.hash("EugineAdmin!2026", 10);
  const staffSeed = [
    { id: "usr_owner", email: "owner@euginemedia.id", name: "Eugine Tanoto", role: "owner" },
    { id: "usr_hr", email: "hr@euginemedia.id", name: "Clara Wijaya", role: "hr" },
    { id: "usr_finance", email: "finance@euginemedia.id", name: "Hendra Gunawan", role: "finance" },
  ];
  for (const u of staffSeed) {
    await db.query(
      `INSERT INTO staff_users (id, company_id, email, name, role, password_hash, totp_enabled, is_active, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, 0, 1, $7)`,
      [u.id, companyId, u.email, u.name, u.role, staffPasswordHash, now]
    );
  }

  // Employees & Salaries
  const empPasswordHash = await bcrypt.hash("Karyawan!2026", 10);
  const employees = [
    {
      id: "emp_01",
      code: "EMG-001",
      nik: "3174011205950001",
      npwp: "72.114.552.1-012.000",
      ptkp: "K/1",
      name: "Raka Pratama",
      email: "raka.pratama@euginemedia.id",
      phone: "0812-8801-1101",
      dept: "dept_editorial",
      title: "Managing Editor",
      joinDate: "2023-02-01",
      bank: "BCA",
      acc: "5420182910",
      base: 16_500_000,
      transport: 800_000,
      meal: 750_000,
      pos: 1_500_000,
      creative: 500_000,
    },
    {
      id: "emp_02",
      code: "EMG-002",
      nik: "3174022408970002",
      npwp: "84.229.104.2-015.000",
      ptkp: "TK/0",
      name: "Nadia Kusuma",
      email: "nadia.kusuma@euginemedia.id",
      phone: "0813-9012-2202",
      dept: "dept_video",
      title: "Senior Video Producer",
      joinDate: "2023-06-15",
      bank: "Mandiri",
      acc: "1240098127401",
      base: 14_000_000,
      transport: 750_000,
      meal: 700_000,
      pos: 1_000_000,
      creative: 1_200_000,
    },
    {
      id: "emp_03",
      code: "EMG-003",
      nik: "3174031503990003",
      npwp: "91.330.228.1-019.000",
      ptkp: "TK/0",
      name: "Dimas Wijaya",
      email: "dimas.wijaya@euginemedia.id",
      phone: "0811-7712-3303",
      dept: "dept_growth",
      title: "Performance Marketing Lead",
      joinDate: "2024-01-10",
      bank: "BCA",
      acc: "5420991823",
      base: 12_500_000,
      transport: 650_000,
      meal: 650_000,
      pos: 800_000,
      creative: 400_000,
    },
    {
      id: "emp_04",
      code: "EMG-004",
      nik: "3174040911960004",
      npwp: "65.881.410.9-011.000",
      ptkp: "K/0",
      name: "Budi Santoso",
      email: "budi.santoso@euginemedia.id",
      phone: "0815-6601-4404",
      dept: "dept_eng",
      title: "Full-Stack Engineer",
      joinDate: "2023-09-01",
      bank: "BNI",
      acc: "0882910421",
      base: 18_000_000,
      transport: 750_000,
      meal: 750_000,
      pos: 1_500_000,
      creative: 0,
    },
    {
      id: "emp_05",
      code: "EMG-005",
      nik: "3174051907000005",
      npwp: "",
      ptkp: "TK/0",
      name: "Tari Anindita",
      email: "tari.anindita@euginemedia.id",
      phone: "0819-3304-5505",
      dept: "dept_editorial",
      title: "Creative Copywriter",
      joinDate: "2024-07-01",
      bank: "BCA",
      acc: "5420773109",
      base: 8_500_000,
      transport: 500_000,
      meal: 600_000,
      pos: 0,
      creative: 600_000,
    },
    {
      id: "emp_06",
      code: "EMG-006",
      nik: "3174062802980006",
      npwp: "79.552.890.3-013.000",
      ptkp: "K/2",
      name: "Siti Rahayu",
      email: "siti.rahayu@euginemedia.id",
      phone: "0812-4410-6606",
      dept: "dept_ops",
      title: "People Operations Specialist",
      joinDate: "2023-04-01",
      bank: "Mandiri",
      acc: "1240088192034",
      base: 11_000_000,
      transport: 600_000,
      meal: 650_000,
      pos: 500_000,
      creative: 0,
    },
  ];

  for (const e of employees) {
    await db.query(
      `INSERT INTO employees (
        id, company_id, employee_code, nik, npwp, ptkp_status, full_name, email, phone,
        department_id, position_title, employment_type, status, join_date,
        bank_name, bank_account, bank_holder, portal_password_hash, portal_enabled, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,1,$19)`,
      [
        e.id,
        companyId,
        e.code,
        e.nik,
        e.npwp || null,
        e.ptkp,
        e.name,
        e.email,
        e.phone,
        e.dept,
        e.title,
        "full_time",
        "active",
        e.joinDate,
        e.bank,
        e.acc,
        e.name,
        empPasswordHash,
        now,
      ]
    );

    await db.query(
      `INSERT INTO salary_structures (
        id, employee_id, company_id, base_salary, allowance_transport, allowance_meal,
        allowance_position, allowance_creative, effective_date, note, created_by, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        `sal_${e.id}`,
        e.id,
        companyId,
        e.base,
        e.transport,
        e.meal,
        e.pos,
        e.creative,
        e.joinDate,
        "Initial compensation package",
        "usr_owner",
        now,
      ]
    );
  }

  // Seed some attendance & overtime for current month
  const currentMonth = new Date().toISOString().slice(0, 7);
  await db.query(
    `INSERT INTO attendance_logs (id, employee_id, company_id, work_date, clock_in, clock_out, status, overtime_hours, overtime_approved, notes, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      "att_01",
      "emp_02",
      companyId,
      `${currentMonth}-12`,
      "09:00",
      "21:30",
      "present",
      3.5,
      1,
      "Live broadcast studio shoot",
      now,
    ]
  );
  await db.query(
    `INSERT INTO attendance_logs (id, employee_id, company_id, work_date, clock_in, clock_out, status, overtime_hours, overtime_approved, notes, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      "att_02",
      "emp_04",
      companyId,
      `${currentMonth}-14`,
      "09:15",
      "20:15",
      "present",
      2.0,
      1,
      "Production CMS deployment",
      now,
    ]
  );

  // Seed a pending leave request and an approved expense claim
  await db.query(
    `INSERT INTO leave_requests (id, employee_id, company_id, leave_type, start_date, end_date, days_count, is_paid, reason, status, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      "lv_01",
      "emp_05",
      companyId,
      "annual",
      `${currentMonth}-24`,
      `${currentMonth}-25`,
      2,
      1,
      "Cuti keluarga",
      "pending",
      now,
    ]
  );

  await db.query(
    `INSERT INTO expense_claims (id, employee_id, company_id, category, title, amount, claim_date, status, hr_approved_by, notes, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      "exp_01",
      "emp_02",
      companyId,
      "Production",
      "Sewa Lensa & Lighting Studio Kemang",
      850_000,
      `${currentMonth}-10`,
      "approved",
      "usr_hr",
      "Approved for video campaign",
      now,
    ]
  );

  // Initial audit log
  await db.query(
    `INSERT INTO audit_logs (id, company_id, actor_id, actor_name, actor_role, action, target_type, target_id, metadata_json, ip_address, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      `aud_${crypto.randomUUID().slice(0, 8)}`,
      companyId,
      "usr_owner",
      "Eugine Tanoto",
      "owner",
      "system.initialized",
      "company",
      companyId,
      JSON.stringify({ message: "Eugine Media Group workspace provisioned" }),
      "127.0.0.1",
      now,
    ]
  );
}

async function seedExtendedData(): Promise<void> {
  const companyId = "comp_eugine_01";
  const now = new Date().toISOString();

  // Seed default positions if empty
  const posCount = await db.queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM positions WHERE company_id = $1`,
    [companyId]
  );
  if (Number(posCount?.cnt ?? 0) === 0) {
    const defaultPositions = [
      { id: "pos_01", title: "Managing Editor", dept: "dept_editorial", level: "lead" },
      { id: "pos_02", title: "Creative Copywriter", dept: "dept_editorial", level: "mid" },
      { id: "pos_03", title: "Senior Video Producer", dept: "dept_video", level: "senior" },
      { id: "pos_04", title: "Performance Marketing Lead", dept: "dept_growth", level: "lead" },
      { id: "pos_05", title: "Full-Stack Engineer", dept: "dept_eng", level: "senior" },
      { id: "pos_06", title: "People Operations Specialist", dept: "dept_ops", level: "mid" },
    ];
    for (const p of defaultPositions) {
      await db.query(
        `INSERT INTO positions (id, company_id, title, department_id, role_level, created_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [p.id, companyId, p.title, p.dept, p.level, now]
      );
    }
  }

  // Seed default configurable salary component titles if empty
  const compCount = await db.queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM salary_components WHERE company_id = $1`,
    [companyId]
  );
  if (Number(compCount?.cnt ?? 0) === 0) {
    const defaults = [
      { id: "sc_position", key: "position", label: "Tunjangan Jabatan", kind: "allowance", order: 10 },
      { id: "sc_transport", key: "transport", label: "Tunjangan Transportasi", kind: "allowance", order: 20 },
      { id: "sc_meal", key: "meal", label: "Tunjangan Meal", kind: "allowance", order: 30 },
      { id: "sc_creative", key: "creative", label: "Creative / Production", kind: "allowance", order: 40 },
      { id: "sc_tabungan", key: "tabungan_mandiri", label: "Tabungan Mandiri", kind: "deduction", order: 45 },
      { id: "sc_bpjs_kes", key: "bpjs_kes_manual", label: "BPJS Kesehatan", kind: "allowance", order: 50 },
      { id: "sc_bpjs_tk", key: "bpjs_tk_manual", label: "BPJS Ketenagakerjaan", kind: "deduction", order: 60 },
    ];
    for (const c of defaults) {
      await db.query(
        `INSERT INTO salary_components (id, company_id, comp_key, label, kind, enabled, sort_order, created_at)
         VALUES ($1,$2,$3,$4,$5,1,$6,$7)`,
        [c.id, companyId, c.key, c.label, c.kind, c.order, now]
      );
    }
  } else {
    // Sync existing DB to match PT Eugine Media Group docs categories
    await db.query(
      `UPDATE companies SET name = 'PT Eugine Media Group', address = 'Puri Nirwana 3 Blok CC No.1, Karadenan, Cibinong, Kab. Bogor' WHERE id = $1 AND address LIKE '%Kemang%'`,
      [companyId]
    );

    const hasNetworking = await db.queryOne<{ id: string }>(
      `SELECT id FROM departments WHERE company_id = $1 AND code = 'NET'`,
      [companyId]
    );
    if (!hasNetworking) {
      await db.query(
        `INSERT INTO departments (id, company_id, name, code, lead_name, created_at) VALUES ($1,$2,'Networking','NET','Raka Haryadi',$3)`,
        ["dept_net", companyId, now]
      );
    }

    const hasHeadNoc = await db.queryOne<{ id: string }>(
      `SELECT id FROM positions WHERE company_id = $1 AND title = 'Head NOC & ADMIN'`,
      [companyId]
    );
    if (!hasHeadNoc) {
      await db.query(
        `INSERT INTO positions (id, company_id, title, department_id, role_level, created_at) VALUES ($1,$2,'Head NOC & ADMIN','dept_net','lead',$3)`,
        ["pos_noc", companyId, now]
      );
    }

    // Align default English component labels to Indonesian Slip Gaji categories if still unmodified
    await db.query(`UPDATE salary_components SET label = 'Tunjangan Jabatan', sort_order = 10 WHERE id = 'sc_position' AND label = 'Position'`);
    await db.query(`UPDATE salary_components SET label = 'Tunjangan Transportasi', sort_order = 20 WHERE id = 'sc_transport' AND label = 'Transport'`);
    await db.query(`UPDATE salary_components SET label = 'Tunjangan Meal', sort_order = 30 WHERE id = 'sc_meal' AND label = 'Meal'`);
    await db.query(`UPDATE salary_components SET kind = 'allowance', sort_order = 50 WHERE id = 'sc_bpjs_kes'`);

    const hasTabungan = await db.queryOne<{ id: string }>(
      `SELECT id FROM salary_components WHERE company_id = $1 AND comp_key = 'tabungan_mandiri'`,
      [companyId]
    );
    if (!hasTabungan) {
      await db.query(
        `INSERT INTO salary_components (id, company_id, comp_key, label, kind, enabled, sort_order, created_at)
         VALUES ($1,$2,'tabungan_mandiri','Tabungan Mandiri','deduction',1,45,$3)`,
        ["sc_tabungan", companyId, now]
      );
    }
  }
}
