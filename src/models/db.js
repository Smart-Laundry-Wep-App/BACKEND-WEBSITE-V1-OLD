import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";
import { config } from "../config/env.js";
import { initialData } from "../data/initialData.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATION_FILE = path.join(__dirname, "../../database/migrations/001_initial_schema.sql");
const LEGACY_DB_JSON = path.join(__dirname, "../data/db.json");

const BROKEN_ADMIN_HASH = "$2a$10$tZzC830x0QJvG0P53s7y.uK9k/rG1nI5kE4w4bEaY5G0cZ3N6Uqma";
const VALID_ADMIN_HASH = "$2b$10$DY4pe90YDwMdS6k6wc.Xf.Yw/ixEUGxlre3QGjvnQqwsJSntgCXfi";

function toMysqlDatetime(value) {
  if (value === undefined || value === null || value === "") return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 23).replace("T", " ");
}

function fromMysqlDatetime(value) {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return value.toISOString();
  const s = String(value).trim();
  if (!s) return null;
  if (s.includes("T")) return new Date(s).toISOString();
  return new Date(`${s.replace(" ", "T")}Z`).toISOString();
}

function parseJsonCol(value, fallback = null) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

const COLLECTION_SCHEMAS = {
  users: {
    table: "users",
    orderBy: "created_at DESC",
    fields: {
      id: { col: "id", type: "string" },
      name: { col: "name", type: "string" },
      username: { col: "username", type: "string" },
      email: { col: "email", type: "string" },
      passwordHash: { col: "password_hash", type: "string" },
      role: { col: "role", type: "string" },
      phone: { col: "phone", type: "string" },
      branch: { col: "branch", type: "string" },
      avatar: { col: "avatar", type: "string" },
      avatar_url: { col: "avatar_url", type: "string" },
      province: { col: "province", type: "string" },
      city: { col: "city", type: "string" },
      address: { col: "address", type: "string" },
      address_detail: { col: "address_detail", type: "string" },
      latitude: { col: "latitude", type: "number", default: -7.9826 },
      longitude: { col: "longitude", type: "number", default: 112.6308 },
      language: { col: "language", type: "string" },
      notification_settings: { col: "notification_settings", type: "json", default: {} },
      auth_provider: { col: "auth_provider", type: "string", default: "local" },
      createdAt: { col: "created_at", type: "datetime" },
      updatedAt: { col: "updated_at", type: "datetime" },
    },
  },
  services: {
    table: "services",
    orderBy: "created_at DESC",
    fields: {
      id: { col: "id", type: "string" },
      name: { col: "name", type: "string" },
      category: { col: "category", type: "string" },
      price: { col: "price", type: "number", default: 0 },
      unit: { col: "unit", type: "string", default: "kg" },
      estimatedHours: { col: "estimated_hours", type: "number", default: 24 },
      description: { col: "description", type: "string", default: "" },
      isActive: { col: "is_active", type: "boolean", default: true },
      popular: { col: "popular", type: "boolean", default: false },
      createdAt: { col: "created_at", type: "datetime" },
      updatedAt: { col: "updated_at", type: "datetime" },
    },
  },
  promos: {
    table: "promos",
    orderBy: "created_at DESC",
    fields: {
      id: { col: "id", type: "string" },
      code: { col: "code", type: "string" },
      title: { col: "title", type: "string" },
      discountType: { col: "discount_type", type: "string", default: "percentage" },
      discountValue: { col: "discount_value", type: "number", default: 0 },
      minTransaction: { col: "min_transaction", type: "number", default: 0 },
      maxDiscount: { col: "max_discount", type: "number", default: 0 },
      validUntil: { col: "valid_until", type: "string", default: "2026-12-31" },
      claimCount: { col: "claim_count", type: "number", default: 0 },
      isActive: { col: "is_active", type: "boolean", default: true },
      description: { col: "description", type: "string", default: "" },
      createdAt: { col: "created_at", type: "datetime" },
      updatedAt: { col: "updated_at", type: "datetime" },
    },
  },
  orders: {
    table: "orders",
    orderBy: "created_at DESC",
    supportsOrderCodeLookup: true,
    fields: {
      id: { col: "id", type: "string" },
      order_code: { col: "order_code", type: "string" },
      userId: { col: "user_id", type: "string" },
      customer: { col: "customer", type: "string" },
      phone: { col: "phone", type: "string", default: "" },
      service_id: { col: "service_id", type: "string" },
      service: { col: "service", type: "string" },
      service_name: { col: "service_name", type: "string" },
      category_type: { col: "category_type", type: "string", default: "pickup_outlet" },
      delivery: { col: "delivery", type: "boolean", default: false },
      delivery_address: { col: "delivery_address", type: "string" },
      weighing_method: { col: "weighing_method", type: "string", default: "self" },
      weight: { col: "weight", type: "number", default: 0 },
      quantity: { col: "quantity", type: "number", default: 0 },
      unit: { col: "unit", type: "string", default: "kg" },
      pricePerKg: { col: "price_per_kg", type: "number", default: 0 },
      price_per_unit: { col: "price_per_unit", type: "number", default: 0 },
      subtotal: { col: "subtotal", type: "number", default: 0 },
      deliveryFee: { col: "delivery_fee", type: "number", default: 0 },
      discountAmount: { col: "discount_amount", type: "number", default: 0 },
      promo_code: { col: "promo_code", type: "string" },
      totalAmount: { col: "total_amount", type: "number", default: 0 },
      total_price: { col: "total_price", type: "number", default: 0 },
      pickup_date: { col: "pickup_date", type: "string" },
      pickup_time: { col: "pickup_time", type: "string" },
      status: { col: "status", type: "string", default: "Pending" },
      paymentStatus: { col: "payment_status", type: "string", default: "Belum Bayar" },
      paymentMethod: { col: "payment_method", type: "string", default: "QRIS" },
      notes: { col: "notes", type: "string", default: "" },
      tracking: { col: "tracking_json", type: "json", default: null },
      estimatedCompletion: { col: "estimated_completion", type: "string" },
      createdAt: { col: "created_at", type: "datetime" },
      updatedAt: { col: "updated_at", type: "datetime" },
    },
  },
  payments: {
    table: "payments",
    orderBy: "created_at DESC",
    fields: {
      id: { col: "id", type: "string" },
      orderId: { col: "order_id", type: "string" },
      userId: { col: "user_id", type: "string" },
      customer: { col: "customer", type: "string", default: "" },
      amount: { col: "amount", type: "number", default: 0 },
      method: { col: "method", type: "string", default: "QRIS" },
      status: { col: "status", type: "string", default: "Belum Bayar" },
      paidAt: { col: "paid_at", type: "datetime" },
      referenceNumber: { col: "reference_number", type: "string" },
      externalId: { col: "external_id", type: "string" },
      snapToken: { col: "snap_token", type: "string" },
      checkoutUrl: { col: "checkout_url", type: "string" },
      provider: { col: "provider", type: "string" },
      createdAt: { col: "created_at", type: "datetime" },
      updatedAt: { col: "updated_at", type: "datetime" },
    },
  },
  notifications: {
    table: "notifications",
    orderBy: "created_at DESC",
    fields: {
      id: { col: "id", type: "string" },
      orderId: { col: "order_id", type: "string" },
      userId: { col: "user_id", type: "string" },
      title: { col: "title", type: "string" },
      message: { col: "message", type: "string" },
      recipient: { col: "recipient", type: "string", default: "Semua Pelanggan" },
      channel: { col: "channel", type: "string", default: "In-App" },
      status: { col: "status", type: "string", default: "Terkirim" },
      createdAt: { col: "created_at", type: "datetime" },
      updatedAt: { col: "updated_at", type: "datetime" },
    },
  },
  operationalHours: {
    table: "operational_hours",
    orderBy: "sort_order ASC, id ASC",
    fields: {
      id: { col: "id", type: "string" },
      day_name: { col: "day_name", type: "string" },
      open_time: { col: "open_time", type: "string", default: "06.00" },
      close_time: { col: "close_time", type: "string", default: "21.00" },
      is_open: { col: "is_open", type: "boolean", default: true },
      note: { col: "note", type: "string", default: "Buka Setiap Hari" },
      sort_order: { col: "sort_order", type: "number", default: 0 },
      createdAt: { col: "created_at", type: "datetime" },
      updatedAt: { col: "updated_at", type: "datetime" },
    },
  },
  promoClaims: {
    table: "promo_claims",
    orderBy: "claimed_at DESC",
    fields: {
      id: { col: "id", type: "string" },
      userId: { col: "user_id", type: "string" },
      promoId: { col: "promo_id", type: "string" },
      code: { col: "code", type: "string" },
      claimedAt: { col: "claimed_at", type: "datetime" },
    },
  },
  chatMessages: {
    table: "chat_messages",
    orderBy: "created_at ASC",
    fields: {
      id: { col: "id", type: "string" },
      userId: { col: "user_id", type: "string" },
      sender: { col: "sender", type: "string" },
      message: { col: "message", type: "string" },
      has_order_widget: { col: "has_order_widget", type: "boolean", default: false },
      created_at: { col: "created_at", type: "datetime" },
    },
  },
};

