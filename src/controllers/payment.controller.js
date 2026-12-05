import { db } from "../models/db.js";
import { config } from "../config/env.js";
import { successResponse, errorResponse } from "../utils/response.js";
import { isAdminRole } from "../middlewares/auth.middleware.js";
import {
  normalizePaymentStatusLabel,
  toMobilePaymentStatus,
} from "../utils/orderStatus.js";
import {
  isMidtransConfigured,
  createMidtransSnapTransaction,
  getMidtransTransactionStatus,
  verifyMidtransSignature,
  mapMidtransStatus,
} from "../utils/midtrans.js";

const SUPPORTED_METHODS = ["QRIS", "GOPAY", "DANA", "SHOPEEPAY", "OVO", "TUNAI", "TRANSFER BANK BCA"];

function getRequestBaseUrl(req) {
  const forwardedProto = req.headers["x-forwarded-proto"];
  const protocol = forwardedProto || req.protocol || "http";
  const host = req.get("host") || "localhost:5000";
  return `${protocol}://${host}`;
}

async function syncOrderPaymentState(order, paymentStatusLabel, paymentMethod, conn = null) {
  if (!order) return;
  const updates = {
    paymentStatus: paymentStatusLabel,
    ...(paymentMethod ? { paymentMethod } : {}),
  };

  // Saat pembayaran lunas dan status order masih Pending, otomatis naik ke Diterima
  if (paymentStatusLabel === "Lunas" && order.status === "Pending") {
    updates.status = "Diterima";
    updates.tracking = {
      ...(order.tracking || {}),
      last_status_message: "Pembayaran terkonfirmasi. Pesanan diterima dan segera diproses.",
    };
  }

  await db.update("orders", order.id, updates, conn);
}

function buildMobilePaymentPayload(order, payment) {
  const label = normalizePaymentStatusLabel(order.paymentStatus);
  const mobileStatus = toMobilePaymentStatus(label);
  return {
    order_id: order.id,
    order_code: order.order_code || order.id,
    payment_id: payment?.id || null,
    payment_status: mobileStatus,
    paymentStatus: label,
    payment_method: payment?.method || order.paymentMethod || "QRIS",
    payment_url: payment?.checkoutUrl || null,
    redirect_url: payment?.checkoutUrl || null,
    snap_token: payment?.snapToken || null,
    payment_invoice_id: payment?.snapToken || payment?.id || null,
    amount: Number(payment?.amount ?? order.totalAmount ?? 0),
    external_id: payment?.externalId || null,
    payment: payment
      ? {
          id: payment.id,
          status: toMobilePaymentStatus(payment.status),
          statusLabel: normalizePaymentStatusLabel(payment.status),
          method: payment.method,
          amount: payment.amount,
          paid_at: payment.paidAt,
          checkout_url: payment.checkoutUrl,
        }
      : null,
  };
}

export const getPayments = async (req, res, next) => {
  try {
    const {
      status = "Semua",
      search = "",
      startDate,
      endDate,
      page = 1,
      limit = 20,
    } = req.query;

    let payments = await db.findAll("payments");

    if (status && status !== "Semua") {
      const normalizedFilter = status.toLowerCase();
      payments = payments.filter((p) => {
        const pStatus = normalizePaymentStatusLabel(p.status).toLowerCase();
        if (normalizedFilter === "sudah dibayar" || normalizedFilter === "lunas") {
          return pStatus === "lunas";
        }
        if (normalizedFilter === "menunggu pembayaran" || normalizedFilter === "belum bayar") {
          return pStatus === "belum bayar" || pStatus === "menunggu konfirmasi";
        }
        return pStatus === normalizedFilter;
      });
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      payments = payments.filter(
        (p) =>
          p.id.toLowerCase().includes(q) ||
          String(p.orderId || "").toLowerCase().includes(q) ||
          String(p.customer || "").toLowerCase().includes(q) ||
          String(p.method || "").toLowerCase().includes(q)
      );
    }

    if (startDate) {
      const start = new Date(startDate).getTime();
      payments = payments.filter(
        (p) => new Date(p.paidAt || p.createdAt || 0).getTime() >= start
      );
    }

    if (endDate) {
      const end = new Date(endDate).getTime();
      payments = payments.filter(
        (p) => new Date(p.paidAt || p.createdAt || 0).getTime() <= end
      );
    }

    const total = payments.length;
    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const totalPages = Math.ceil(total / limitNum) || 1;
    const startIndex = (pageNum - 1) * limitNum;
    const paginated = payments.slice(startIndex, startIndex + limitNum);

    return successResponse(
      res,
      {
        payments: paginated,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages,
        },
      },
      "Data pembayaran berhasil dimuat"
    );
  } catch (err) {
    next(err);
  }
};

