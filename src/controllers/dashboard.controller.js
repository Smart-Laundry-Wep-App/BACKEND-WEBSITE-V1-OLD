import { db } from "../models/db.js";
import { successResponse } from "../utils/response.js";
import { normalizeOrderStatus } from "../utils/orderStatus.js";

export const getDashboardStats = async (req, res, next) => {
  try {
    const orders = (await db.findAll("orders")).map((o) => ({
      ...o,
      canonicalStatus: normalizeOrderStatus(o.status),
    }));

    const totalOrders = orders.length;
    const washCount = orders.filter((o) => o.canonicalStatus === "Dicuci").length;
    const ironCount = orders.filter((o) => o.canonicalStatus === "Disetrika").length;
    const acceptedCount = orders.filter((o) => o.canonicalStatus === "Diterima").length;
    const inProcess = washCount + ironCount + acceptedCount;

    const pickedUpCount = orders.filter((o) => o.canonicalStatus === "Selesai").length;
    const onRackCount = orders.filter((o) => o.canonicalStatus === "Siap Diambil").length;
    const deliveringCount = orders.filter((o) => o.canonicalStatus === "Diantar").length;
    const completed = pickedUpCount + onRackCount + deliveringCount;

    const pendingOrders = orders.filter((o) => o.canonicalStatus === "Pending");
    const storeWeighCount = pendingOrders.filter((o) => o.weighing_method === "store").length;
    const confirmCount = pendingOrders.length - storeWeighCount;

    const stats = {
      totalOrders: {
        value: totalOrders,
        unit: "Pesanan",
        note: `Total tercatat di sistem`,
      },
      inProcess: {
        value: inProcess,
        unit: "Pesanan",
        badge: "Aktif",
        breakdown: [
          `● ${washCount} Cuci`,
          `● ${ironCount} Setrika`,
        ],
      },
      completed: {
        value: completed,
        unit: "Paket",
        badge: "On-Time",
        breakdown: [
          `● ${pickedUpCount} Selesai`,
          `● ${onRackCount + deliveringCount} Siap/Antar`,
        ],
      },
      pending: {
        value: pendingOrders.length,
        unit: "Antrean",
        badge: "Prioritas",
        breakdown: [
          `● ${confirmCount} Konfirmasi`,
          `● ${storeWeighCount} Timbang`,
        ],
      },
    };

    return successResponse(res, stats, "Statistik dashboard berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const getRecentOrders = async (req, res, next) => {
  try {
    const { limit = 10 } = req.query;
    const orders = (await db.findAll("orders"))
      .slice(0, Number(limit))
      .map((o) => ({
        ...o,
        status: normalizeOrderStatus(o.status),
      }));

    return successResponse(res, orders, "Daftar pesanan terbaru berhasil dimuat");
  } catch (err) {
    next(err);
  }
};