function serializeRowToJs(collection, row) {
  if (!row) return null;
  const schema = COLLECTION_SCHEMAS[collection];
  if (!schema) return row;

  const out = {};
  for (const [jsKey, meta] of Object.entries(schema.fields)) {
    const raw = row[meta.col];
    if (raw === undefined) continue;
    switch (meta.type) {
      case "number":
        out[jsKey] = raw === null ? (meta.default ?? null) : Number(raw);
        break;
      case "boolean":
        out[jsKey] = raw === null ? (meta.default ?? false) : Boolean(Number(raw));
        break;
      case "datetime":
        out[jsKey] = fromMysqlDatetime(raw);
        break;
      case "json":
        out[jsKey] = parseJsonCol(raw, meta.default ?? null);
        break;
      default:
        out[jsKey] = raw;
        break;
    }
  }
  return out;
}

function encodeFieldForSql(meta, value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  switch (meta.type) {
    case "number": {
      const n = Number(value);
      return Number.isFinite(n) ? n : (meta.default ?? 0);
    }
    case "boolean":
      return value ? 1 : 0;
    case "datetime":
      return toMysqlDatetime(value);
    case "json":
      return typeof value === "string" ? value : JSON.stringify(value);
    default:
      return String(value);
  }
}

class Database {
  constructor() {
    this.pool = null;
    this.initialized = false;
    this.initPromise = null;
  }

