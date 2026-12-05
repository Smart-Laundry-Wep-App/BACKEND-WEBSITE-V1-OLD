import { db } from "../models/db.js";

if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
  console.error("DIBATALKAN: seed.js tidak dapat dijalankan di NODE_ENV=production tanpa flag --force");
  process.exit(1);
}

console.log("Menginisialisasi ulang database MySQL SCA Smart Laundry...");
await db.reset(process.argv.includes("--force"));
await db.close();
console.log("Database berhasil di-reset dengan data awal lengkap!");
process.exit(0);