export const getPaymentStats = async (req, res, next) => {
  try {
    const payments = await db.findAll("payments");

    const paidPayments = payments.filter((p) => normalizePaymentStatusLabel(p.status) === "Lunas");
    const pendingPayments = payments.filter((p) =>
      ["Belum Bayar", "Menunggu Konfirmasi"].includes(normalizePaymentStatusLabel(p.status))
    );
    const failedPayments = payments.filter((p) => normalizePaymentStatusLabel(p.status) === "Gagal");

    const totalIncome = paidPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const pendingAmount = pendingPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const stats = {
      totalRevenue: totalIncome,
      pendingAmount,
      formattedRevenue: new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(totalIncome),
      formattedPending: new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(pendingAmount),
      paidCount: paidPayments.length,
      pendingCount: pendingPayments.length,
      failedCount: failedPayments.length,
      totalTransactions: payments.length,
    };

    return successResponse(res, stats, "Statistik pembayaran berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const getPaymentById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const payment = await db.findById("payments", id);

    if (!payment) {
      return errorResponse(res, `Pembayaran dengan ID "${id}" tidak ditemukan`, 404);
    }

    return successResponse(res, payment, "Detail pembayaran berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const createPayment = async (req, res, next) => {
  try {
    const { orderId, customer, amount, method = "QRIS", status = "Lunas" } = req.body || {};

    if (!orderId || amount == null) {
      return errorResponse(res, "ID Pesanan dan jumlah nominal wajib diisi", 400);
    }

    const newPayment = await db.withTransaction(async (tx) => {
      const order = await tx.findById("orders", orderId);
      const normalizedStatus = normalizePaymentStatusLabel(status);

      const created = await tx.create("payments", {
        id: `PAY-${Date.now().toString().slice(-6)}`,
        orderId: order ? order.id : orderId,
        userId: order?.userId || null,
        customer: customer || order?.customer || "Pelanggan",
        amount: Number(amount),
        method,
        status: normalizedStatus,
        paidAt: normalizedStatus === "Lunas" ? new Date().toISOString() : null,
        referenceNumber: `REF-${Date.now().toString().slice(-8)}`,
        externalId: null,
        checkoutUrl: null,
        createdAt: new Date().toISOString(),
      });

      if (order) {
        await syncOrderPaymentState(order, normalizedStatus, method, tx.conn);
      }
      return created;
    });

    return successResponse(res, newPayment, "Data pembayaran berhasil dibuat", 201);
  } catch (err) {
    next(err);
  }
};

export const updatePaymentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, referenceNumber } = req.body || {};

    if (!status) {
      return errorResponse(res, "Status pembayaran harus disertakan", 400);
    }

    const result = await db.withTransaction(async (tx) => {
      const payment = await tx.findById("payments", id);
      if (!payment) return null;

      const normalizedStatus = normalizePaymentStatusLabel(status);
      const updates = {
        status: normalizedStatus,
        ...(normalizedStatus === "Lunas" ? { paidAt: payment.paidAt || new Date().toISOString() } : {}),
        ...(referenceNumber ? { referenceNumber } : {}),
      };

      const updated = await tx.update("payments", payment.id, updates);

      if (payment.orderId) {
        const order = await tx.findById("orders", payment.orderId);
        await syncOrderPaymentState(order, normalizedStatus, payment.method, tx.conn);
      }

      return { updated, normalizedStatus };
    });

    if (!result) {
      return errorResponse(res, `Pembayaran dengan ID "${id}" tidak ditemukan`, 404);
    }

    return successResponse(
      res,
      result.updated,
      `Status pembayaran berhasil diubah menjadi "${result.normalizedStatus}"`
    );
  } catch (err) {
    next(err);
  }
};

export const deletePayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await db.delete("payments", id);

    if (!deleted) {
      return errorResponse(res, `Pembayaran dengan ID "${id}" tidak ditemukan`, 404);
    }

    return successResponse(res, null, `Pembayaran "${id}" berhasil dihapus`);
  } catch (err) {
    next(err);
  }
};

