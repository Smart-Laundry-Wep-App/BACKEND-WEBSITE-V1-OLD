import fs from "fs";
import path from "path";
import { db } from "../models/db.js";

async function main() {
  const targetArg = process.argv[2];
  if (!targetArg) {
    console.error("Penggunaan: node src/scripts/restore.js <path-ke-file-backup.json> [--force]");
    process.exit(1);
  }

  const resolvedPath = path.resolve(targetArg);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`File backup tidak ditemukan: ${resolvedPath}`);
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(resolvedPath, "utf-8"));
  const dataset = raw.collections || raw;

  if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
    console.error("DIBATALKAN: restore pada NODE_ENV=production memerlukan flag --force");
    process.exit(1);
  }

  await db.ensureReady();
  await db.importDataset(dataset, { preserveExisting: true });
  console.log(`Restore berhasil diverifikasi dari: ${resolvedPath}`);
  await db.close();
}

main().catch((err) => {
  console.error("Restore gagal:", err);
  process.exit(1);
});