  getDbConfig(includeDatabase = true) {
    const rawUrl =
      process.env.DATABASE_URL ||
      process.env.MYSQL_URL ||
      process.env.MYSQL_PUBLIC_URL ||
      config.databaseUrl;
    let host = process.env.DB_HOST || process.env.MYSQLHOST || config.dbHost;
    let port = Number(process.env.DB_PORT || process.env.MYSQLPORT || config.dbPort);
    let user = process.env.DB_USER || process.env.MYSQLUSER || config.dbUser;
    let password = process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? config.dbPassword;
    let database = process.env.DB_NAME || process.env.MYSQLDATABASE || config.dbName;
    let useSsl =
      String(process.env.DB_SSL || (config.dbSsl ? "true" : "false")).toLowerCase() === "true";

    if (rawUrl && String(rawUrl).trim()) {
      const parsed = new URL(String(rawUrl).trim());
      host = parsed.hostname || host;
      port = Number(parsed.port || port || 3306);
      user = decodeURIComponent(parsed.username || user);
      password = decodeURIComponent(parsed.password || password);
      const urlDb = parsed.pathname.replace(/^\/+/, "");
      if (urlDb && !process.env.DB_NAME) database = urlDb;
      const sslMode = (parsed.searchParams.get("ssl-mode") || parsed.searchParams.get("ssl") || "").toLowerCase();
      if (["required", "verify_ca", "verify_identity", "true", "1"].includes(sslMode)) {
        useSsl = true;
      }
    }

    const cfg = {
      host,
      port,
      user,
      password,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      multipleStatements: false,
      allowPublicKeyRetrieval: true,
      timezone: "Z",
    };
    if (useSsl) {
      cfg.ssl = {
        rejectUnauthorized:
          String(process.env.DB_SSL_REJECT_UNAUTHORIZED || "false").toLowerCase() === "true",
      };
    }
    if (includeDatabase) {
      cfg.database = database;
    }
    return cfg;
  }

