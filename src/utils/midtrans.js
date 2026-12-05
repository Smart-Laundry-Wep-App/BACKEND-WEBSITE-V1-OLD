import crypto from "crypto";
import { config } from "../config/env.js";

export const isMidtransConfigured = () => Boolean(config.midtransServerKey);

const getSnapBaseUrl = () =>
  config.midtransIsProduction
    ? "https://app.midtrans.com"
    : "https://app.sandbox.midtrans.com";

const getCoreApiBaseUrl = () =>
  config.midtransIsProduction
    ? "https://api.midtrans.com"
    : "https://api.sandbox.midtrans.com";

export async function createMidtransSnapTransaction({ order, paymentMethod, user }) {
  if (!isMidtransConfigured()) {
    return null;
  }

  const externalId = `${order.id}-${Date.now()}`;
  const amount = Math.max(1000, Math.round(Number(order.totalAmount || order.total_price || 0)));
  const itemName = String(order.service || order.service_name || "Layanan Laundry").slice(0, 50);

  const parameter = {
    transaction_details: {
      order_id: externalId,
      gross_amount: amount,
    },
    item_details: [
      {
        id: String(order.id),
        price: amount,
        quantity: 1,
        name: itemName,
      },
    ],
    customer_details: {
      first_name: String(user?.name || order.customer || "Pelanggan").slice(0, 50),
      email: user?.email || undefined,
      phone:
        String(user?.phone || order.phone || "").replace(/[^\d+]/g, "") || undefined,
    },
    callbacks: {
      finish: config.midtransFinishUrl,
    },
  };

  const authorization = Buffer.from(`${config.midtransServerKey}:`).toString("base64");
  const response = await fetch(`${getSnapBaseUrl()}/snap/v1/transactions`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Basic ${authorization}`,
    },
    body: JSON.stringify(parameter),
    signal: AbortSignal.timeout(15000),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.redirect_url) {
    const errMsg =
      (Array.isArray(data?.error_messages) && data.error_messages.join(", ")) ||
      data?.message ||
      "Gagal membuat transaksi Midtrans Snap";
    const err = new Error(errMsg);
    err.statusCode = 502;
    throw err;
  }

  return {
    externalId,
    amount,
    paymentMethod,
    token: data.token || null,
    redirectUrl: data.redirect_url,
    raw: data,
  };
}

export async function getMidtransTransactionStatus(externalId) {
  if (!isMidtransConfigured() || !externalId) return null;

  const authorization = Buffer.from(`${config.midtransServerKey}:`).toString("base64");
  try {
    const response = await fetch(
      `${getCoreApiBaseUrl()}/v2/${encodeURIComponent(externalId)}/status`,
      {
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${authorization}`,
        },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  }
}

export function verifyMidtransSignature(notification) {
  const {
    order_id: orderId,
    status_code: statusCode,
    gross_amount: grossAmount,
    signature_key: signatureKey,
  } = notification || {};

  if (!config.midtransServerKey || !orderId || !statusCode || !grossAmount || !signatureKey) {
    return false;
  }

  const expected = crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${config.midtransServerKey}`)
    .digest("hex");

  if (expected.length !== String(signatureKey).length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(signatureKey)));
}

export function mapMidtransStatus(transactionStatus, fraudStatus) {
  switch (transactionStatus) {
    case "capture":
      return fraudStatus === "accept" ? "Lunas" : "Menunggu Konfirmasi";
    case "settlement":
      return "Lunas";
    case "pending":
      return "Menunggu Konfirmasi";
    case "deny":
    case "failure":
    case "expire":
    case "cancel":
      return "Gagal";
    default:
      return null;
  }
}
