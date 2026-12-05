import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { db } from "../models/db.js";
import { initialData } from "../data/initialData.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LEGACY_JSON_PATH = path.join(__dirname, "../data/db.json");

async function main() {
  console.log("=================================================");
  console.log("  SCA Smart Laundry — MySQL Migration & Verify");
  console.log("=================================================");

  await db.ensureReady();

  let dataset = initialData;
  let sourceLabel = "initialData.js";
  if (fs.existsSync(LEGACY_JSON_PATH)) {
    dataset = JSON.parse(fs.readFileSync(LEGACY_JSON_PATH, "utf-8"));
    sourceLabel = LEGACY_JSON_PATH;
  }

  console.log(`Sumber data migrasi: ${sourceLabel}`);
  await db.importDataset(dataset, { preserveExisting: true });

  const checks = [
    ["users", dataset.users || []],
    ["services", dataset.services || []],
    ["promos", dataset.promos || []],
    ["orders", dataset.orders || []],
    ["payments", dataset.payments || []],
    ["notifications", dataset.notifications || []],
    ["operationalHours", dataset.operationalHours || initialData.operationalHours || []],
    ["promoClaims", dataset.promoClaims || []],
    ["chatMessages", dataset.chatMessages || []],
  ];

  let allMatched = true;
  for (const [collection, sourceRows] of checks) {
    const dbRows = await db.findAll(collection);
    const missingIds = sourceRows
      .map((r) => r.id)
      .filter((id) => id && !dbRows.some((d) => String(d.id).toLowerCase() === String(id).toLowerCase()));

    console.log(
      `  - ${collection.padEnd(18)} sumber: ${String(sourceRows.length).padStart(3)} | MySQL: ${String(dbRows.length).padStart(3)} | missing: ${missingIds.length}`
    );

    if (missingIds.length > 0) {
      allMatched = false;
      console.error(`    PERINGATAN: ID tidak ditemukan di MySQL:`, missingIds);
    }
  }

  await db.close();

  if (!allMatched) {
    console.error("Verifikasi migrasi gagal: terdapat record yang tidak lengkap.");
    process.exit(1);
  }

  console.log("Migrasi & verifikasi MySQL 100% berhasil! File db.json asli tetap utuh.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