  async ensureReady() {
    if (this.initialized && this.pool) return;
    if (!this.initPromise) {
      this.initPromise = this._initialize().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
  }

  async _initialize() {
    const targetCfg = this.getDbConfig(true);
    const targetDb = targetCfg.database;
    let bootstrapConn;
    try {
      bootstrapConn = await mysql.createConnection({
        ...targetCfg,
        multipleStatements: true,
      });
    } catch (err) {
      if (err?.code === "ER_BAD_DB_ERROR") {
        bootstrapConn = await mysql.createConnection({
          ...this.getDbConfig(false),
          multipleStatements: true,
        });
        await bootstrapConn.query(
          `CREATE DATABASE IF NOT EXISTS \`${targetDb.replace(/`/g, "")}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
        );
        await bootstrapConn.changeUser({ database: targetDb });
      } else {
        throw err;
      }
    }
    try {
      const schemaSql = fs.readFileSync(MIGRATION_FILE, "utf-8");
      await bootstrapConn.query(schemaSql);
      await bootstrapConn.query(
        "INSERT IGNORE INTO schema_migrations (version) VALUES (?)",
        ["001_initial_schema"]
      );
    } finally {
      await bootstrapConn.end();
    }

    this.pool = mysql.createPool(this.getDbConfig(true));
    this.initialized = true;

    await this.pool.query(
      "INSERT IGNORE INTO id_sequences (name, current_val) VALUES ('orders', 8920), ('payments', 1000)"
    );