async function initiateOrderPayment({ req, order, method }) {
  const cleanMethod = String(method || order.paymentMethod || "QRIS").toUpperCase();
  if (!SUPPORTED_METHODS.includes(cleanMethod)) {
    const err = new Error("Metode pembayaran tidak didukung.");
    err.statusCode = 400;
    throw err;
  }

  if (normalizePaymentStatusLabel(order.paymentStatus) === "Lunas") {
    const existingPaid = await db.findOne(
      "payments",
      (p) => p.orderId === order.id && normalizePaymentStatusLabel(p.status) === "Lunas"
    );
    return { alreadyPaid: true, payment: existingPaid };
  }

  if (Number(order.totalAmount || 0) <= 0) {
    const err = new Error(
      "Total tagihan belum tersedia (menunggu admin menimbang berat cucian di outlet)."
    );
    err.statusCode = 400;
    throw err;
  }

  const user = req.user ? await db.findById("users", req.user.id) : null;
  let payment = await db.findOne("payments", (p) => p.orderId === order.id && p.status !== "Gagal");

  // Reuse pending checkout URL if same method and matches active provider
  if (
    payment &&
    payment.checkoutUrl &&
    payment.method.toUpperCase() === cleanMethod &&
    (!isMidtransConfigured() || payment.provider === "midtrans")
  ) {
    return { alreadyPaid: false, payment };
  }

  if (!payment) {
    payment = await db.create("payments", {
      id: `PAY-${Date.now().toString().slice(-6)}`,
      orderId: order.id,
      userId: order.userId || req.user?.id || null,
      customer: order.customer,
      amount: Number(order.totalAmount),
      method: cleanMethod,
      status: "Menunggu Konfirmasi",
      paidAt: null,
      referenceNumber: "-",
      externalId: null,
      checkoutUrl: null,
      createdAt: new Date().toISOString(),
    });
  }

  if (isMidtransConfigured()) {
    const snapTx = await createMidtransSnapTransaction({
      order,
      paymentMethod: cleanMethod,
      user,
    });
    payment = await db.update("payments", payment.id, {
      method: cleanMethod,
      amount: snapTx.amount,
      status: "Menunggu Konfirmasi",
      externalId: snapTx.externalId,
      snapToken: snapTx.token,
      checkoutUrl: snapTx.redirectUrl,
      provider: "midtrans",
    });
  } else {
    const baseUrl = getRequestBaseUrl(req);
    const mockUrl = `${baseUrl}/api/payments/mock-checkout/${encodeURIComponent(payment.id)}`;
    payment = await db.update("payments", payment.id, {
      method: cleanMethod,
      amount: Number(order.totalAmount),
      status: "Menunggu Konfirmasi",
      externalId: `${order.id}-${Date.now()}`,
      snapToken: `LOCAL-${payment.id}`,
      checkoutUrl: mockUrl,
      provider: "local-sandbox",
    });
  }

  await syncOrderPaymentState(order, "Menunggu Konfirmasi", cleanMethod);
  return { alreadyPaid: false, payment };
}

// POST /api/orders/:id/pay
export const payOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { payment_method, paymentMethod } = req.body || {};
    const order = await db.findById("orders", id);

    if (!order) {
      return errorResponse(res, "Pesanan tidak ditemukan", 404);
    }

    const isAdmin = req.user && isAdminRole(req.user.role);
    if (!isAdmin && req.user && String(order.userId) !== String(req.user.id)) {
      return errorResponse(res, "Anda tidak memiliki akses ke pesanan ini", 403);
    }

    const { alreadyPaid, payment } = await initiateOrderPayment({
      req,
      order,
      method: payment_method || paymentMethod || order.paymentMethod || "QRIS",
    });

    const refreshedOrder = await db.findById("orders", order.id);
    return successResponse(
      res,
      buildMobilePaymentPayload(refreshedOrder, payment),
      alreadyPaid
        ? "Pesanan ini sudah dibayar."
        : "Tagihan berhasil dibuat. Selesaikan pembayaran melalui halaman checkout."
    );
  } catch (err) {
    next(err);
  }
};

