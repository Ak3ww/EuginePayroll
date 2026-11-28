import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { ensureDatabase } from "./db/schema.js";
import { getDbMode } from "./db/index.js";
import { apiRateLimiter, errorHandler } from "./middleware/security.js";
import authRoutes from "./routes/auth.js";
import portalAuthRoutes from "./routes/portalAuth.js";
import employeesRoutes from "./routes/employees.js";
import attendanceRoutes from "./routes/attendance.js";
import expensesRoutes from "./routes/expenses.js";
import payrollRoutes from "./routes/payroll.js";
import platformRoutes from "./routes/platform.js";
import positionsRoutes from "./routes/positions.js";
import cashbonRoutes from "./routes/cashbon.js";

export const app = express();

app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: process.env.ALLOWED_ORIGIN ? process.env.ALLOWED_ORIGIN.split(",") : true,
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser(process.env.COOKIE_SECRET || "eugine-cookie-secret"));
app.use("/api", apiRateLimiter);

// Ensure database schema & seed are ready on cold start (both local & Vercel Serverless)
app.use("/api", async (_req, _res, next) => {
  try {
    await ensureDatabase();
    next();
  } catch (err) {
    next(err);
  }
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "eugine-payroll-api",
    dbMode: getDbMode(),
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/portal", portalAuthRoutes);
app.use("/api/employees", employeesRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/expenses", expensesRoutes);
app.use("/api/payroll", payrollRoutes);
app.use("/api/platform", platformRoutes);
app.use("/api/positions", positionsRoutes);
app.use("/api/cashbons", cashbonRoutes);

app.use(errorHandler);
