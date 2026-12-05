import { db } from "../models/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

function serializePromo(p) {
  const discountLabel =
    p.discountType === "percentage"
      ? `Diskon ${p.discountValue}%`
      : `Potongan Rp ${Number(p.discountValue || 0).toLocaleString("id-ID")}`;

  return {
    ...p,
    promoTitle: p.promoTitle || p.title || discountLabel,
    promo_title: p.promoTitle || p.title || discountLabel,
    discount_type: p.discountType,
    discount_value: Number(p.discountValue || 0),
    min_order_amount: Number(p.minTransaction || 0),
    validity: p.validity || (p.validUntil ? `Berlaku s/d ${p.validUntil}` : "Syarat & Ketentuan Berlaku"),
  };
}

export const getPromos = (req, res, next) => {
  try {
    const { activeOnly, search } = req.query;

    let promos = db.findAll("promos");

    if (activeOnly === "true") {
      promos = promos.filter((p) => p.isActive);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      promos = promos.filter(
        (p) =>
          p.code.toLowerCase().includes(q) ||
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    return successResponse(
      res,
      promos.map(serializePromo),
      "Daftar promo & voucher berhasil dimuat"
    );
  } catch (err) {
    next(err);
  }
};

export const getPromoStats = (req, res, next) => {
  try {
    const promos = db.findAll("promos");
    const orders = db.findAll("orders");
    const activePromos = promos.filter((p) => p.isActive);
    const totalClaims = promos.reduce((sum, p) => sum + (Number(p.claimCount) || 0), 0);
    const totalSavings = orders.reduce((sum, o) => sum + (Number(o.discountAmount) || 0), 0);
    const topPromo =
      [...promos].sort((a, b) => (b.claimCount || 0) - (a.claimCount || 0))[0] || null;

    const stats = {
      totalActivePromos: {
        value: `${activePromos.length} Promo`,
        note: "Aktif di aplikasi & web",
      },
      totalClaims: {
        value: `${totalClaims.toLocaleString("id-ID")} x`,
        note: "Total klaim voucher",
      },
      estimatedCustomerSavings: {
        value: `Rp ${totalSavings.toLocaleString("id-ID")}`,
        note: "Total diskon pada pesanan",
      },
      mostUsedCoupon: {
        value: topPromo && (topPromo.claimCount || 0) > 0 ? topPromo.code : "-",
        note:
          topPromo && (topPromo.claimCount || 0) > 0
            ? `${topPromo.claimCount} x Digunakan`
            : "Belum ada klaim",
      },
    };

    return successResponse(res, stats, "Statistik promo berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const getPromoById = (req, res, next) => {
  try {
    const { id } = req.params;
    const promo = db.findById("promos", id);

    if (!promo) {
      return errorResponse(res, `Promo dengan ID "${id}" tidak ditemukan`, 404);
    }

    return successResponse(res, serializePromo(promo), "Detail promo berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const createPromo = (req, res, next) => {
  try {
    const {
      code,
      title,
      discountType = "percentage",
      discountValue,
      minTransaction = 0,
      maxDiscount = 0,
      validUntil,
      description = "",
    } = req.body || {};

    if (!code || !title || discountValue == null) {
      return errorResponse(res, "Kode kupon, judul promo, dan nilai diskon wajib diisi", 400);
    }

    const cleanCode = code.trim().toUpperCase();

    const existing = db.findOne("promos", (p) => p.code.toUpperCase() === cleanCode);
    if (existing) {
      return errorResponse(res, `Kode kupon "${cleanCode}" sudah digunakan`, 409);
    }

    const newPromo = {
      id: `prm-${Date.now().toString(36)}`,
      code: cleanCode,
      title: title.trim(),
      discountType,
      discountValue: Number(discountValue),
      minTransaction: Number(minTransaction),
      maxDiscount: Number(maxDiscount),
      validUntil: validUntil || "2026-12-31",
      claimCount: 0,
      isActive: true,
      description: description.trim(),
      createdAt: new Date().toISOString(),
    };

    db.create("promos", newPromo);

    return successResponse(res, serializePromo(newPromo), "Promo baru berhasil dibuat", 201);
  } catch (err) {
    next(err);
  }
};

export const updatePromo = (req, res, next) => {
  try {
    const { id } = req.params;
    const promo = db.findById("promos", id);

    if (!promo) {
      return errorResponse(res, `Promo dengan ID "${id}" tidak ditemukan`, 404);
    }

    const updated = db.update("promos", id, req.body);

    return successResponse(res, serializePromo(updated), "Data promo berhasil diperbarui");
  } catch (err) {
    next(err);
  }
};

export const deletePromo = (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = db.delete("promos", id);

    if (!deleted) {
      return errorResponse(res, `Promo dengan ID "${id}" tidak ditemukan`, 404);
    }

    return successResponse(res, null, `Promo "${id}" berhasil dihapus`);
  } catch (err) {
    next(err);
  }
};

export const validatePromo = (req, res, next) => {
  try {
    const { code, amount, order_amount } = req.body || {};

    if (!code || !String(code).trim()) {
      return errorResponse(res, "Kode promo wajib disertakan", 400, null, "code");
    }

    const promo = db.findOne(
      "promos",
      (p) => p.code.toUpperCase() === String(code).trim().toUpperCase() && p.isActive
    );

    if (!promo) {
      return errorResponse(
        res,
        `Kode promo '${code}' tidak valid atau sudah kedaluwarsa`,
        404,
        null,
        "code"
      );
    }

    const total = Number(amount ?? order_amount ?? 0);
    if (total > 0 && promo.minTransaction && total < promo.minTransaction) {
      return errorResponse(
        res,
        `Minimal transaksi untuk kupon ini adalah Rp ${promo.minTransaction.toLocaleString("id-ID")}`,
        400,
        null,
        "code"
      );
    }

    let discount = 0;
    if (total > 0) {
      if (promo.discountType === "percentage") {
        discount = (total * promo.discountValue) / 100;
        if (promo.maxDiscount && discount > promo.maxDiscount) {
          discount = promo.maxDiscount;
        }
      } else {
        discount = promo.discountValue;
      }
      discount = Math.min(discount, total);
    }

    return successResponse(
      res,
      {
        ...serializePromo(promo),
        promo: serializePromo(promo),
        discountAmount: discount,
        finalAmount: Math.max(0, total - discount),
      },
      `Voucher '${promo.code}' berhasil divalidasi`
    );
  } catch (err) {
    next(err);
  }
};

export const claimPromo = (req, res, next) => {
  try {
    const { code } = req.body || {};
    if (!code || !String(code).trim()) {
      return errorResponse(res, "Kode voucher wajib dimasukkan", 400, null, "code");
    }

    const cleanCode = String(code).trim().toUpperCase();
    const promo = db.findOne(
      "promos",
      (p) => p.code.toUpperCase() === cleanCode && p.isActive
    );
    if (!promo) {
      return errorResponse(
        res,
        "Kode promo tidak tersedia atau sudah kedaluwarsa",
        404,
        null,
        "code"
      );
    }

    const existingClaim = db.findOne(
      "promoClaims",
      (c) => String(c.userId) === String(req.user.id) && c.code === cleanCode
    );
    if (existingClaim) {
      return errorResponse(res, "Promo ini sudah pernah diklaim", 409, null, "code");
    }

    db.create("promoClaims", {
      id: `clm-${Date.now().toString(36)}`,
      userId: req.user.id,
      promoId: promo.id,
      code: cleanCode,
      claimedAt: new Date().toISOString(),
    });

    db.update("promos", promo.id, {
      claimCount: (Number(promo.claimCount) || 0) + 1,
    });

    return successResponse(
      res,
      serializePromo(promo),
      `Promo ${cleanCode} berhasil diklaim`,
      201
    );
  } catch (err) {
    next(err);
  }
};
