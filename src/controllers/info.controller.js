import { db } from "../models/db.js";
import { successResponse } from "../utils/response.js";

export const getOperationalHours = async (req, res, next) => {
  try {
    const rows = await db.findAll("operationalHours");
    return successResponse(
      res,
      {
        title: "Jam Operasional Laundry",
        subtitle: "Siap melayani cucian Anda setiap hari",
        default_schedule: "Setiap Hari: 06.00 - 21.00 WIB",
        schedule_list: rows,
      },
      "Jadwal jam operasional berhasil diambil"
    );
  } catch (err) {
    next(err);
  }
};

export const getHelpCenter = (req, res, next) => {
  try {
    return successResponse(
      res,
      {
        bot: {
          name: "CleanBOT Asisten 24/7",
          description: "Asisten virtual cerdas siap menjawab pertanyaan Anda 24 jam.",
          badge: "(Disarankan)",
        },
        admin: {
          name: "Hubungi Admin",
          phone: "+62 812 3456 7890",
          whatsapp: "https://wa.me/6281234567890",
          note: "(Slowrespon jika sibuk)",
        },
        outlet: {
          name: "SCA Smart Laundry Outlet Utama",
          address: "Jl. Bareng menuju IPK 4, Malang, Jawa Timur",
          operating_hours: "06.00 - 21.00 WIB",
        },
      },
      "Informasi pusat bantuan berhasil diambil"
    );
  } catch (err) {
    next(err);
  }
};
