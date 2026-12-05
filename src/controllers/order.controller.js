import { db } from "../models/db.js";
import { successResponse, errorResponse } from "../utils/response.js";
import { isAdminRole } from "../middlewares/auth.middleware.js";
import {
  normalizeOrderStatus,
  getOrderStepMeta,
  isOngoingOrderStatus,
  normalizePaymentStatusLabel,
  toMobilePaymentStatus,
} from "../utils/orderStatus.js";

const ID_MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

const ID_MONTHS_FULL = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function formatDateIndonesian(isoOrDate) {
  if (!isoOrDate) return "";
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  return `${d.getDate()} ${ID_MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}`;
}

function matchesMonthFilter(order, monthFilter) {
  if (!monthFilter || monthFilter === "Semua") return true;
  const rawDate = order.pickup_date || order.createdAt;
  if (!rawDate) return false;
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return false;

  const shortLabel = `${ID_MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
  const yyyyMm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return (
    shortLabel.toLowerCase() === String(monthFilter).trim().toLowerCase() ||
    yyyyMm === String(monthFilter).trim()
  );
}

export function serializeOrder(order) {
  const canonicalStatus = normalizeOrderStatus(order.status || order.order_status);
  const stepMeta = getOrderStepMeta(canonicalStatus);
  const paymentLabel = normalizePaymentStatusLabel(order.paymentStatus || order.payment_status);
  const mobilePaymentStatus = toMobilePaymentStatus(paymentLabel);
  const qty = Number(order.weight ?? order.quantity ?? 0);
  const unit = order.unit || "kg";
  const pricePerUnit = Number(order.pricePerKg ?? order.price_per_unit ?? 0);
  const totalAmount = Number(order.totalAmount ?? order.total_price ?? 0);
  const serviceName = order.service || order.service_name || "Cuci Kering";
  const ongoing = isOngoingOrderStatus(canonicalStatus);

  return {
    ...order,
    id: order.id,
    order_code: order.order_code || order.id,
    orderId: order.order_code || order.id,
    customer: order.customer,
    phone: order.phone,
    service: serviceName,
    service_name: serviceName,
    serviceName: `${serviceName} - ${qty}${unit}`,
    weight: qty,
    quantity: qty,
    unit,
    pricePerKg: pricePerUnit,
    price_per_unit: pricePerUnit,
    totalAmount,
    total_price: totalAmount,
    status: canonicalStatus,
    statusLabel: canonicalStatus,
    order_status: stepMeta.code,
    current_step: order.tracking?.last_status_message || stepMeta.currentStep,
    step_index: stepMeta.stepIndex,
    isOngoing: ongoing,
    historyStatus: ongoing ? "Berlangsung" : "Selesai",
    paymentStatus: paymentLabel,
    payment_status: mobilePaymentStatus,
    paymentMethod: order.paymentMethod || order.payment_method || "QRIS",
    payment_method: order.paymentMethod || order.payment_method || "QRIS",
    weighing_method: order.weighing_method || "self",
    category_type: order.category_type || (order.delivery ? "delivery" : "pickup_outlet"),
    delivery: Boolean(order.delivery || order.category_type === "delivery"),
    date: formatDateIndonesian(order.pickup_date || order.createdAt),
    formatted_date: formatDateIndonesian(order.pickup_date || order.createdAt),
    estimated_delivery: order.tracking?.estimated_delivery || "16.00 WIB",
  };
}

export const getOrders = async (req, res, next) => {
  try {
    const {
      search = "",
      status = "Semua",
      month,
      page = 1,
      limit = 50,
    } = req.query;

    const isAdmin = req.user && isAdminRole(req.user.role);
    let orders = (await db.findAll("orders")).map(serializeOrder);

    // Pelanggan hanya melihat pesanannya sendiri
    if (!isAdmin && req.user) {
      orders = orders.filter((o) => String(o.userId) === String(req.user.id));
    }

    // Filter status (mendukung tab Mobile "Berlangsung"/"Selesai" dan status kanonik Web Admin)
    if (status && status !== "Semua") {
      const lower = String(status).trim().toLowerCase();
      if (lower === "berlangsung") {
        orders = orders.filter((o) => o.isOngoing);
      } else if (lower === "selesai") {
        orders = orders.filter((o) => o.status === "Selesai");
      } else {
        const targetStatus = normalizeOrderStatus(status, status);
        orders = orders.filter(
          (o) => o.status.toLowerCase() === targetStatus.toLowerCase()
        );
      }
    }

    if (month) {
      orders = orders.filter((o) => matchesMonthFilter(o, month));
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      orders = orders.filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          o.customer.toLowerCase().includes(q) ||
          String(o.phone || "").includes(q) ||
          o.service.toLowerCase().includes(q)
      );
    }

    const total = orders.length;
    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const totalPages = Math.ceil(total / limitNum) || 1;
    const startIndex = (pageNum - 1) * limitNum;
    const paginated = orders.slice(startIndex, startIndex + limitNum);

    return successResponse(
      res,
      {
        orders: paginated,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages,
          hasNextPage: pageNum < totalPages,
          hasPrevPage: pageNum > 1,
        },
      },
      "Data pesanan berhasil dimuat"
    );
  } catch (err) {
    next(err);
  }
};

export const getActiveOrder = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const allOrders = (await db.findAll("orders")).map(serializeOrder);
    const userOrders = allOrders.filter((o) => String(o.userId) === String(userId));

    if (userOrders.length === 0) {
      return successResponse(res, null, "Tidak ada pesanan saat ini");
    }

    const active = userOrders.find((o) => o.isOngoing) || userOrders[0];
    const pickupDateLabel = active.pickup_date
      ? formatDateIndonesian(active.pickup_date)
      : formatDateIndonesian(active.createdAt);
    const qtyLabel =
      active.weighing_method === "store" && Number(active.quantity) <= 0
        ? "Menunggu Timbang"
        : `${Number(active.quantity)} ${active.unit}`;
    const summaryText = `${active.service_name} • ${qtyLabel} • ${
      active.pickup_time ? `${pickupDateLabel}, ${active.pickup_time} WIB` : active.statusLabel
    }`;

    return successResponse(
      res,
      {
        ...active,
        orderCode: active.order_code,
        totalPrice: active.totalAmount,
        orderStatus: active.order_status,
        summaryText,
        estimatedDelivery: active.estimated_delivery || "16.00 WIB",
      },
      "Pesanan terbaru berhasil ditemukan"
    );
  } catch (err) {
    next(err);
  }
};

export const getOrderById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const order = await db.findById("orders", id);

    if (!order) {
      return errorResponse(res, `Pesanan dengan ID "${id}" tidak ditemukan`, 404);
    }

    const isAdmin = req.user && isAdminRole(req.user.role);
    if (!isAdmin && req.user && String(order.userId) !== String(req.user.id)) {
      return errorResponse(res, "Anda tidak memiliki akses ke pesanan ini", 403);
    }

    return successResponse(res, serializeOrder(order), "Detail pesanan berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const createOrder = async (req, res, next) => {
  try {
    const body = req.body || {};
    const authUser = req.user ? await db.findById("users", req.user.id) : null;
    const isAdmin = req.user && isAdminRole(req.user.role);

    // Resolve service dari katalog DB
    const services = await db.findAll("services");
    const requestedServiceId = body.service_id;
    const requestedServiceName = body.service_name || body.service;

    let matchedService = null;
    if (requestedServiceId) {
      matchedService = services.find((s) => String(s.id) === String(requestedServiceId));
    }
    if (!matchedService && requestedServiceName) {
      const target = String(requestedServiceName).trim().toLowerCase();
      matchedService =
        services.find((s) => s.name.toLowerCase() === target) ||
        services.find((s) => s.name.toLowerCase().includes(target));
    }

    const serviceName = matchedService?.name || String(requestedServiceName || "").trim();
    if (!serviceName) {
      return errorResponse(
        res,
        "Layanan laundry yang dipilih tidak valid atau tidak ditemukan",
        400,
        null,
        "service_id"
      );
    }

    const customerName = String(
      body.customer || authUser?.name || authUser?.username || "Pelanggan"
    ).trim();
    const customerPhone = String(
      body.phone || authUser?.phone || "081234567890"
    ).trim();

    const weighingMethod = body.weighing_method === "store" ? "store" : "self";
    const parsedWeight =
      weighingMethod === "store" && (body.quantity == null || Number(body.quantity) <= 0)
        ? 0
        : parseFloat(body.weight ?? body.quantity ?? 1);

    if (weighingMethod !== "store" && (Number.isNaN(parsedWeight) || parsedWeight <= 0)) {
      return errorResponse(
        res,
        "Berat/jumlah cucian harus lebih dari 0",
        400,
        null,
        "weight"
      );
    }

    const parsedPrice = parseFloat(
      body.pricePerKg ?? body.price_per_unit ?? matchedService?.price ?? 10000
    );
    const unit = matchedService?.unit || body.unit || "kg";
    const subtotal = Math.round(parsedWeight * parsedPrice);

    // Promo calculation (opsional)
    let discountAmount = 0;
    let appliedPromoCode = null;
    if (body.promo_code && String(body.promo_code).trim()) {
      const cleanCode = String(body.promo_code).trim().toUpperCase();
      const promo = await db.findOne(
        "promos",
        (p) => p.code.toUpperCase() === cleanCode && p.isActive
      );
      if (!promo) {
        return errorResponse(
          res,
          "Kode promo tidak valid atau sudah kedaluwarsa",
          400,
          null,
          "promo_code"
        );
      }
      if (weighingMethod !== "store" && promo.minTransaction && subtotal < promo.minTransaction) {
        return errorResponse(
          res,
          `Minimal transaksi untuk kupon ${promo.code} adalah Rp ${promo.minTransaction.toLocaleString("id-ID")}`,
          400,
          null,
          "promo_code"
        );
      }
      appliedPromoCode = promo.code;
      if (subtotal > 0) {
        if (promo.discountType === "percentage") {
          discountAmount = Math.round((subtotal * promo.discountValue) / 100);
          if (promo.maxDiscount && discountAmount > promo.maxDiscount) {
            discountAmount = promo.maxDiscount;
          }
        } else {
          discountAmount = promo.discountValue;
        }
        discountAmount = Math.min(discountAmount, subtotal);
      }
    }

    const deliveryFee = 0;
    const totalAmount = Math.max(0, subtotal + deliveryFee - discountAmount);

    const isDelivery =
      body.delivery === true ||
      body.delivery === "true" ||
      body.category_type === "delivery";
    const categoryType = isDelivery ? "delivery" : "pickup_outlet";
    const deliveryAddress = isDelivery
      ? String(body.delivery_address || authUser?.address || "").trim()
      : null;

    if (isDelivery && !deliveryAddress && !isAdmin) {
      return errorResponse(
        res,
        "Alamat delivery belum tersedia. Lengkapi alamat pada profil terlebih dahulu.",
        400,
        null,
        "delivery_address"
      );
    }

    const createdOrder = await db.withTransaction(async (tx) => {
      // Generate unique Order ID (ORD-XXXX) atomically via MySQL sequence
      const orderId = await db.nextSequenceCode("orders", "orders", "ORD", 8920);

      const initialStatus = normalizeOrderStatus(
        body.status,
        isAdmin ? "Diterima" : "Pending"
      );
      const paymentMethod = String(
        body.paymentMethod || body.payment_method || "QRIS"
      ).trim();

      const estimatedHours = Number(matchedService?.estimatedHours || 24);
      const nowIso = new Date().toISOString();

      const newOrder = {
        id: orderId,
        order_code: orderId,
        userId: isAdmin ? body.userId || null : req.user.id,
        customer: customerName,
        phone: customerPhone,
        service: serviceName,
        service_id: matchedService?.id || null,
        service_name: serviceName,
        category_type: categoryType,
        delivery: isDelivery,
        delivery_address: deliveryAddress,
        weighing_method: weighingMethod,
        weight: parsedWeight,
        quantity: parsedWeight,
        unit,
        pricePerKg: parsedPrice,
        price_per_unit: parsedPrice,
        subtotal,
        deliveryFee,
        discountAmount,
        promo_code: appliedPromoCode,
        totalAmount,
        total_price: totalAmount,
        pickup_date: body.pickup_date || nowIso.slice(0, 10),
        pickup_time: body.pickup_time || "06.00 - 10.00",
        status: initialStatus,
        paymentStatus: "Belum Bayar",
        paymentMethod,
        notes: String(body.notes || "").trim(),
        tracking: {
          driver_name: null,
          driver_phone: null,
          driver_vehicle: null,
          driver_lat: -7.9826,
          driver_lng: 112.6308,
          estimated_delivery: "16.00 WIB",
          last_status_message:
            weighingMethod === "store"
              ? "Pesanan dibuat. Menunggu penimbangan cucian di outlet."
              : "Pesanan berhasil dibuat dan menunggu konfirmasi.",
        },
        createdAt: nowIso,
        estimatedCompletion: new Date(Date.now() + estimatedHours * 60 * 60 * 1000).toISOString(),
      };

      const savedOrder = await tx.create("orders", newOrder);

      const paymentId = await db.nextSequenceCode("payments", "payments", "PAY", 1000);
      const newPayment = {
        id: paymentId,
        orderId: savedOrder.id,
        userId: savedOrder.userId,
        customer: savedOrder.customer,
        amount: savedOrder.totalAmount,
        method: paymentMethod,
        status: "Belum Bayar",
        paidAt: null,
        referenceNumber: "-",
        externalId: null,
        checkoutUrl: null,
        createdAt: nowIso,
      };
      await tx.create("payments", newPayment);

      await db.writeAuditLog(
        {
          actorId: req.user?.id || null,
          action: "ORDER_CREATED",
          entityType: "order",
          entityId: savedOrder.id,
          metadata: { totalAmount: savedOrder.totalAmount, weighingMethod },
        },
        tx.conn
      );

      return savedOrder;
    });

    return successResponse(
      res,
      serializeOrder(createdOrder),
      "Pesanan baru berhasil dibuat",
      201
    );
  } catch (err) {
    next(err);
  }
};

export const updateOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await db.withTransaction(async (tx) => {
      const order = await tx.findById("orders", id);

      if (!order) {
        return { error: errorResponse(res, `Pesanan dengan ID "${id}" tidak ditemukan`, 404) };
      }

      const body = req.body || {};
      const updates = {};
      if (body.customer !== undefined) updates.customer = String(body.customer).trim();
      if (body.phone !== undefined) updates.phone = String(body.phone).trim();
      if (body.service !== undefined) {
        updates.service = String(body.service).trim();
        updates.service_name = updates.service;
      }
      if (body.status !== undefined) {
        updates.status = normalizeOrderStatus(body.status);
      }
      if (body.notes !== undefined) updates.notes = String(body.notes).trim();

      if (
        body.weight != null ||
        body.quantity != null ||
        body.pricePerKg != null ||
        body.price_per_unit != null
      ) {
        const weight =
          body.weight != null || body.quantity != null
            ? parseFloat(body.weight ?? body.quantity)
            : Number(order.weight ?? order.quantity ?? 1);
        const price =
          body.pricePerKg != null || body.price_per_unit != null
            ? parseFloat(body.pricePerKg ?? body.price_per_unit)
            : Number(order.pricePerKg ?? order.price_per_unit ?? 0);

        if (Number.isNaN(weight) || weight <= 0) {
          return { error: errorResponse(res, "Berat cucian harus lebih besar dari 0", 400) };
        }
        if (Number.isNaN(price) || price <= 0) {
          return { error: errorResponse(res, "Tarif per satuan harus lebih besar dari 0", 400) };
        }

        const subtotal = Math.round(weight * price);
        const discount = Number(order.discountAmount || 0);
        const totalAmount = Math.max(0, subtotal - discount);

        updates.weight = weight;
        updates.quantity = weight;
        updates.pricePerKg = price;
        updates.price_per_unit = price;
        updates.subtotal = subtotal;
        updates.totalAmount = totalAmount;
        updates.total_price = totalAmount;

        // Sinkronkan tagihan pembayaran yang belum lunas secara atomik
        const relatedPayment = await tx.findOne(
          "payments",
          (p) => p.orderId === order.id && p.status !== "Lunas"
        );
        if (relatedPayment) {
          await tx.update("payments", relatedPayment.id, { amount: totalAmount });
        }
      }

      const updated = await tx.update("orders", order.id, updates);
      await db.writeAuditLog(
        {
          actorId: req.user?.id || null,
          action: "ORDER_UPDATED",
          entityType: "order",
          entityId: order.id,
          metadata: updates,
        },
        tx.conn
      );
      return { updated };
    });

    if (result.error) return result.error;
    return successResponse(res, serializeOrder(result.updated), "Data pesanan berhasil diperbarui");
  } catch (err) {
    next(err);
  }
};

export const updateOrderStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      status,
      order_status,
      last_status_message,
      driver_name,
      driver_phone,
      driver_vehicle,
      driver_lat,
      driver_lng,
      estimated_delivery,
    } = req.body || {};

    const rawStatus = status || order_status;
    if (!rawStatus) {
      return errorResponse(res, "Status baru harus disertakan", 400);
    }

    const updated = await db.withTransaction(async (tx) => {
      const order = await tx.findById("orders", id);
      if (!order) return null;

      const canonicalStatus = normalizeOrderStatus(rawStatus);
      const stepMeta = getOrderStepMeta(canonicalStatus);

      const nextTracking = {
        ...(order.tracking || {}),
        ...(driver_name !== undefined ? { driver_name } : {}),
        ...(driver_phone !== undefined ? { driver_phone } : {}),
        ...(driver_vehicle !== undefined ? { driver_vehicle } : {}),
        ...(driver_lat !== undefined ? { driver_lat: Number(driver_lat) } : {}),
        ...(driver_lng !== undefined ? { driver_lng: Number(driver_lng) } : {}),
        ...(estimated_delivery !== undefined ? { estimated_delivery } : {}),
        last_status_message: last_status_message || `Status pesanan: ${stepMeta.currentStep}`,
      };

      const nextOrder = await tx.update("orders", order.id, {
        status: canonicalStatus,
        tracking: nextTracking,
      });

      await tx.create("notifications", {
        id: `notif-${Date.now().toString(36)}`,
        orderId: order.id,
        userId: order.userId || null,
        title: `Update Pesanan #${order.id}`,
        message: `Pesanan Anda kini berstatus: ${canonicalStatus}.`,
        recipient: `${order.customer} (${order.phone})`,
        channel: "In-App",
        status: "Terkirim",
        createdAt: new Date().toISOString(),
      });

      return { nextOrder, canonicalStatus };
    });

    if (!updated) {
      return errorResponse(res, `Pesanan dengan ID "${id}" tidak ditemukan`, 404);
    }

    return successResponse(
      res,
      serializeOrder(updated.nextOrder),
      `Status pesanan berhasil diubah menjadi "${updated.canonicalStatus}"`
    );
  } catch (err) {
    next(err);
  }
};

export const deleteOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await db.withTransaction(async (tx) => {
      const order = await tx.findById("orders", id);
      if (!order) {
        return { status: 404, message: `Pesanan dengan ID "${id}" tidak ditemukan` };
      }

      const linkedPayments = await tx.findAll("payments", (p) => p.orderId === order.id);
      if (linkedPayments.some((p) => p.status === "Lunas")) {
        return {
          status: 409,
          message: `Pesanan "${order.id}" memiliki pembayaran Lunas dan tidak dapat dihapus`,
        };
      }

      for (const pay of linkedPayments) {
        await tx.delete("payments", pay.id);
      }

      await tx.delete("orders", order.id);
      await db.writeAuditLog(
        {
          actorId: req.user?.id || null,
          action: "ORDER_DELETED",
          entityType: "order",
          entityId: order.id,
        },
        tx.conn
      );
      return { status: 200, orderId: order.id };
    });

    if (result.status !== 200) {
      return errorResponse(res, result.message, result.status);
    }
    return successResponse(res, null, `Pesanan "${result.orderId}" berhasil dihapus`);
  } catch (err) {
    next(err);
  }
};
