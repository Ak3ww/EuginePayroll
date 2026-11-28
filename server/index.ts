import { app } from "./app.js";
import { ensureDatabase } from "./db/schema.js";

const PORT = Number(process.env.PORT || 3001);

ensureDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`[EuginePayroll API] listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("[EuginePayroll API] failed to initialize database:", err);
    process.exit(1);
  });
