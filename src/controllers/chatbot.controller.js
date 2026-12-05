import { db } from "../models/db.js";
import { successResponse, errorResponse } from "../utils/response.js";
import { serializeOrder } from "./order.controller.js";

function formatRupiah(num) {
  return "Rp " + Number(num || 0).toLocaleString("id-ID");
}

function extractOrderCode(text) {
  const match = String(text || "").match(/([#]?(?:ORD|SCA|SL)[-]?\d{3,})/i);
  return match ? match[1].replace("#", "").toUpperCase() : null;
}

export const handleChatMessage = async (req, res, next) => {
  try {
    const { message } = req.body || {};
    const userId = req.user?.id;

    if (!message || !String(message).trim()) {
      return errorResponse(res, "Pesan tidak boleh kosong", 400);
    }

    const rawMsg = String(message).trim();
    const cleanMsg = rawMsg.toLowerCase();

    let replyText = "";
    let showOrder = false;
    let orderData = null;
    let quickReplies = [];

    const isOrderStatus =
      cleanMsg.includes("status") ||
      cleanMsg.includes("pesanan") ||
      cleanMsg.includes("cucian") ||
      cleanMsg.includes("lacak") ||
      cleanMsg.includes("order");
    const isPromo =
      cleanMsg.includes("promo") ||
      cleanMsg.includes("diskon") ||
      cleanMsg.includes("voucher") ||
      cleanMsg.includes("kode");
    const isHours =
      cleanMsg.includes("jam") ||
      cleanMsg.includes("buka") ||
      cleanMsg.includes("tutup") ||
      cleanMsg.includes("operasional") ||
      cleanMsg.includes("jadwal");
    const isService =
      cleanMsg.includes("harga") ||
      cleanMsg.includes("tarif") ||
      cleanMsg.includes("biaya") ||
      cleanMsg.includes("layanan") ||
      cleanMsg.includes("cuci");
    const isAdmin =
      cleanMsg.includes("admin") ||
      cleanMsg.includes("hubungi") ||
      cleanMsg.includes("kontak") ||
      cleanMsg.includes("whatsapp");
    const isGreeting = /^(selamat|halo|hai|hi|hello|pagi|siang|sore|malam)/.test(cleanMsg);

    if (isGreeting) {
      const user = userId ? await db.findById("users", userId) : null;
      const firstName = user?.name ? `, ${user.name.split(" ")[0]}` : "";
      replyText = `Halo${firstName}! 👋 Selamat datang di SCA Smart Laundry.\n\nSaya CleanBOT, siap membantu Anda seputar:\n• 📦 Status pesanan laundry\n• 🧺 Info layanan & harga\n• 🏷️ Promo & voucher\n• ⏰ Jam operasional`;
      quickReplies = ["Cek Status Pesanan", "Informasi Layanan", "Promo Terbaru", "Hubungi Admin"];
    } else if (isOrderStatus) {
      const code = extractOrderCode(rawMsg);
      const userOrders = (
        await db.findAll("orders", (o) => String(o.userId) === String(userId))
      ).map(serializeOrder);

      const target = code
        ? userOrders.find((o) => o.order_code.toUpperCase() === code)
        : userOrders[0];

      if (target) {
        showOrder = true;
        orderData = target;
        replyText = `📦 Pesanan *${target.order_code}* (${target.service_name})\nStatus saat ini: *${target.statusLabel}*\nPembayaran: *${target.paymentStatus}*`;
        quickReplies = ["Lacak Kurir", "Hubungi Admin"];
      } else {
        replyText = code
          ? `❌ Pesanan dengan kode *${code}* tidak ditemukan pada akun Anda.`
          : "Saat ini belum ada pesanan pada akun Anda. Yuk buat pesanan melalui menu *Pesan Laundry*!";
        quickReplies = ["Informasi Layanan", "Promo Terbaru"];
      }
    } else if (isPromo) {
      const promos = await db.findAll("promos", (p) => p.isActive);
      if (promos.length) {
        const lines = promos.map(
          (p) =>
            `🏷️ *${p.code}* – ${p.title} (${
              p.discountType === "percentage" ? `${p.discountValue}%` : formatRupiah(p.discountValue)
            })`
        );
        replyText = `Berikut promo aktif SCA Smart Laundry:\n\n${lines.join("\n")}`;
      } else {
        replyText = "Saat ini belum ada promo aktif.";
      }
      quickReplies = ["Informasi Layanan", "Cek Status Pesanan"];
    } else if (isHours) {
      const hours = await db.findAll("operationalHours");
      const first = hours[0];
      replyText = first
        ? `⏰ *Jam Operasional SCA Smart Laundry*\nBuka Setiap Hari: ${first.open_time} – ${first.close_time} WIB`
        : "SCA Smart Laundry buka setiap hari pukul 06.00 – 21.00 WIB.";
      quickReplies = ["Informasi Layanan", "Cek Status Pesanan"];
    } else if (isService) {
      const services = await db.findAll("services", (s) => s.isActive);
      const lines = services.map((s) => `🧺 *${s.name}* – ${formatRupiah(s.price)}/${s.unit}`);
      replyText = `Daftar layanan & tarif SCA Smart Laundry:\n\n${lines.join("\n")}`;
      quickReplies = ["Promo Terbaru", "Cek Status Pesanan"];
    } else if (isAdmin) {
      replyText =
        "📞 *Hubungi Admin SCA Smart Laundry*\nWhatsApp: +62 812 3456 7890\nJam Layanan: 06.00 – 21.00 WIB";
      quickReplies = ["Cek Status Pesanan", "Informasi Layanan"];
    } else {
      replyText =
        'Maaf, CleanBOT belum memahami pertanyaan tersebut.\n\nCoba ketik: "status pesanan", "info layanan", "promo", atau "jam operasional".';
      quickReplies = ["Cek Status Pesanan", "Informasi Layanan", "Promo Terbaru", "Hubungi Admin"];
    }

    const nowIso = new Date().toISOString();
    if (userId) {
      await db.create("chatMessages", {
        id: `chat-${Date.now()}-u`,
        userId,
        sender: "user",
        message: rawMsg,
        has_order_widget: false,
        created_at: nowIso,
      });
      await db.create("chatMessages", {
        id: `chat-${Date.now()}-b`,
        userId,
        sender: "bot",
        message: replyText,
        has_order_widget: showOrder,
        created_at: nowIso,
      });
    }

    return successResponse(
      res,
      {
        sender: "bot",
        message: replyText,
        showOrder,
        order: orderData,
        quickReplies,
        timestamp: nowIso,
      },
      "Pesan berhasil diproses"
    );
  } catch (err) {
    next(err);
  }
};

export const getChatHistory = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const messages = (
      await db.findAll("chatMessages", (m) => String(m.userId) === String(userId))
    ).slice(-100);

    return successResponse(res, messages, "Riwayat percakapan chatbot berhasil diambil");
  } catch (err) {
    next(err);
  }
};
