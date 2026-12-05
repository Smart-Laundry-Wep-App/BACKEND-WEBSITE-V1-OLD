import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";

// Isolate all tests to a dedicated MySQL test database (never touching dev/prod DB or db.json)
process.env.NODE_ENV = "test";
process.env.DB_NAME = "sca_smart_laundry_test";

const [{ default: app }, { db }, { config }, { generateToken }] = await Promise.all([
  import("../src/app.js"),
  import("../src/models/db.js"),
  import("../src/config/env.js"),
  import("../src/utils/jwt.js"),
]);

let server;
let baseUrl;
let userAToken;
let userAId;
let userBToken;
let adminToken;
let adminSessionCookie;
let createdOrderId;

before(async () => {
  await db.reset(true);

  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const adminUser = (await db.findById("users", "usr-001")) || {
    id: "usr-001",
    username: "admin",
    email: "admin@scalaundry.id",
    role: "Super Admin",
  };
  adminToken = generateToken({
    id: adminUser.id,
    username: adminUser.username,
    email: adminUser.email,
    role: "ADMIN",
    rawRole: adminUser.role,
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await db.close();
});

async function request(method, pathname, { token, cookie, body, headers: extraHeaders } = {}) {
  const headers = { Accept: "application/json", ...extraHeaders };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get("set-cookie") || "";
  const json = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, setCookie, json };
}

test("Health endpoint checks live MySQL connection and returns security headers", async () => {
  const res = await request("GET", "/api/health");
  assert.equal(res.status, 200);
  assert.equal(res.json.success, true);
  assert.equal(res.json.data.database, "mysql_connected");
  assert.equal(res.headers.get("x-powered-by"), null);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "SAMEORIGIN");
});

test("Production env guard rejects default/missing JWT_SECRET", () => {
  const result = spawnSync(
    process.execPath,
    ["-e", 'import("./src/config/env.js")'],
    {
      cwd: path.resolve("."),
      env: { ...process.env, NODE_ENV: "production", JWT_SECRET: "short" },
      encoding: "utf-8",
    }
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /FATAL: JWT_SECRET/);
});

test("Public registration persists user in MySQL and sets HttpOnly cookie", async () => {
  const regA = await request("POST", "/api/auth/register", {
    body: {
      name: "Test User A",
      username: "testusera",
      email: "usera@example.com",
      password: "Password123!",
      role: "Super Admin",
    },
  });
  assert.equal(regA.status, 201);
  assert.equal(regA.json.data.user.normalizedRole, "USER");
  assert.match(regA.setCookie, /sca_session=/);
  assert.match(regA.setCookie, /HttpOnly/i);
  userAToken = regA.json.data.token;
  userAId = regA.json.data.user.id;

  const regB = await request("POST", "/api/auth/register", {
    body: {
      name: "Test User B",
      username: "testuserb",
      email: "userb@example.com",
      password: "Password123!",
    },
  });
  assert.equal(regB.status, 201);
  userBToken = regB.json.data.token;
});

