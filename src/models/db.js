import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { initialData } from "../data/initialData.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, "../data/db.json");

const BROKEN_ADMIN_HASH = "$2a$10$tZzC830x0QJvG0P53s7y.uK9k/rG1nI5kE4w4bEaY5G0cZ3N6Uqma";
const VALID_ADMIN_HASH = "$2b$10$DY4pe90YDwMdS6k6wc.Xf.Yw/ixEUGxlre3QGjvnQqwsJSntgCXfi";

class Database {
  constructor() {
    this.data = null;
    this.init();
  }

  init() {
    try {
      let dirty = false;
      if (!fs.existsSync(DB_PATH)) {
        this.data = JSON.parse(JSON.stringify(initialData));
        dirty = true;
      } else {
        const raw = fs.readFileSync(DB_PATH, "utf-8");
        this.data = JSON.parse(raw);

        // Pastikan semua koleksi baru ada
        for (const key of Object.keys(initialData)) {
          if (!this.data[key]) {
            this.data[key] = JSON.parse(JSON.stringify(initialData[key]));
            dirty = true;
          }
        }

        // Perbaiki hash password admin bawaan jika masih menggunakan placeholder lama
        if (Array.isArray(this.data.users)) {
          this.data.users = this.data.users.map((u) => {
            if (u.passwordHash === BROKEN_ADMIN_HASH) {
              dirty = true;
              return { ...u, passwordHash: VALID_ADMIN_HASH };
            }
            return u;
          });

          // Pastikan akun customer demo (usr-003) tersedia untuk pengujian mobile
          const hasCustomer = this.data.users.some(
            (u) => u.id === "usr-003" || u.email === "customer@scalaundry.id"
          );
          if (!hasCustomer) {
            const demoCustomer = initialData.users.find((u) => u.id === "usr-003");
            if (demoCustomer) {
              this.data.users.push(JSON.parse(JSON.stringify(demoCustomer)));
              dirty = true;
            }
          }
        }

        // Pastikan layanan yang dibutuhkan mobile ada di katalog
        if (Array.isArray(this.data.services)) {
          for (const seedSrv of initialData.services) {
            const exists = this.data.services.some(
              (s) =>
                s.id === seedSrv.id ||
                String(s.name).toLowerCase() === seedSrv.name.toLowerCase()
            );
            if (!exists) {
              this.data.services.push(JSON.parse(JSON.stringify(seedSrv)));
              dirty = true;
            }
          }
        }
      }

      if (dirty) {
        this.save();
      }
    } catch (err) {
      console.error("Gagal membaca db.json, menginisialisasi dengan initialData:", err.message);
      this.data = JSON.parse(JSON.stringify(initialData));
      this.save();
    }
  }

  save() {
    try {
      fs.writeFileSync(DB_PATH, JSON.stringify(this.data, null, 2), "utf-8");
    } catch (err) {
      console.error("Gagal menyimpan ke db.json:", err.message);
    }
  }

  // Generic collection operations
  findAll(collection, filterFn = null) {
    const list = this.data[collection] || [];
    if (typeof filterFn === "function") {
      return list.filter(filterFn);
    }
    return [...list];
  }

  findById(collection, id) {
    const list = this.data[collection] || [];
    const target = String(id).replace(/^#/, "").trim().toLowerCase();
    return (
      list.find((item) => {
        const itemId = String(item.id || "").replace(/^#/, "").trim().toLowerCase();
        const itemCode = String(item.order_code || "").replace(/^#/, "").trim().toLowerCase();
        return itemId === target || (itemCode && itemCode === target);
      }) || null
    );
  }

  findOne(collection, filterFn) {
    const list = this.data[collection] || [];
    return list.find(filterFn) || null;
  }

  create(collection, payload) {
    if (!this.data[collection]) {
      this.data[collection] = [];
    }
    this.data[collection].unshift(payload);
    this.save();
    return payload;
  }

  update(collection, id, updates) {
    const list = this.data[collection] || [];
    const target = String(id).replace(/^#/, "").trim().toLowerCase();
    const index = list.findIndex((item) => {
      const itemId = String(item.id || "").replace(/^#/, "").trim().toLowerCase();
      const itemCode = String(item.order_code || "").replace(/^#/, "").trim().toLowerCase();
      return itemId === target || (itemCode && itemCode === target);
    });
    if (index === -1) return null;

    const updatedItem = {
      ...list[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    list[index] = updatedItem;
    this.save();
    return updatedItem;
  }

  delete(collection, id) {
    const list = this.data[collection] || [];
    const target = String(id).replace(/^#/, "").trim().toLowerCase();
    const index = list.findIndex((item) => {
      const itemId = String(item.id || "").replace(/^#/, "").trim().toLowerCase();
      const itemCode = String(item.order_code || "").replace(/^#/, "").trim().toLowerCase();
      return itemId === target || (itemCode && itemCode === target);
    });
    if (index === -1) return false;

    list.splice(index, 1);
    this.save();
    return true;
  }

  reset() {
    this.data = JSON.parse(JSON.stringify(initialData));
    this.save();
    return this.data;
  }
}

export const db = new Database();
