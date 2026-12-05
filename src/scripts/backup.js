import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { db } from "../models/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKUP_DIR = path.join(__dirname, "../../backups");

async function main() {
  await db.ensureReady();
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }

  const collections = [
    "users",
    "services",
    "promos",
    "orders",
    "payments",
    "notifications",
    "operationalHours",
    "promoClaims",
    "chatMessages",
  ];

  const snapshot = {
    exportedAt: new Date().toISOString(),
    collections: {},
  };

  for (const col of collections) {
    snapshot.collections[col] = await db.findAll(col);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(BACKUP_DIR, `mysql-backup-${stamp}.json`);
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), "utf-8");

  console.log(`Backup MySQL berhasil disimpan ke: ${outPath}`);
  await db.close();
}

main().catch((err) => {
  console.error("Backup gagal:", err);
  process.exit(1);
});