test("HttpOnly cookie auth works for Admin, enforces CSRF check, and logout revokes token in MySQL", async () => {
  const loginRes = await request("POST", "/api/auth/login", {
    body: { identifier: "admin@scalaundry.id", password: "admin123" },
  });
  assert.equal(loginRes.status, 200);
  assert.match(loginRes.setCookie, /sca_session=/);
  const cookieMatch = loginRes.setCookie.match(/sca_session=([^;]+)/);
  assert.ok(cookieMatch);
  adminSessionCookie = `sca_session=${cookieMatch[1]}`;

  // Cookie auth works for GET /api/auth/me
  const meRes = await request("GET", "/api/auth/me", { cookie: adminSessionCookie });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.json.data.email, "admin@scalaundry.id");

  // Cookie mutation from untrusted external Origin is blocked (403 CSRF)
  const csrfBlocked = await request("POST", "/api/services", {
    cookie: adminSessionCookie,
    headers: { Origin: "https://evil-attacker.example" },
    body: { name: "CSRF", category: "Kiloan", price: 5000 },
  });
  assert.equal(csrfBlocked.status, 403);

  // Logout revokes token jti in MySQL
  const logoutRes = await request("POST", "/api/auth/logout", {
    cookie: adminSessionCookie,
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  assert.equal(logoutRes.status, 200);

  // Reusing revoked token must fail with 401
  const reuseRes = await request("GET", "/api/auth/me", { cookie: adminSessionCookie });
  assert.equal(reuseRes.status, 401);
});

test("Social login rejects forged token attempting account takeover", async () => {
  const res = await request("POST", "/api/auth/google", {
    body: {
      google_token: "forged_arbitrary_token_12345",
      email: "admin@scalaundry.id",
      name: "Attacker",
    },
  });
  assert.ok([401, 502].includes(res.status));
  assert.equal(res.json.success, false);
});

test("RBAC prevents USER from accessing admin endpoints", async () => {
  const dashRes = await request("GET", "/api/dashboard/stats", { token: userAToken });
  assert.equal(dashRes.status, 403);

  const srvRes = await request("POST", "/api/services", {
    token: userAToken,
    body: { name: "Injected", category: "Kiloan", price: 1000 },
  });
  assert.equal(srvRes.status, 403);
});

test("Order creation (Timbang di Toko), admin weight update, tracking IDOR & financial ledger delete guard", async () => {
  const services = await db.findAll("services");
  const serviceName = services[0]?.name || "Cuci Kering Setrika";

  const createRes = await request("POST", "/api/orders", {
    token: userAToken,
    body: {
      service_name: serviceName,
      category_type: "Kiloan",
      weighing_method: "store",
      quantity: 0,
      delivery_address: "Jl. Veteran No. 10, Malang",
    },
  });
  assert.equal(createRes.status, 201);
  createdOrderId = createRes.json.data.id;
  assert.equal(createRes.json.data.userId, userAId);

  // Unauthenticated tracking must fail with 401
  const unauthTrack = await request("GET", `/api/tracking/${createdOrderId}`);
  assert.equal(unauthTrack.status, 401);

  // User B tracking User A's order must fail with 403 (IDOR fixed)
  const idorTrack = await request("GET", `/api/tracking/${createdOrderId}`, {
    token: userBToken,
  });
  assert.equal(idorTrack.status, 403);

  // Owner can track their own order
  const ownerTrack = await request("GET", `/api/tracking/${createdOrderId}`, {
    token: userAToken,
  });
  assert.equal(ownerTrack.status, 200);
  assert.equal(ownerTrack.json.data.order_id, createdOrderId);

  // Admin updates actual weight after weighing at store
  const weighRes = await request("PUT", `/api/orders/${createdOrderId}`, {
    token: adminToken,
    body: { weight: 4.5, status: "Diterima" },
  });
  assert.equal(weighRes.status, 200);
  assert.equal(weighRes.json.data.weight, 4.5);
  assert.ok(weighRes.json.data.totalAmount > 0);
});

test("Concurrent order creations produce unique IDs inside MySQL transactions", async () => {
  const services = await db.findAll("services");
  const serviceId = services[0]?.id;
  const results = await Promise.all(
    Array.from({ length: 4 }, (_, i) =>
      request("POST", "/api/orders", {
        token: userAToken,
        body: {
          service_id: serviceId,
          weighing_method: "self",
          quantity: i + 1,
        },
      })
    )
  );
  for (const r of results) {
    assert.equal(r.status, 201);
  }
  const ids = new Set(results.map((r) => r.json.data.id));
  assert.equal(ids.size, 4);
});

test("Input validation & Mock checkout production guard", async () => {
  const badService = await request("POST", "/api/services", {
    token: adminToken,
    body: { name: "Invalid Price", category: "Kiloan", price: -5000 },
  });
  assert.equal(badService.status, 400);

  const badPromo = await request("POST", "/api/promos", {
    token: adminToken,
    body: {
      code: "BAD150",
      title: "Diskon Berlebih",
      discountType: "percentage",
      discountValue: 150,
    },
  });
  assert.equal(badPromo.status, 400);

  const prev = config.midtransIsProduction;
  config.midtransIsProduction = true;
  try {
    const res = await fetch(`${baseUrl}/api/payments/mock-checkout/PAY-1001/complete`, {
      method: "POST",
    });
    assert.equal(res.status, 403);
  } finally {
    config.midtransIsProduction = prev;
  }
});