// POST /api/payments/charge
export const chargePayment = async (req, res, next) => {
  try {
    const { orderId, paymentMethod, payment_method } = req.body || {};
    if (!orderId) {
      return errorResponse(res, "orderId wajib diisi", 400, null, "orderId");
    }

    const order = await db.findById("orders", orderId);
    if (!order) {
      return errorResponse(res, "Pesanan tidak ditemukan", 404);
    }

    const isAdmin = req.user && isAdminRole(req.user.role);
    if (!isAdmin && req.user && String(order.userId) !== String(req.user.id)) {
      return errorResponse(res, "Anda tidak memiliki akses ke pesanan ini", 403);
    }

    const { alreadyPaid, payment } = await initiateOrderPayment({
      req,
      order,
      method: paymentMethod || payment_method || "QRIS",
    });

    const refreshedOrder = await db.findById("orders", order.id);
    return successResponse(
      res,
      buildMobilePaymentPayload(refreshedOrder, payment),
      alreadyPaid
        ? "Pesanan ini sudah dibayar."
        : "Tagihan pembayaran berhasil dibuat."
    );
  } catch (err) {
    next(err);
  }
};

async function syncPaymentGateway(payment) {
  if (!payment || !isMidtransConfigured() || !payment.externalId) return payment;
  if (normalizePaymentStatusLabel(payment.status) === "Lunas") return payment;

  const txStatus = await getMidtransTransactionStatus(payment.externalId);
  if (!txStatus) return payment;

  const mappedStatus = mapMidtransStatus(txStatus.transaction_status, txStatus.fraud_status);
  if (!mappedStatus || mappedStatus === payment.status) return payment;

  return db.withTransaction(async (tx) => {
    const updated = await tx.update("payments", payment.id, {
      status: mappedStatus,
      ...(mappedStatus === "Lunas"
        ? {
            paidAt: new Date().toISOString(),
            referenceNumber: txStatus.transaction_id || payment.externalId,
          }
        : {}),
    });

    if (payment.orderId) {
      const order = await tx.findById("orders", payment.orderId);
      await syncOrderPaymentState(order, mappedStatus, payment.method, tx.conn);
    }

    return updated;
  });
}

// GET /api/orders/:id/payment & GET /api/payments/status/:orderId
export const getOrderPaymentStatus = async (req, res, next) => {
  try {
    const targetId = req.params.id || req.params.orderId;
    const order = await db.findById("orders", targetId);
    if (!order) {
      return errorResponse(res, "Pesanan tidak ditemukan", 404);
    }

    const isAdmin = req.user && isAdminRole(req.user.role);
    if (!isAdmin && req.user && String(order.userId) !== String(req.user.id)) {
      return errorResponse(res, "Anda tidak memiliki akses ke pesanan ini", 403);
    }

    let payment = await db.findOne("payments", (p) => p.orderId === order.id);
    if (payment) {
      payment = await syncPaymentGateway(payment);
    }

    const refreshedOrder = await db.findById("orders", order.id);
    return successResponse(
      res,
      buildMobilePaymentPayload(refreshedOrder, payment),
      "Status pembayaran berhasil diambil"
    );
  } catch (err) {
    next(err);
  }
};

// POST /api/payments/webhook
export const handleMidtransWebhook = async (req, res, next) => {
  try {
    const notification = req.body || {};
    if (!verifyMidtransSignature(notification)) {
      return errorResponse(res, "Signature notifikasi Midtrans tidak valid", 401);
    }

    const mappedStatus = mapMidtransStatus(
      notification.transaction_status,
      notification.fraud_status
    );
    if (!mappedStatus) {
      return successResponse(res, { received: true }, "Notifikasi diterima");
    }

    await db.withTransaction(async (tx) => {
      const payment = await tx.findOne(
        "payments",
        (p) => p.externalId && p.externalId === notification.order_id
      );
      if (payment) {
        await tx.update("payments", payment.id, {
          status: mappedStatus,
          ...(mappedStatus === "Lunas"
            ? {
                paidAt: new Date().toISOString(),
                referenceNumber: notification.transaction_id || payment.externalId,
              }
            : {}),
        });
        if (payment.orderId) {
          const order = await tx.findById("orders", payment.orderId);
          await syncOrderPaymentState(order, mappedStatus, payment.method, tx.conn);
        }
      }
    });

    return successResponse(res, { received: true }, "Webhook Midtrans berhasil diproses");
  } catch (err) {
    next(err);
  }
};

