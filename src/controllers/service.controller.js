import { db } from "../models/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

export const getServices = async (req, res, next) => {
  try {
    const { category, search, activeOnly } = req.query;

    let services = await db.findAll("services");

    if (category && category !== "Semua") {
      services = services.filter((s) => s.category.toLowerCase() === category.toLowerCase());
    }

    if (activeOnly === "true") {
      services = services.filter((s) => s.isActive);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      services = services.filter(
        (s) => s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
      );
    }

    return successResponse(res, services, "Daftar layanan berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const getServiceStats = async (req, res, next) => {
  try {
    const [services, orders] = await Promise.all([
      db.findAll("services"),
      db.findAll("orders"),
    ]);
    const activeServices = services.filter((s) => s.isActive);
    const categories = [...new Set(services.map((s) => s.category))];

    const kiloanServices = services.filter((s) => s.category.toLowerCase() === "kiloan");
    const avgKiloanPrice = kiloanServices.length
      ? Math.round(kiloanServices.reduce((sum, s) => sum + s.price, 0) / kiloanServices.length)
      : 0;

    const counts = new Map();
    for (const o of orders) {
      const name = o.service || o.service_name;
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    }
    const topEntry = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];

    const stats = {
      totalActiveServices: {
        value: `${activeServices.length} Layanan`,
        note: `Dari ${services.length} layanan terdaftar`,
      },
      categoriesCount: {
        value: `${categories.length} Kategori`,
        note: categories.join(", ") || "-",
      },
      avgKiloanPrice: {
        value: `Rp ${avgKiloanPrice.toLocaleString("id-ID")}/kg`,
        note: "Rata-rata tarif kategori Kiloan",
      },
      bestSellerService: {
        value: topEntry ? topEntry[0] : "Belum ada",
        note: topEntry
          ? `${topEntry[1]} order tercatat`
          : "Menunggu pesanan pelanggan",
      },
    };

    return successResponse(res, stats, "Statistik layanan & harga berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const getServiceById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const service = await db.findById("services", id);

    if (!service) {
      return errorResponse(res, `Layanan dengan ID "${id}" tidak ditemukan`, 404);
    }

    return successResponse(res, service, "Detail layanan berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const createService = async (req, res, next) => {
  try {
    const { name, category, price, unit = "kg", estimatedHours = 24, description = "" } =
      req.body || {};

    if (!name || !category || price == null) {
      return errorResponse(res, "Nama layanan, kategori, dan harga wajib diisi", 400);
    }

    const parsedPrice = Number(price);
    const parsedHours = Number(estimatedHours);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      return errorResponse(res, "Harga layanan harus berupa angka >= 0", 400);
    }
    if (!Number.isFinite(parsedHours) || parsedHours < 1) {
      return errorResponse(res, "Estimasi durasi minimal 1 jam", 400);
    }

    const newService = {
      id: `srv-${Date.now().toString(36)}`,
      name: String(name).trim(),
      category: String(category).trim(),
      price: parsedPrice,
      unit: String(unit).trim() || "kg",
      estimatedHours: parsedHours,
      description: String(description || "").trim(),
      isActive: true,
      popular: false,
      createdAt: new Date().toISOString(),
    };

    await db.create("services", newService);

    return successResponse(res, newService, "Layanan baru berhasil ditambahkan", 201);
  } catch (err) {
    next(err);
  }
};

export const updateService = async (req, res, next) => {
  try {
    const { id } = req.params;
    const service = await db.findById("services", id);

    if (!service) {
      return errorResponse(res, `Layanan dengan ID "${id}" tidak ditemukan`, 404);
    }

    const body = req.body || {};
    const updates = {};
    if (body.name !== undefined) updates.name = String(body.name).trim();
    if (body.category !== undefined) updates.category = String(body.category).trim();
    if (body.unit !== undefined) updates.unit = String(body.unit).trim();
    if (body.description !== undefined) updates.description = String(body.description).trim();
    if (body.isActive !== undefined) updates.isActive = Boolean(body.isActive);
    if (body.popular !== undefined) updates.popular = Boolean(body.popular);
    if (body.price !== undefined) {
      const parsedPrice = Number(body.price);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        return errorResponse(res, "Harga layanan harus berupa angka >= 0", 400);
      }
      updates.price = parsedPrice;
    }
    if (body.estimatedHours !== undefined) {
      const parsedHours = Number(body.estimatedHours);
      if (!Number.isFinite(parsedHours) || parsedHours < 1) {
        return errorResponse(res, "Estimasi durasi minimal 1 jam", 400);
      }
      updates.estimatedHours = parsedHours;
    }

    const updated = await db.update("services", id, updates);

    return successResponse(res, updated, "Data layanan berhasil diperbarui");
  } catch (err) {
    next(err);
  }
};

export const deleteService = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await db.delete("services", id);

    if (!deleted) {
      return errorResponse(res, `Layanan dengan ID "${id}" tidak ditemukan`, 404);
    }

    return successResponse(res, null, `Layanan "${id}" berhasil dihapus`);
  } catch (err) {
    next(err);
  }
};

export const getCategories = async (req, res, next) => {
  try {
    const services = await db.findAll("services");
    const categories = ["Kiloan", "Satuan", "Express", "Khusus"];
    services.forEach((s) => {
      if (!categories.includes(s.category)) {
        categories.push(s.category);
      }
    });

    return successResponse(res, categories, "Daftar kategori layanan berhasil dimuat");
  } catch (err) {
    next(err);
  }
};
