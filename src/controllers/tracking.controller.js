import { db } from "../models/db.js";
import { successResponse, errorResponse } from "../utils/response.js";
import { isAdminRole } from "../middlewares/auth.middleware.js";
import {
  normalizeOrderStatus,
  getOrderStepMeta,
  buildTrackingSteps,
  toMobilePaymentStatus,
} from "../utils/orderStatus.js";

const DEFAULT_OUTLET = { lat: -7.9826, lng: 112.6308, name: "SCA Smart Laundry Outlet" };
const DEFAULT_DRIVER = { lat: -7.9735, lng: 112.6380, name: "Samuela (Kurir)" };
const DEFAULT_CUSTOMER = { lat: -7.9620, lng: 112.6450, name: "Lokasi Pengantaran" };

export const getTrackingByOrderCode = (req, res, next) => {
  try {
    const { orderCode } = req.params;
    const isAdmin = req.user && isAdminRole(req.user.role);

    let order = db.findById("orders", orderCode);
    if (order && req.user && !isAdmin && order.userId && String(order.userId) !== String(req.user.id)) {
      return errorResponse(res, "Anda tidak memiliki akses tracking untuk pesanan ini", 403);
    }

    // Jika parameter default / belum spesifik, ambil pesanan aktif terbaru milik user
    if (!order && req.user) {
      const userOrders = db.findAll("orders", (o) => String(o.userId) === String(req.user.id));
      order = userOrders[0] || null;
    }

    if (!order) {
      const steps = buildTrackingSteps("Dicuci", "delivery");
      return successResponse(
        res,
        {
          order_code: orderCode || "ORD-8921",
          order_status: "dicuci",
          status: "Dicuci",
          current_step: "Sedang Dicuci",
          step_index: 3,
          driver_name: "Samuela",
          driver_phone: "+62 812 3456 7890",
          driver_vehicle: "Honda Vario - N 1234 AB",
          driver_lat: DEFAULT_DRIVER.lat,
          driver_lng: DEFAULT_DRIVER.lng,
          outlet_lat: DEFAULT_OUTLET.lat,
          outlet_lng: DEFAULT_OUTLET.lng,
          customer_lat: DEFAULT_CUSTOMER.lat,
          customer_lng: DEFAULT_CUSTOMER.lng,
          route_points: [
            { lat: DEFAULT_OUTLET.lat, lng: DEFAULT_OUTLET.lng },
            { lat: -7.978, lng: 112.634 },
            { lat: DEFAULT_DRIVER.lat, lng: DEFAULT_DRIVER.lng },
            { lat: -7.9675, lng: 112.641 },
            { lat: DEFAULT_CUSTOMER.lat, lng: DEFAULT_CUSTOMER.lng },
          ],
          estimated_delivery: "15 Menit lagi",
          last_status_message: "Pesanan sedang dalam proses.",
          steps,
        },
        "Data tracking berhasil diambil"
      );
    }

    const canonicalStatus = normalizeOrderStatus(order.status);
    const meta = getOrderStepMeta(canonicalStatus);
    const tracking = order.tracking || {};
    const driverLat = Number(tracking.driver_lat ?? DEFAULT_DRIVER.lat);
    const driverLng = Number(tracking.driver_lng ?? DEFAULT_DRIVER.lng);

    const owner = order.userId ? db.findById("users", order.userId) : null;
    const customerLat = Number(owner?.latitude ?? DEFAULT_CUSTOMER.lat);
    const customerLng = Number(owner?.longitude ?? DEFAULT_CUSTOMER.lng);

    return successResponse(
      res,
      {
        order_id: order.id,
        order_code: order.order_code || order.id,
        service_name: order.service || order.service_name,
        quantity: order.weight ?? order.quantity,
        unit: order.unit || "kg",
        status: canonicalStatus,
        order_status: meta.code,
        payment_status: toMobilePaymentStatus(order.paymentStatus),
        pickup_date: order.pickup_date,
        pickup_time: order.pickup_time,
        delivery_address: order.delivery_address || owner?.address || null,
        current_step: meta.currentStep,
        step_index: meta.stepIndex,
        driver_name: tracking.driver_name || "Samuela",
        driver_phone: tracking.driver_phone || "+62 812 3456 7890",
        driver_vehicle: tracking.driver_vehicle || "Honda Vario - N 1234 AB",
        driver_lat: driverLat,
        driver_lng: driverLng,
        outlet_lat: DEFAULT_OUTLET.lat,
        outlet_lng: DEFAULT_OUTLET.lng,
        customer_lat: customerLat,
        customer_lng: customerLng,
        route_points: [
          { lat: DEFAULT_OUTLET.lat, lng: DEFAULT_OUTLET.lng },
          { lat: -7.978, lng: 112.634 },
          { lat: driverLat, lng: driverLng },
          { lat: -7.9675, lng: 112.641 },
          { lat: customerLat, lng: customerLng },
        ],
        estimated_delivery: tracking.estimated_delivery || "15 Menit lagi",
        last_status_message: tracking.last_status_message || meta.currentStep,
        steps: buildTrackingSteps(canonicalStatus, order.category_type),
      },
      "Data tracking berhasil diambil"
    );
  } catch (err) {
    next(err);
  }
};

export const updateDriverLocation = (req, res, next) => {
  try {
    const { orderCode } = req.params;
    const { driver_lat, driver_lng, estimated_delivery, driver_name, driver_phone } = req.body || {};
    const order = db.findById("orders", orderCode);
    if (!order) {
      return errorResponse(res, `Pesanan "${orderCode}" tidak ditemukan`, 404);
    }

    const updatedTracking = {
      ...(order.tracking || {}),
      ...(driver_lat != null ? { driver_lat: Number(driver_lat) } : {}),
      ...(driver_lng != null ? { driver_lng: Number(driver_lng) } : {}),
      ...(estimated_delivery !== undefined ? { estimated_delivery } : {}),
      ...(driver_name !== undefined ? { driver_name } : {}),
      ...(driver_phone !== undefined ? { driver_phone } : {}),
    };

    db.update("orders", order.id, { tracking: updatedTracking });

    return successResponse(res, updatedTracking, "Lokasi kurir berhasil diperbarui");
  } catch (err) {
    next(err);
  }
};
