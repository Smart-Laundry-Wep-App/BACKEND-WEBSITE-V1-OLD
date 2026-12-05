import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.DB_NAME = "sca_smart_laundry_test_e2e";

const [{ default: app }, { db }] = await Promise.all([
  import("../src/app.js"),
  import("../src/models/db.js"),
]);

let server;
let baseUrl;

before(async () => {
  await db.reset(true);
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await db.close();
});

async function apiCall(method, pathname, { token, cookie, body, headers: extra } = {}) {
  const headers = { Accept: "application/json", "X-Requested-With": "XMLHttpRequest", ...extra };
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
  return { status: res.status, setCookie, json };
}

test("Full E2E Lifecycle: Mobile User -> Backend/MySQL -> Web Admin -> Mobile User", async () => {
  // 1. Mobile User registers & authenticates via Bearer JWT
  const regRes = await apiCall("POST", "/api/auth/register", {
    body: {
      name: "Siti Rahmawati",
      username: "sitirahma",
      email: "siti.e2e@example.com",
      password: "Password123!",
      phone: "081234567899",
      address: "Jl. Soekarno Hatta No. 12, Malang",
    },
  });
  assert.equal(regRes.status, 201);
  const mobileToken = regRes.json.data.token;
  assert.ok(mobileToken);

  // 2. Admin logs in via Web Admin HttpOnly Cookie flow
  const adminLogin = await apiCall("POST", "/api/auth/login", {
    body: { identifier: "admin@scalaundry.id", password: "admin123" },
  });
  assert.equal(adminLogin.status, 200);
  const cookieMatch = adminLogin.setCookie.match(/sca_session=([^;]+)/);
  assert.ok(cookieMatch);
  const adminCookie = `sca_session=${cookieMatch[1]}`;

  // 3. Admin creates, reads, updates service & promo in MySQL
  const createSrv = await apiCall("POST", "/api/services", {
    cookie: adminCookie,
    body: { name: "Cuci Kilat E2E", category: "Express", price: 15000, unit: "kg", estimatedHours: 6 },
  });
  assert.equal(createSrv.status, 201);
  const srvId = createSrv.json.data.id;

  const updSrv = await apiCall("PUT", `/api/services/${srvId}`, {
    cookie: adminCookie,
    body: { price: 16000 },
  });
  assert.equal(updSrv.status, 200);
  assert.equal(updSrv.json.data.price, 16000);

  const createPromo = await apiCall("POST", "/api/promos", {
    cookie: adminCookie,
    body: {
      code: "E2ESAVE10",
      title: "Promo E2E 10%",
      discountType: "percentage",
      discountValue: 10,
      minTransaction: 10000,
      maxDiscount: 20000,
    },
  });
  assert.equal(createPromo.status, 201);
  const promoId = createPromo.json.data.id;

  // 4. Mobile fetches services & creates a Store Weighing ("Timbang di Toko") order with Promo
  const listSrv = await apiCall("GET", "/api/services", { token: mobileToken });
  assert.equal(listSrv.status, 200);
  assert.ok(listSrv.json.data.some((s) => s.id === srvId));

  const createOrder = await apiCall("POST", "/api/orders", {
    token: mobileToken,
    body: {
      service_id: srvId,
      category_type: "delivery",
      delivery: true,
      delivery_address: "Jl. Soekarno Hatta No. 12, Malang",
      weighing_method: "store",
      quantity: 0,
      promo_code: "E2ESAVE10",
      payment_method: "QRIS",
    },
  });
  assert.equal(createOrder.status, 201);
  const orderId = createOrder.json.data.id;
  assert.equal(createOrder.json.data.totalAmount, 0);
  assert.equal(createOrder.json.data.status, "Pending");

  // 5. Admin views order, updates measured weight (3.5 kg -> 3.5 * 16000 = 56000), updates status
  const adminOrders = await apiCall("GET", "/api/orders?search=Siti", { cookie: adminCookie });
  assert.equal(adminOrders.status, 200);
  assert.ok(adminOrders.json.data.orders.some((o) => o.id === orderId));

  const weighOrder = await apiCall("PUT", `/api/orders/${orderId}`, {
    cookie: adminCookie,
    body: { weight: 3.5, status: "Diterima" },
  });
  assert.equal(weighOrder.status, 200);
  assert.equal(weighOrder.json.data.weight, 3.5);
  assert.equal(weighOrder.json.data.totalAmount, 56000);

  // 6. Admin sends batch notification targeting orderId
  const batchNotif = await apiCall("POST", "/api/notifications", {
    cookie: adminCookie,
    body: {
      orderIds: [orderId],
      title: "Timbangan Selesai #{orderId}",
      message: "Halo {nama}, tagihan {layanan} siap dibayar.",
    },
  });
  assert.equal(batchNotif.status, 201);
  assert.equal(batchNotif.json.data.count, 1);

  // 7. Mobile user receives updated price, charges payment, Admin verifies Lunas, Mobile sees Lunas
  const mobileOrder = await apiCall("GET", `/api/orders/${orderId}`, { token: mobileToken });
  assert.equal(mobileOrder.status, 200);
  assert.equal(mobileOrder.json.data.totalAmount, 56000);

  const chargeRes = await apiCall("POST", "/api/payments/charge", {
    token: mobileToken,
    body: { orderId, paymentMethod: "QRIS" },
  });
  assert.equal(chargeRes.status, 200);
  const paymentId = chargeRes.json.data.payment_id;
  assert.ok(paymentId);

  const today = new Date().toISOString().slice(0, 10);
  const filteredPay = await apiCall("GET", `/api/payments?startDate=${today}T00:00:00Z&endDate=${today}T23:59:59Z`, {
    cookie: adminCookie,
  });
  assert.equal(filteredPay.status, 200);
  assert.ok(filteredPay.json.data.payments.some((p) => p.id === paymentId));

  const markPaid = await apiCall("PATCH", `/api/payments/${paymentId}/status`, {
    cookie: adminCookie,
    body: { status: "Lunas" },
  });
  assert.equal(markPaid.status, 200);
  assert.equal(markPaid.json.data.status, "Lunas");

  const finalOrder = await apiCall("GET", `/api/orders/${orderId}`, { token: mobileToken });
  assert.equal(finalOrder.status, 200);
  assert.equal(finalOrder.json.data.paymentStatus, "Lunas");

  // 8. Financial ledger protection: Admin cannot delete order with Lunas payment (409 Conflict)
  const blockedDelete = await apiCall("DELETE", `/api/orders/${orderId}`, { cookie: adminCookie });
  assert.equal(blockedDelete.status, 409);

  // 9. Admin tracking location update reflected to Mobile tracking endpoint
  const updLoc = await apiCall("PUT", `/api/tracking/${orderId}/location`, {
    cookie: adminCookie,
    body: { driver_lat: -7.975, driver_lng: 112.635, estimated_delivery: "10 Menit" },
  });
  assert.equal(updLoc.status, 200);

  const mobileTrack = await apiCall("GET", `/api/tracking/${orderId}`, { token: mobileToken });
  assert.equal(mobileTrack.status, 200);
  assert.equal(mobileTrack.json.data.driver_lat, -7.975);

  // 10. Clean up non-ledger Promo & Service via Admin DELETE
  const delPromo = await apiCall("DELETE", `/api/promos/${promoId}`, { cookie: adminCookie });
  assert.equal(delPromo.status, 200);
  const delSrv = await apiCall("DELETE", `/api/services/${srvId}`, { cookie: adminCookie });
  assert.equal(delSrv.status, 200);
});
