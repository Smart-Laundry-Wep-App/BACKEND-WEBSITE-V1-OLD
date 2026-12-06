import { db } from "../models/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

export const getNotifications = async (req, res, next) => {
  try {
    const { search = "", status = "Semua", page = 1, limit = 10 } = req.query;

    let notifs = await db.findAll("notifications");

    if (status && status !== "Semua") {
      notifs = notifs.filter((n) => n.status.toLowerCase() === status.toLowerCase());
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      notifs = notifs.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.message.toLowerCase().includes(q) ||
          (n.recipient && n.recipient.toLowerCase().includes(q)) ||
          (n.orderId && n.orderId.toLowerCase().includes(q))
      );
    }

    const total = notifs.length;
    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const totalPages = Math.ceil(total / limitNum) || 1;
    const startIndex = (pageNum - 1) * limitNum;
    const paginated = notifs.slice(startIndex, startIndex + limitNum);

    return successResponse(
      res,
      {
        notifications: paginated,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages,
        },
      },
      "Data notifikasi berhasil dimuat"
    );
  } catch (err) {
    next(err);
  }
};

export const getMyNotifications = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const [allNotifs, allOrders] = await Promise.all([
      db.findAll("notifications"),
      db.findAll("orders"),
    ]);

    const myOrderIds = new Set(
      allOrders
        .filter((o) => o.userId === userId)
        .map((o) => String(o.id || o.order_code || "").trim())
    );

    const myNotifs = allNotifs
      .filter((n) => {
        if (n.userId && n.userId === userId) return true;
        if (n.orderId && myOrderIds.has(String(n.orderId).trim())) return true;
        const isBroadcast =
          !n.userId &&
          (n.orderId === "ALL" ||
            String(n.recipient || "").toLowerCase().includes("semua"));
        return isBroadcast;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );

    return successResponse(
      res,
      { notifications: myNotifs },
      "Notifikasi pengguna berhasil dimuat"
    );
  } catch (err) {
    next(err);
  }
};

function formatNotificationText(template, order) {
  if (!order) return template;
  return String(template)
    .replaceAll("{orderId}", order.id || order.order_code || "")
    .replaceAll("{nama}", order.customer || "Pelanggan")
    .replaceAll("{status}", order.status || "")
    .replaceAll("{layanan}", order.service || order.service_name || "");
}

export const sendNotification = async (req, res, next) => {
  try {
    const {
      title,
      message,
      recipient,
      orderId = "ALL",
      orderIds,
      channel = "In-App",
    } = req.body || {};

    if (!title || !message) {
      return errorResponse(res, "Judul dan pesan notifikasi wajib diisi", 400);
    }

    if (Array.isArray(orderIds) && orderIds.length > 0) {
      const created = await db.withTransaction(async (tx) => {
        const list = [];
        for (let i = 0; i < orderIds.length; i++) {
          const oid = String(orderIds[i]).trim();
          const order = await tx.findById("orders", oid);
          const notif = {
            id: `notif-${Date.now().toString(36)}-${i}`,
            orderId: order ? order.id : oid,
            userId: order?.userId || null,
            title: formatNotificationText(title.trim(), order),
            message: formatNotificationText(message.trim(), order),
            recipient: order
              ? `${order.customer} (${order.phone})`
              : recipient || oid,
            channel,
            status: "Terkirim",
            createdAt: new Date().toISOString(),
          };
          await tx.create("notifications", notif);
          list.push(notif);
        }
        return list;
      });

      return successResponse(
        res,
        { notifications: created, count: created.length },
        `${created.length} notifikasi berhasil dikirim`,
        201
      );
    }

    const order = orderId && orderId !== "ALL" ? await db.findById("orders", orderId) : null;
    const newNotif = {
      id: `notif-${Date.now().toString(36)}`,
      orderId: order ? order.id : orderId,
      userId: order?.userId || null,
      title: formatNotificationText(title.trim(), order),
      message: formatNotificationText(message.trim(), order),
      recipient:
        recipient ||
        (order ? `${order.customer} (${order.phone})` : "Semua Pelanggan"),
      channel,
      status: "Terkirim",
      createdAt: new Date().toISOString(),
    };

    await db.create("notifications", newNotif);

    return successResponse(res, newNotif, "Notifikasi berhasil dikirim", 201);
  } catch (err) {
    next(err);
  }
};

export const deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await db.delete("notifications", id);

    if (!deleted) {
      return errorResponse(res, `Notifikasi dengan ID "${id}" tidak ditemukan`, 404);
    }

    return successResponse(res, null, `Notifikasi "${id}" berhasil dihapus`);
  } catch (err) {
    next(err);
  }
};