// GET /api/payments/mock-checkout/:paymentId (Halaman checkout lokal saat MIDTRANS_SERVER_KEY kosong)
export const renderMockCheckout = async (req, res, next) => {
  try {
    if (config.nodeEnv === "production" || config.midtransIsProduction) {
      return res.status(403).send("<h2>Mock checkout dinonaktifkan pada lingkungan produksi.</h2>");
    }
    const { paymentId } = req.params;
    const payment = await db.findById("payments", paymentId);
    if (!payment) {
      return res.status(404).send("<h2>Tagihan pembayaran tidak ditemukan.</h2>");
    }
    const order = await db.findById("orders", payment.orderId);
  const amountFormatted = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(payment.amount || 0));

  return res.status(200).send(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Checkout Pembayaran - SCA Smart Laundry</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #F8FAFC; margin: 0; padding: 20px; display: flex; align-items: center; justify-content: center; min-height: 100vh; box-sizing: border-box; }
    .card { background: #fff; max-width: 420px; width: 100%; border-radius: 18px; padding: 28px 24px; box-shadow: 0 10px 30px rgba(15,23,42,0.08); border: 1px solid #E2E8F0; }
    .badge { display: inline-block; background: #EFF6FF; color: #1D4ED8; font-size: 12px; font-weight: 700; padding: 5px 12px; border-radius: 999px; margin-bottom: 14px; }
    h1 { font-size: 20px; margin: 0 0 6px; color: #0F172A; }
    p { margin: 0 0 18px; font-size: 13px; color: #64748B; }
    .row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #F1F5F9; font-size: 14px; }
    .row strong { color: #0F172A; }
    .total { font-size: 22px; font-weight: 800; color: #1E3A8A; margin: 18px 0; text-align: center; }
    .btn { width: 100%; padding: 14px; border: none; border-radius: 12px; background: #1E3A8A; color: #fff; font-size: 15px; font-weight: 700; cursor: pointer; }
    .btn:active { opacity: 0.9; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Sandbox Checkout • ${payment.method}</div>
    <h1>SCA Smart Laundry</h1>
    <p>Konfirmasi pembayaran pesanan Anda di bawah ini.</p>
    <div class="row"><span>No. Pesanan</span><strong>${payment.orderId}</strong></div>
    <div class="row"><span>Layanan</span><strong>${order?.service || "Laundry"}</strong></div>
    <div class="row"><span>Pelanggan</span><strong>${payment.customer}</strong></div>
    <div class="row"><span>Metode</span><strong>${payment.method}</strong></div>
    <div class="total">${amountFormatted}</div>
    <form method="POST" action="/api/payments/mock-checkout/${encodeURIComponent(payment.id)}/complete">
      <button type="submit" class="btn">Bayar Sekarang (${payment.method})</button>
    </form>
  </div>
</body>
</html>`);
  } catch (err) {
    return next(err);
  }
};

export const completeMockCheckout = async (req, res, next) => {
  try {
    if (config.nodeEnv === "production" || config.midtransIsProduction) {
      return res.status(403).send("<h2>Mock checkout dinonaktifkan pada lingkungan produksi.</h2>");
    }
    const { paymentId } = req.params;
    const payment = await db.withTransaction(async (tx) => {
      const existing = await tx.findById("payments", paymentId);
      if (!existing) return null;

      await tx.update("payments", existing.id, {
        status: "Lunas",
        paidAt: new Date().toISOString(),
        referenceNumber: `SIM-${Date.now().toString().slice(-8)}`,
      });

      if (existing.orderId) {
        const order = await tx.findById("orders", existing.orderId);
        await syncOrderPaymentState(order, "Lunas", existing.method, tx.conn);
      }
      return existing;
    });

    if (!payment) {
      return res.status(404).send("<h2>Tagihan tidak ditemukan.</h2>");
    }

    return res.redirect(
      `/api/payments/mock-checkout/${encodeURIComponent(payment.id)}/finish?status_code=200&transaction_status=settlement`
    );
  } catch (err) {
    return next(err);
  }
};

export const renderMockFinish = (req, res) => {
  return res.status(200).send(`<!DOCTYPE html>
<html lang="id">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pembayaran Selesai</title></head>
<body style="font-family:sans-serif;text-align:center;padding:48px 20px;background:#f8fafc;">
  <h2 style="color:#059669;">✓ Pembayaran Berhasil!</h2>
  <p style="color:#475569;">Silakan kembali ke aplikasi SCA Smart Laundry.</p>
</body>
</html>`);
};
