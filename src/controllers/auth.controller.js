import bcrypt from "bcryptjs";
import crypto from "crypto";
import { db } from "../models/db.js";
import { config } from "../config/env.js";
import { generateToken, verifyToken } from "../utils/jwt.js";
import { successResponse, errorResponse } from "../utils/response.js";
import {
  normalizeRole,
  isAdminRole,
  SESSION_COOKIE_NAME,
} from "../middlewares/auth.middleware.js";

function attachSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.nodeEnv === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

function buildSafeUser(user) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role || "USER",
    normalizedRole: normalizeRole(user.role),
    phone: user.phone || "",
    branch: user.branch || "Outlet Pusat",
    avatar: user.avatar || user.avatar_url || "/logo.png",
    avatar_url: user.avatar_url || null,
    province: user.province || "Jawa Timur",
    city: user.city || "Kota Malang",
    address: user.address || "",
    address_detail: user.address_detail || "",
    latitude: user.latitude ?? -7.9826,
    longitude: user.longitude ?? 112.6308,
    language: user.language || "Indonesia (INA)",
    notification_settings: user.notification_settings || {},
    createdAt: user.createdAt,
  };
}

export const login = async (req, res, next) => {
  try {
    const { identifier, username, email, loginInput, password } = req.body || {};
    const userKey = String(loginInput || identifier || username || email || "").trim();

    if (!userKey) {
      return errorResponse(res, "Email/Username wajib diisi", 400, null, "identifier");
    }
    if (!password) {
      return errorResponse(res, "Password wajib diisi", 400, null, "password");
    }

    const user = await db.findOne("users", (u) => {
      const matchEmail = u.email && u.email.toLowerCase() === userKey.toLowerCase();
      const matchUsername = u.username && u.username.toLowerCase() === userKey.toLowerCase();
      return matchEmail || matchUsername;
    });

    if (!user) {
      return errorResponse(
        res,
        "Kredensial tidak valid. Akun tidak ditemukan.",
        401,
        null,
        "identifier"
      );
    }

    const isMatch = await bcrypt.compare(String(password), user.passwordHash || "");
    if (!isMatch) {
      return errorResponse(
        res,
        "Password salah. Silakan coba kembali.",
        401,
        null,
        "password"
      );
    }

    const token = generateToken({
      id: user.id,
      username: user.username,
      email: user.email,
      role: normalizeRole(user.role),
      rawRole: user.role,
    });

    attachSessionCookie(res, token);
    return successResponse(res, { token, user: buildSafeUser(user) }, "Login berhasil");
  } catch (err) {
    next(err);
  }
};

