import { errorResponse } from "../utils/response.js";

/**
 * Validator Middleware untuk Pesanan (Order)
 * Mendukung payload dari Web Admin maupun Mobile Client.
 */

export const validateCreateOrder = (req, res, next) => {
  const body = req.body || {};
  const isMobilePayload =
    body.service_id !== undefined ||
    body.service_name !== undefined ||
    body.weighing_method !== undefined ||
    body.category_type !== undefined;

  if (isMobilePayload) {
    const errors = {};
    if (!body.service_id && !body.service_name && !body.service) {
      errors.service_id = "Layanan laundry wajib dipilih";
    }
    const isStoreWeighing = body.weighing_method === "store";
    if (!isStoreWeighing && body.quantity != null) {
      const qty = Number(body.quantity);
      if (!Number.isFinite(qty) || qty <= 0 || qty > 500) {
        errors.quantity = "Jumlah/berat cucian harus lebih dari 0 dan maksimal 500";
      }
    }
    if (Object.keys(errors).length > 0) {
      const firstErrorMessage = Object.values(errors)[0];
      return errorResponse(res, firstErrorMessage, 400, errors, Object.keys(errors)[0]);
    }
    return next();
  }

  // Validasi format Web Admin
  const { customer, phone, service, weight, pricePerKg, weighing_method } = body;
  const errors = {};

  if (!customer || !String(customer).trim()) {
    errors.customer = "Nama pelanggan wajib diisi";
  } else {
    const trimmedCustomer = String(customer).trim();
    if (/[0-9]/.test(trimmedCustomer)) {
      errors.customer = "Nama pelanggan wajib huruf (angka ditolak)";
    } else if (!/^[a-zA-Z\s'.\-]+$/.test(trimmedCustomer)) {
      errors.customer = "Nama pelanggan hanya boleh berisi huruf dan tanda baca nama";
    }
  }

  if (!phone || !String(phone).trim()) {
    errors.phone = "Nomor telepon wajib diisi";
  } else {
    const phoneStr = String(phone).trim();
    if (/[a-zA-Z]/.test(phoneStr)) {
      errors.phone = "Nomor telepon hanya boleh berisi angka (huruf ditolak)";
    } else if (
      !/^[0-9+\s\-]+$/.test(phoneStr) ||
      !/^[0-9]+$/.test(phoneStr.replace(/[\s\-+]/g, ""))
    ) {
      errors.phone = "Nomor telepon hanya boleh berisi format angka yang valid";
    }
  }

  if (!service || !String(service).trim()) {
    errors.service = "Jenis layanan wajib diisi";
  }

  if (weighing_method !== "store") {
    if (weight == null || weight === "") {
      errors.weight = "Berat cucian wajib diisi";
    } else {
      const parsedWeight = parseFloat(weight);
      if (isNaN(parsedWeight) || parsedWeight < 1) {
        errors.weight = "Berat cucian minimal 1 kg (berat di bawah 1 tidak diperbolehkan)";
      }
    }
  }

  if (pricePerKg == null || pricePerKg === "") {
    errors.pricePerKg = "Tarif per kg wajib diisi";
  } else {
    const parsedPrice = parseFloat(pricePerKg);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      errors.pricePerKg = "Tarif per kg harus lebih besar dari 0";
    }
  }

  if (Object.keys(errors).length > 0) {
    const firstErrorMessage = Object.values(errors)[0];
    return errorResponse(res, firstErrorMessage, 400, errors, Object.keys(errors)[0]);
  }

  next();
};

export const validateUpdateOrder = (req, res, next) => {
  const { customer, phone, service, weight, quantity, pricePerKg, price_per_unit } = req.body || {};
  const errors = {};

  if (customer !== undefined) {
    const trimmedCustomer = String(customer).trim();
    if (!trimmedCustomer) {
      errors.customer = "Nama pelanggan tidak boleh kosong";
    } else if (/[0-9]/.test(trimmedCustomer)) {
      errors.customer = "Nama pelanggan wajib huruf (angka ditolak)";
    } else if (!/^[a-zA-Z\s'.\-]+$/.test(trimmedCustomer)) {
      errors.customer = "Nama pelanggan hanya boleh berisi huruf dan tanda baca nama";
    }
  }

  if (phone !== undefined) {
    const phoneStr = String(phone).trim();
    if (!phoneStr) {
      errors.phone = "Nomor telepon tidak boleh kosong";
    } else if (/[a-zA-Z]/.test(phoneStr)) {
      errors.phone = "Nomor telepon hanya boleh berisi angka (huruf ditolak)";
    } else if (
      !/^[0-9+\s\-]+$/.test(phoneStr) ||
      !/^[0-9]+$/.test(phoneStr.replace(/[\s\-+]/g, ""))
    ) {
      errors.phone = "Nomor telepon hanya boleh berisi format angka yang valid";
    }
  }

  if (service !== undefined && !String(service).trim()) {
    errors.service = "Jenis layanan tidak boleh kosong";
  }

  const weightVal = weight !== undefined ? weight : quantity;
  if (weightVal !== undefined) {
    const parsedWeight = parseFloat(weightVal);
    if (isNaN(parsedWeight) || parsedWeight < 0.1) {
      errors.weight = "Berat/jumlah cucian minimal 0.1";
    }
  }

  const priceVal = pricePerKg !== undefined ? pricePerKg : price_per_unit;
  if (priceVal !== undefined) {
    const parsedPrice = parseFloat(priceVal);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      errors.pricePerKg = "Tarif harus lebih besar dari 0";
    }
  }

  if (Object.keys(errors).length > 0) {
    const firstErrorMessage = Object.values(errors)[0];
    return errorResponse(res, firstErrorMessage, 400, errors, Object.keys(errors)[0]);
  }

  next();
};
