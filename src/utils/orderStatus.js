/**
 * Standar alur status pesanan & pembayaran untuk sinkronisasi Web Admin & Mobile User.
 */

export const ORDER_STATUS_FLOW = [
  "Pending",
  "Diterima",
  "Dicuci",
  "Disetrika",
  "Siap Diambil",
  "Diantar",
  "Selesai",
  "Dibatalkan",
];

const STATUS_ALIASES = {
  pending: "Pending",
  menunggu_penjemputan: "Pending",
  "menunggu penjemputan": "Pending",
  "menunggu penimbangan": "Pending",
  antrean: "Pending",
  konfirmasi: "Pending",
  diterima: "Diterima",
  dicuci: "Dicuci",
  sedang_dicuci: "Dicuci",
  "sedang cuci": "Dicuci",
  "sedang dicuci": "Dicuci",
  "proses cuci": "Dicuci",
  disetrika: "Disetrika",
  pengeringan: "Disetrika",
  "siap diambil": "Siap Diambil",
  siap_diambil: "Siap Diambil",
  diantar: "Diantar",
  sedang_diantar: "Diantar",
  "sedang diantar": "Diantar",
  pengantaran: "Diantar",
  antaran: "Diantar",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

const STATUS_STEP_META = {
  Pending: { stepIndex: 1, code: "pending", currentStep: "Menunggu Konfirmasi" },
  Diterima: { stepIndex: 2, code: "diterima", currentStep: "Pesanan Diterima" },
  Dicuci: { stepIndex: 3, code: "dicuci", currentStep: "Sedang Dicuci" },
  Disetrika: { stepIndex: 4, code: "disetrika", currentStep: "Pengeringan & Setrika" },
  "Siap Diambil": { stepIndex: 5, code: "siap_diambil", currentStep: "Siap Diambil" },
  Diantar: { stepIndex: 5, code: "diantar", currentStep: "Sedang Diantar" },
  Selesai: { stepIndex: 6, code: "selesai", currentStep: "Selesai" },
  Dibatalkan: { stepIndex: 0, code: "dibatalkan", currentStep: "Dibatalkan" },
};

export function normalizeOrderStatus(rawStatus, fallback = "Pending") {
  if (!rawStatus) return fallback;
  const key = String(rawStatus).trim().toLowerCase();
  return STATUS_ALIASES[key] || (ORDER_STATUS_FLOW.includes(rawStatus) ? rawStatus : fallback);
}

export function getOrderStepMeta(status) {
  const canonical = normalizeOrderStatus(status);
  return STATUS_STEP_META[canonical] || STATUS_STEP_META.Pending;
}

export function isOngoingOrderStatus(status) {
  const canonical = normalizeOrderStatus(status);
  return canonical !== "Selesai" && canonical !== "Dibatalkan";
}

export function buildTrackingSteps(status, categoryType = "pickup_outlet") {
  const meta = getOrderStepMeta(status);
  const stepIdx = meta.stepIndex;
  const step5Title = categoryType === "delivery" ? "Sedang Diantar" : "Siap Diambil";

  return [
    { step: 1, title: "Pending", completed: stepIdx >= 1, active: stepIdx === 1 },
    { step: 2, title: "Diterima", completed: stepIdx >= 2, active: stepIdx === 2 },
    { step: 3, title: "Dicuci", completed: stepIdx >= 3, active: stepIdx === 3 },
    { step: 4, title: "Disetrika", completed: stepIdx >= 4, active: stepIdx === 4 },
    { step: 5, title: step5Title, completed: stepIdx >= 5, active: stepIdx === 5 },
    { step: 6, title: "Selesai", completed: stepIdx >= 6, active: stepIdx === 6 },
  ];
}

export function normalizePaymentStatusLabel(raw) {
  const key = String(raw || "").trim().toLowerCase();
  if (["paid", "lunas", "settlement", "capture"].includes(key)) return "Lunas";
  if (["pending", "menunggu pembayaran", "menunggu konfirmasi"].includes(key)) {
    return "Menunggu Konfirmasi";
  }
  if (["failed", "gagal", "deny", "expire", "cancel"].includes(key)) return "Gagal";
  return "Belum Bayar";
}

export function toMobilePaymentStatus(label) {
  const norm = normalizePaymentStatusLabel(label);
  if (norm === "Lunas") return "paid";
  if (norm === "Menunggu Konfirmasi") return "pending";
  if (norm === "Gagal") return "failed";
  return "unpaid";
}