export const register = async (req, res, next) => {
  try {
    const {
      name,
      email,
      username,
      password,
      confirm_password,
      phone,
      province,
      city,
      address,
      address_detail,
      role,
    } = req.body || {};

    if (!name || !String(name).trim()) {
      return errorResponse(res, "Nama lengkap wajib diisi", 400, null, "name");
    }
    if (String(name).trim().length < 3) {
      return errorResponse(res, "Nama minimal 3 karakter", 400, null, "name");
    }
    if (!email || !String(email).trim()) {
      return errorResponse(res, "Email wajib diisi", 400, null, "email");
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return errorResponse(
        res,
        "Format email tidak valid (contoh: user@gmail.com)",
        400,
        null,
        "email"
      );
    }
    if (!password) {
      return errorResponse(res, "Password wajib diisi", 400, null, "password");
    }
    if (String(password).length < 6) {
      return errorResponse(res, "Password minimal 6 karakter", 400, null, "password");
    }
    if (confirm_password !== undefined && password !== confirm_password) {
      return errorResponse(
        res,
        "Konfirmasi password tidak cocok dengan password",
        400,
        null,
        "confirm_password"
      );
    }

    const baseUsername =
      (username && String(username).trim()) ||
      cleanEmail.split("@")[0] ||
      String(name).trim().toLowerCase().replace(/\s+/g, "");

    const existingEmail = await db.findOne(
      "users",
      (u) => u.email && u.email.toLowerCase() === cleanEmail
    );
    if (existingEmail) {
      return errorResponse(
        res,
        `Email '${cleanEmail}' sudah terdaftar`,
        409,
        null,
        "email"
      );
    }

    let finalUsername = baseUsername;
    const existingUsername = await db.findOne(
      "users",
      (u) => u.username && u.username.toLowerCase() === finalUsername.toLowerCase()
    );
    if (existingUsername) {
      if (username && String(username).trim()) {
        return errorResponse(
          res,
          `Username '${finalUsername}' sudah terdaftar`,
          409,
          null,
          "username"
        );
      }
      finalUsername = `${baseUsername}_${crypto.randomBytes(2).toString("hex")}`;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(String(password), salt);

    // Registrasi publik selalu mendapat role USER (customer); hanya ADMIN yang dapat menetapkan role admin
    const assignedRole =
      req.user && isAdminRole(req.user.role) && role ? role : "USER";

    const newUser = {
      id: `usr-${Date.now().toString(36)}`,
      name: String(name).trim(),
      email: cleanEmail,
      username: finalUsername,
      passwordHash,
      role: assignedRole,
      phone: String(phone || "").trim(),
      branch: assignedRole === "USER" ? "Pelanggan Mobile" : "Outlet Utama",
      avatar: "/logo.png",
      avatar_url: null,
      province: province || "Jawa Timur",
      city: city || "Kota Malang",
      address: String(address || "").trim(),
      address_detail: String(address_detail || "").trim(),
      latitude: -7.9826,
      longitude: 112.6308,
      language: "Indonesia (INA)",
      notification_settings: {
        "Notifikasi Umum": true,
        Suara: false,
        Getar: true,
        "Pembaruan Aplikasi": true,
        "Pengingat Tagihan": true,
        Promosi: true,
        "Diskon Tersedia": true,
        "Permintaan Pembayaran": true,
        "Layanan Baru Tersedia": true,
        "Tips Baru Tersedia": true,
      },
      createdAt: new Date().toISOString(),
    };

    await db.create("users", newUser);

    const token = generateToken({
      id: newUser.id,
      username: newUser.username,
      email: newUser.email,
      role: normalizeRole(newUser.role),
      rawRole: newUser.role,
    });

    attachSessionCookie(res, token);
    return successResponse(
      res,
      { token, user: buildSafeUser(newUser) },
      "Pendaftaran berhasil",
      201
    );
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req, res, next) => {
  try {
    const user = await db.findById("users", req.user.id);
    if (!user) {
      return errorResponse(res, "Pengguna tidak ditemukan", 404);
    }
    return successResponse(res, buildSafeUser(user), "Data profil pengguna berhasil dimuat");
  } catch (err) {
    next(err);
  }
};

export const updateMyProfile = async (req, res, next) => {
  try {
    const user = await db.findById("users", req.user.id);
    if (!user) {
      return errorResponse(res, "Pengguna tidak ditemukan", 404);
    }

    const {
      name,
      username,
      email,
      avatar_url,
      phone,
      province,
      city,
      address,
      address_detail,
      latitude,
      longitude,
      language,
      branch,
    } = req.body || {};

    if (name !== undefined && name !== null) {
      if (!String(name).trim() || String(name).trim().length < 3) {
        return errorResponse(res, "Nama minimal 3 karakter", 400, null, "name");
      }
    }

    let cleanEmail = null;
    if (email !== undefined && email !== null && String(email).trim() !== "") {
      cleanEmail = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return errorResponse(res, "Format email tidak valid", 400, null, "email");
      }
      const dupEmail = await db.findOne(
        "users",
        (u) => u.id !== user.id && u.email && u.email.toLowerCase() === cleanEmail
      );
      if (dupEmail) {
        return errorResponse(
          res,
          "Email sudah digunakan oleh pengguna lain",
          409,
          null,
          "email"
        );
      }
    }

    let cleanUsername = null;
    if (username !== undefined && username !== null && String(username).trim() !== "") {
      cleanUsername = String(username).trim();
      if (cleanUsername.length < 3 || !/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
        return errorResponse(
          res,
          "Username minimal 3 karakter (huruf, angka, underscore)",
          400,
          null,
          "username"
        );
      }
      const dupUsername = await db.findOne(
        "users",
        (u) =>
          u.id !== user.id &&
          u.username &&
          u.username.toLowerCase() === cleanUsername.toLowerCase()
      );
      if (dupUsername) {
        return errorResponse(
          res,
          "Username sudah digunakan oleh pengguna lain",
          409,
          null,
          "username"
        );
      }
    }

    const updates = {};
    if (name !== undefined && name !== null) updates.name = String(name).trim();
    if (cleanUsername) updates.username = cleanUsername;
    if (cleanEmail) updates.email = cleanEmail;
    if (avatar_url !== undefined) updates.avatar_url = avatar_url;
    if (phone !== undefined && phone !== null) updates.phone = String(phone).trim();
    if (province !== undefined && province !== null) updates.province = String(province).trim();
    if (city !== undefined && city !== null) updates.city = String(city).trim();
    if (address !== undefined && address !== null) updates.address = String(address).trim();
    if (address_detail !== undefined && address_detail !== null) {
      updates.address_detail = String(address_detail).trim();
    }
    if (latitude !== undefined && latitude !== null) updates.latitude = Number(latitude);
    if (longitude !== undefined && longitude !== null) updates.longitude = Number(longitude);
    if (language !== undefined && language !== null) updates.language = String(language).trim();
    if (branch !== undefined && branch !== null) updates.branch = String(branch).trim();

    const updated = await db.update("users", user.id, updates);
    return successResponse(res, buildSafeUser(updated), "Profil berhasil diperbarui");
  } catch (err) {
    next(err);
  }
};

export const updateNotificationSettings = async (req, res, next) => {
  try {
    const user = await db.findById("users", req.user.id);
    if (!user) {
      return errorResponse(res, "Pengguna tidak ditemukan", 404);
    }

    const { notification_settings } = req.body || {};
    const nextSettings =
      notification_settings && typeof notification_settings === "object"
        ? notification_settings
        : {};

    const updated = await db.update("users", user.id, {
      notification_settings: nextSettings,
    });

    return successResponse(
      res,
      updated.notification_settings,
      "Pengaturan notifikasi berhasil diperbarui"
    );
  } catch (err) {
    next(err);
  }
};

export const forgotPassword = (req, res) => {
  const { email } = req.body || {};
  if (!email || !String(email).trim()) {
    return errorResponse(res, "Email wajib diisi", 400, null, "email");
  }
  return errorResponse(
    res,
    "Layanan email reset password belum dikonfigurasi pada server lokal. Hubungi admin untuk reset password.",
    503
  );
};

async function verifySocialToken(provider, tokenVal) {
  if (provider === "google") {
    // Try Google ID token verification first
    const tokenInfoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenVal)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (tokenInfoRes.ok) {
      const payload = await tokenInfoRes.json();
      const emailVerified =
        payload.email_verified === true || payload.email_verified === "true";
      if (
        payload.email &&
        emailVerified &&
        (!config.googleClientId || payload.aud === config.googleClientId)
      ) {
        return {
          email: String(payload.email).trim().toLowerCase(),
          name: String(payload.name || payload.email.split("@")[0]).trim(),
        };
      }
      return null;
    }

    // Fallback: Google OAuth2 access token verification via userinfo endpoint
    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenVal}` },
      signal: AbortSignal.timeout(5000),
    });
    if (userInfoRes.ok) {
      const payload = await userInfoRes.json();
      if (payload.email && payload.email_verified !== false) {
        return {
          email: String(payload.email).trim().toLowerCase(),
          name: String(payload.name || payload.email.split("@")[0]).trim(),
        };
      }
    }
    return null;
  }

  // Facebook Graph API verification
  const fbRes = await fetch(
    `https://graph.facebook.com/me?fields=id,name,email&access_token=${encodeURIComponent(tokenVal)}`,
    { signal: AbortSignal.timeout(5000) }
  );
  if (fbRes.ok) {
    const payload = await fbRes.json();
    if (payload.id && payload.email) {
      return {
        email: String(payload.email).trim().toLowerCase(),
        name: String(payload.name || payload.email.split("@")[0]).trim(),
      };
    }
  }
  return null;
}