    // Seed only when users table is empty (fresh DB). Never overwrite existing rows.
    const [countRows] = await this.pool.query("SELECT COUNT(*) AS cnt FROM users");
    if (Number(countRows[0]?.cnt || 0) === 0) {
      await this.seedIfEmpty();
    } else {
      await this.syncSequenceFloors();
    }
  }

  async syncSequenceFloors() {
    for (const [seqName, tableName, prefix, minFloor] of [
      ["orders", "orders", "ORD", 8920],
      ["payments", "payments", "PAY", 1000],
    ]) {
      const [rows] = await this.pool.query(
        `SELECT id FROM \`${tableName}\` WHERE id LIKE ?`,
        [`${prefix}-%`]
      );
      let maxExisting = minFloor;
      for (const r of rows) {
        const m = String(r.id || "").match(/(\d+)$/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (Number.isFinite(n) && n > maxExisting) maxExisting = n;
        }
      }
      await this.pool.query(
        `INSERT INTO id_sequences (name, current_val) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE current_val = GREATEST(current_val, ?)`,
        [seqName, maxExisting, maxExisting]
      );
    }
  }

  async seedIfEmpty() {
    let source = initialData;
    if (config.nodeEnv !== "test" && fs.existsSync(LEGACY_DB_JSON)) {
      try {
        source = JSON.parse(fs.readFileSync(LEGACY_DB_JSON, "utf-8"));
      } catch {
        source = initialData;
      }
    }

    await this.importDataset(source, { preserveExisting: true });
  }

  async importDataset(dataset, { preserveExisting = true } = {}) {
    await this.ensureReady();
    const data = dataset || initialData;

    await this.withTransaction(async (tx) => {
      // 1. Users (normalize broken placeholder hash if found)
      for (const rawUser of data.users || []) {
        const user = {
          ...rawUser,
          passwordHash:
            rawUser.passwordHash === BROKEN_ADMIN_HASH
              ? VALID_ADMIN_HASH
              : rawUser.passwordHash,
          createdAt: rawUser.createdAt || new Date().toISOString(),
        };
        if (preserveExisting) {
          const exists = await tx.findById("users", user.id);
          if (!exists) await tx.create("users", user);
        } else {
          await tx.create("users", user);
        }
      }

      // Ensure demo customer exists
      const demoCustomer = (initialData.users || []).find((u) => u.id === "usr-003");
      if (demoCustomer && !(await tx.findById("users", demoCustomer.id))) {
        await tx.create("users", demoCustomer);
      }

      // 2. Services
      for (const srv of [...(data.services || []), ...(initialData.services || [])]) {
        const exists = await tx.findById("services", srv.id);
        if (!exists) {
          await tx.create("services", {
            ...srv,
            createdAt: srv.createdAt || new Date().toISOString(),
          });
        }
      }

      // 3. Promos
      for (const promo of data.promos || []) {
        if (!(await tx.findById("promos", promo.id))) {
          await tx.create("promos", {
            ...promo,
            createdAt: promo.createdAt || new Date().toISOString(),
          });
        }
      }

      // 4. Operational hours
      const hoursList = data.operationalHours || initialData.operationalHours || [];
      for (let idx = 0; idx < hoursList.length; idx += 1) {
        const h = hoursList[idx];
        const hid = h.id || `hr-${idx + 1}`;
        if (!(await tx.findById("operationalHours", hid))) {
          await tx.create("operationalHours", { ...h, id: hid, sort_order: idx });
        }
      }

      // 5. Orders
      for (const ord of data.orders || []) {
        if (await tx.findById("orders", ord.id)) continue;
        const userExists = ord.userId ? await tx.findById("users", ord.userId) : null;
        const srvExists = ord.service_id ? await tx.findById("services", ord.service_id) : null;
        await tx.create("orders", {
          ...ord,
          order_code: ord.order_code || ord.id,
          userId: userExists ? ord.userId : null,
          service_id: srvExists ? ord.service_id : null,
          service_name: ord.service_name || ord.service || "Laundry",
          service: ord.service || ord.service_name || "Laundry",
          createdAt: ord.createdAt || new Date().toISOString(),
        });
      }

      // 6. Payments
      for (const pay of data.payments || []) {
        if (await tx.findById("payments", pay.id)) continue;
        const orderExists = pay.orderId ? await tx.findById("orders", pay.orderId) : null;
        if (!orderExists) continue;
        const userExists = pay.userId ? await tx.findById("users", pay.userId) : null;
        await tx.create("payments", {
          ...pay,
          userId: userExists ? pay.userId : null,
          createdAt: pay.createdAt || new Date().toISOString(),
        });
      }

      // 7. Notifications
      for (const notif of data.notifications || []) {
        if (await tx.findById("notifications", notif.id)) continue;
        const userExists = notif.userId ? await tx.findById("users", notif.userId) : null;
        await tx.create("notifications", {
          ...notif,
          userId: userExists ? notif.userId : null,
          createdAt: notif.createdAt || new Date().toISOString(),
        });
      }

      // 8. Promo claims & Chat messages
      for (const clm of data.promoClaims || []) {
        if (!(await tx.findById("promoClaims", clm.id))) {
          await tx.create("promoClaims", clm);
        }
      }
      for (const msg of data.chatMessages || []) {
        if (!(await tx.findById("chatMessages", msg.id))) {
          await tx.create("chatMessages", msg);
        }
      }
    });

    await this.syncSequenceFloors();
  }

  _executor(conn) {
    return conn || this.pool;
  }

  async findAll(collection, filterFn = null, conn = null) {
    await this.ensureReady();
    const schema = COLLECTION_SCHEMAS[collection];
    if (!schema) throw new Error(`Unknown collection: ${collection}`);

    const [rows] = await this._executor(conn).query(
      `SELECT * FROM \`${schema.table}\` ORDER BY ${schema.orderBy}`
    );
    const list = rows.map((r) => serializeRowToJs(collection, r));
    return typeof filterFn === "function" ? list.filter(filterFn) : list;
  }

  async findById(collection, id, conn = null) {
    await this.ensureReady();
    const schema = COLLECTION_SCHEMAS[collection];
    if (!schema) throw new Error(`Unknown collection: ${collection}`);
    if (id === undefined || id === null) return null;

    const target = String(id).replace(/^#/, "").trim();
    if (!target) return null;

    let sql;
    let params;
    if (schema.supportsOrderCodeLookup) {
      sql = `SELECT * FROM \`${schema.table}\` WHERE LOWER(id) = LOWER(?) OR LOWER(order_code) = LOWER(?) LIMIT 1`;
      params = [target, target];
    } else {
      sql = `SELECT * FROM \`${schema.table}\` WHERE LOWER(id) = LOWER(?) LIMIT 1`;
      params = [target];
    }

    const [rows] = await this._executor(conn).query(sql, params);
    return rows.length > 0 ? serializeRowToJs(collection, rows[0]) : null;
  }

  async findOne(collection, filterFn, conn = null) {
    const list = await this.findAll(collection, null, conn);
    return list.find(filterFn) || null;
  }

  async create(collection, payload, conn = null) {
    await this.ensureReady();
    const schema = COLLECTION_SCHEMAS[collection];
    if (!schema) throw new Error(`Unknown collection: ${collection}`);

    const cols = [];
    const placeholders = [];
    const values = [];
    const nowIso = new Date().toISOString();

    for (const [jsKey, meta] of Object.entries(schema.fields)) {
      let val = payload[jsKey];
      if (val === undefined && (jsKey === "createdAt" || jsKey === "created_at")) {
        val = nowIso;
      }
      if (val === undefined) continue;
      cols.push(`\`${meta.col}\``);
      placeholders.push("?");
      values.push(encodeFieldForSql(meta, val));
    }

    if (cols.length === 0) {
      throw new Error(`Cannot insert empty payload into ${collection}`);
    }

    const sql = `INSERT INTO \`${schema.table}\` (${cols.join(", ")}) VALUES (${placeholders.join(", ")})`;
    await this._executor(conn).query(sql, values);
    return (await this.findById(collection, payload.id, conn)) || payload;
  }

  async update(collection, id, updates, conn = null) {
    await this.ensureReady();
    const schema = COLLECTION_SCHEMAS[collection];
    if (!schema) throw new Error(`Unknown collection: ${collection}`);

    const existing = await this.findById(collection, id, conn);
    if (!existing) return null;

    const setClauses = [];
    const values = [];

    for (const [jsKey, meta] of Object.entries(schema.fields)) {
      if (jsKey === "id" || jsKey === "createdAt") continue;
      if (updates[jsKey] === undefined) continue;
      setClauses.push(`\`${meta.col}\` = ?`);
      values.push(encodeFieldForSql(meta, updates[jsKey]));
    }

    if (schema.fields.updatedAt && updates.updatedAt === undefined) {
      setClauses.push("`updated_at` = ?");
      values.push(toMysqlDatetime(new Date()));
    }

    if (setClauses.length === 0) {
      return existing;
    }

    values.push(existing.id);
    const sql = `UPDATE \`${schema.table}\` SET ${setClauses.join(", ")} WHERE id = ?`;
    await this._executor(conn).query(sql, values);
    return this.findById(collection, existing.id, conn);
  }

  async delete(collection, id, conn = null) {
    await this.ensureReady();
    const schema = COLLECTION_SCHEMAS[collection];
    if (!schema) throw new Error(`Unknown collection: ${collection}`);

    const existing = await this.findById(collection, id, conn);
    if (!existing) return false;

    const [result] = await this._executor(conn).query(
      `DELETE FROM \`${schema.table}\` WHERE id = ?`,
      [existing.id]
    );
    return result.affectedRows > 0;
  }

  async withTransaction(workFn) {
    await this.ensureReady();
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      const tx = {
        conn,
        findAll: (c, f = null) => this.findAll(c, f, conn),
        findById: (c, id) => this.findById(c, id, conn),
        findOne: (c, f) => this.findOne(c, f, conn),
        create: (c, p) => this.create(c, p, conn),
        update: (c, id, u) => this.update(c, id, u, conn),
        delete: (c, id) => this.delete(c, id, conn),
        query: (sql, params) => conn.query(sql, params),
      };
      const result = await workFn(tx);
      await conn.commit();
      return result;
    } catch (err) {
      try {
        await conn.rollback();
      } catch {
        // Ignore rollback failure
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  async revokeToken({ jti, userId, expiresAt }) {
    await this.ensureReady();
    if (!jti) return;
    await this.pool.query(
      "INSERT IGNORE INTO revoked_tokens (jti, user_id, expires_at) VALUES (?, ?, ?)",
      [String(jti), userId || null, toMysqlDatetime(expiresAt || new Date(Date.now() + 7 * 86400 * 1000))]
    );
    await this.pool.query("DELETE FROM revoked_tokens WHERE expires_at < NOW(3)");
  }

  async isTokenRevoked(jti) {
    if (!jti) return false;
    await this.ensureReady();
    const [rows] = await this.pool.query(
      "SELECT jti FROM revoked_tokens WHERE jti = ? LIMIT 1",
      [String(jti)]
    );
    return rows.length > 0;
  }

  async writeAuditLog({ actorId, action, entityType, entityId, metadata = null }, conn = null) {
    await this.ensureReady();
    await this._executor(conn).query(
      "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata) VALUES (?, ?, ?, ?, ?)",
      [
        actorId || null,
        String(action),
        String(entityType),
        String(entityId),
        metadata ? JSON.stringify(metadata) : null,
      ]
    );
  }

  async healthCheck() {
    await this.ensureReady();
    await this.pool.query("SELECT 1");
    return true;
  }

  async nextSequenceCode(seqName, tableName, prefix, minFloor = 1000) {
    await this.ensureReady();
    // Atomic auto-committed increment on single connection -> zero lock contention/deadlocks across transactions
    const seqConn = await this.pool.getConnection();
    try {
      await seqConn.query(
        "INSERT IGNORE INTO id_sequences (name, current_val) VALUES (?, ?)",
        [seqName, minFloor]
      );
      await seqConn.query(
        "UPDATE id_sequences SET current_val = LAST_INSERT_ID(current_val + 1) WHERE name = ?",
        [seqName]
      );
      const [rows] = await seqConn.query("SELECT LAST_INSERT_ID() AS next_val");
      const nextNum = Number(rows[0]?.next_val || minFloor + 1);
      return `${prefix}-${nextNum}`;
    } finally {
      seqConn.release();
    }
  }

  async reset(force = false) {
    if (process.env.NODE_ENV === "production" && !force) {
      throw new Error("Reset database ditolak pada NODE_ENV=production");
    }
    await this.ensureReady();
    await this.withTransaction(async (tx) => {
      await tx.query("SET FOREIGN_KEY_CHECKS = 0");
      for (const table of [
        "id_sequences",
        "audit_logs",
        "revoked_tokens",
        "chat_messages",
        "promo_claims",
        "notifications",
        "payments",
        "orders",
        "operational_hours",
        "promos",
        "services",
        "users",
      ]) {
        await tx.query(`TRUNCATE TABLE \`${table}\``);
      }
      await tx.query("SET FOREIGN_KEY_CHECKS = 1");
    });
    await this.importDataset(initialData, { preserveExisting: false });
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.initialized = false;
      this.initPromise = null;
    }
  }
}

export const db = new Database();
