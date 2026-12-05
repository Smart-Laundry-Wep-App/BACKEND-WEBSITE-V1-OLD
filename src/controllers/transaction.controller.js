import { db } from "../models/db.js";
import { successResponse } from "../utils/response.js";
import { normalizeOrderStatus, normalizePaymentStatusLabel } from "../utils/orderStatus.js";

export const getTransactions = async (req, res, next) => {
  try {
    const { search = "", page = 1, limit = 100 } = req.query;

    const [orders, payments] = await Promise.all([
      db.findAll("orders"),
      db.findAll("payments"),
    ]);

    let transactions = orders.map((order) => {
      const payment = payments.find((p) => p.orderId === order.id);
      return {
        id: payment?.id || `TRX-${order.id.replace("ORD-", "")}`,
        orderId: order.id,
        customer: order.customer,
        phone: order.phone || "",
        service: order.service || order.service_name,
        weight: order.weight ?? order.quantity ?? 0,
        amount: Number(order.totalAmount ?? payment?.amount ?? 0),
        status: normalizeOrderStatus(order.status),
        paymentStatus: normalizePaymentStatusLabel(
          order.paymentStatus || (payment ? payment.status : "Belum Bayar")
        ),
        paymentMethod: order.paymentMethod || (payment ? payment.method : "QRIS"),
        date: order.createdAt,
      };
    });

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      transactions = transactions.filter(
        (t) =>
          t.id.toLowerCase().includes(q) ||
          t.orderId.toLowerCase().includes(q) ||
          t.customer.toLowerCase().includes(q) ||
          String(t.service || "").toLowerCase().includes(q)
      );
    }

    const total = transactions.length;
    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const totalPages = Math.ceil(total / limitNum) || 1;
    const startIndex = (pageNum - 1) * limitNum;
    const paginated = transactions.slice(startIndex, startIndex + limitNum);

    return successResponse(
      res,
      {
        transactions: paginated,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages,
        },
      },
      "Data riwayat transaksi berhasil dimuat"
    );
  } catch (err) {
    next(err);
  }
};

export const getTransactionChartData = async (req, res, next) => {
  try {
    const orders = await db.findAll("orders");
    const dayLabels = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
    const orderedLabels = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
    const xCoords = [70, 185, 300, 415, 530, 650, 770];

    const buckets = new Map(
      orderedLabels.map((day) => [day, { value: 0, orders: 0 }])
    );

    for (const order of orders) {
      const d = new Date(order.createdAt || Date.now());
      if (Number.isNaN(d.getTime())) continue;
      const dayName = dayLabels[d.getDay()];
      const bucket = buckets.get(dayName);
      if (bucket) {
        bucket.orders += 1;
        if (normalizePaymentStatusLabel(order.paymentStatus) === "Lunas") {
          bucket.value += Number(order.totalAmount || 0);
        }
      }
    }

    const maxValue = Math.max(
      1,
      ...Array.from(buckets.values()).map((b) => b.value)
    );

    const points = orderedLabels.map((day, idx) => {
      const b = buckets.get(day);
      const y = Math.round(145 - (b.value / maxValue) * 115);
      return {
        day,
        x: xCoords[idx],
        y,
        value: b.value,
        orders: b.orders,
      };
    });

    const svgPath = points
      .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x} ${pt.y}`)
      .join(" ");

    const weeklyRevenueNum = points.reduce((s, p) => s + p.value, 0);
    const weeklyOrders = points.reduce((s, p) => s + p.orders, 0);
    const highestPoint = [...points].sort((a, b) => b.value - a.value)[0];

    const chartData = {
      labels: orderedLabels,
      points,
      svgPath,
      summary: {
        weeklyRevenue: new Intl.NumberFormat("id-ID", {
          style: "currency",
          currency: "IDR",
          maximumFractionDigits: 0,
        }).format(weeklyRevenueNum),
        weeklyOrders,
        highestDay:
          highestPoint && highestPoint.value > 0
            ? `${highestPoint.day} (Rp ${highestPoint.value.toLocaleString("id-ID")})`
            : "-",
      },
    };

    return successResponse(
      res,
      chartData,
      "Data visual grafik transaksi berhasil dimuat"
    );
  } catch (err) {
    next(err);
  }
};