export const socialLogin = async (req, res, next) => {
  try {
    const provider = req.path.includes("facebook") ? "facebook" : "google";
    const { google_token, facebook_token } = req.body || {};
    const tokenVal = String(
      (provider === "google" ? google_token : facebook_token) || ""
    ).trim();

    if (!tokenVal) {
      return errorResponse(res, `Token ${provider} wajib disertakan`, 400);
    }

    let verifiedProfile = null;
    try {
      verifiedProfile = await verifySocialToken(provider, tokenVal);
    } catch {
      return errorResponse(
        res,
        `Gagal memverifikasi token ${provider} dengan server penyedia OAuth`,
        502
      );
    }

    if (!verifiedProfile || !verifiedProfile.email) {
      return errorResponse(
        res,
        `Token ${provider} tidak valid, belum terverifikasi, atau telah kedaluwarsa`,
        401
      );
    }

    const cleanEmail = verifiedProfile.email;
    let user = await db.findOne(
      "users",
      (u) => u.email && u.email.toLowerCase() === cleanEmail
    );

    if (user && isAdminRole(user.role)) {
      return errorResponse(
        res,
        "Akun admin wajib login menggunakan username/email dan password",
        403
      );
    }

    if (!user) {
      const displayName = verifiedProfile.name || cleanEmail.split("@")[0] || "Pelanggan";
      const baseUsername =
        displayName.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24) || "user";
      const passwordHash = await bcrypt.hash(crypto.randomBytes(16).toString("hex"), 10);

      user = {
        id: `usr-${Date.now().toString(36)}`,
        name: displayName,
        username: `${baseUsername}_${crypto.randomBytes(2).toString("hex")}`,
        email: cleanEmail,
        passwordHash,
        role: "USER",
        phone: "",
        branch: "Pelanggan Mobile",
        avatar: "/logo.png",
        avatar_url: null,
        province: "Jawa Timur",
        city: "Kota Malang",
        address: "",
        address_detail: "",
        latitude: -7.9826,
        longitude: 112.6308,
        language: "Indonesia (INA)",
        notification_settings: {},
        auth_provider: provider,
        createdAt: new Date().toISOString(),
      };
      await db.create("users", user);
    }

    const token = generateToken({
      id: user.id,
      username: user.username,
      email: user.email,
      role: normalizeRole(user.role),
      rawRole: user.role,
    });

    attachSessionCookie(res, token);
    return successResponse(
      res,
      { token, user: buildSafeUser(user) },
      `Login ${provider} berhasil`
    );
  } catch (err) {
    next(err);
  }
};

export const logout = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const rawToken =
      (authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null) ||
      req.cookies?.[SESSION_COOKIE_NAME] ||
      null;
    if (rawToken) {
      const decoded = verifyToken(rawToken);
      if (decoded?.jti) {
        await db.revokeToken({
          jti: decoded.jti,
          userId: decoded.id || null,
          expiresAt: decoded.exp ? new Date(decoded.exp * 1000) : undefined,
        });
      }
    }
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: "lax",
      secure: config.nodeEnv === "production",
      path: "/",
    });
    return successResponse(res, null, "Logout berhasil");
  } catch (err) {
    return next(err);
  }
};
