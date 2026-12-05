import { verifyToken } from "../utils/jwt.js";
import { errorResponse } from "../utils/response.js";
import { db } from "../models/db.js";
import { config } from "../config/env.js";

const ADMIN_ROLES = new Set(["admin", "super admin", "kasir & operator", "operator"]);
export const SESSION_COOKIE_NAME = "sca_session";

export function normalizeRole(role) {
  const raw = String(role || "").trim().toLowerCase();
  if (ADMIN_ROLES.has(raw)) return "ADMIN";
  return "USER";
}

export function isAdminRole(role) {
  return normalizeRole(role) === "ADMIN";
}

function extractRequestToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return { token: authHeader.slice(7).trim(), source: "bearer" };
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: String(cookieToken).trim(), source: "cookie" };
  }
  return { token: null, source: null };
}

function isCookieCsrfSafe(req) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  if (req.headers["x-requested-with"]) return true;
  const origin = req.headers.origin || req.headers.referer;
  if (!origin) return config.nodeEnv === "test";
  return (
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:") ||
    (config.corsOrigin && config.corsOrigin.split(",").some((o) => origin.startsWith(o.trim())))
  );
}

export const authenticate = async (req, res, next) => {
  try {
    const { token, source } = extractRequestToken(req);
    if (!token) {
      return errorResponse(res, "Akses ditolak. Token autentikasi tidak ditemukan.", 401);
    }

    if (source === "cookie" && !isCookieCsrfSafe(req)) {
      return errorResponse(res, "Permintaan ditolak oleh proteksi CSRF.", 403);
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return errorResponse(
        res,
        "Sesi tidak valid atau telah kedaluwarsa. Silakan login kembali.",
        401
      );
    }

    if (decoded.jti && (await db.isTokenRevoked(decoded.jti))) {
      return errorResponse(
        res,
        "Sesi telah berakhir (logout). Silakan login kembali.",
        401
      );
    }

    req.user = {
      ...decoded,
      authSource: source,
      normalizedRole: normalizeRole(decoded.role),
    };
    return next();
  } catch (err) {
    return next(err);
  }
};

export const optionalAuth = async (req, res, next) => {
  try {
    const { token, source } = extractRequestToken(req);
    if (token) {
      const decoded = verifyToken(token);
      if (decoded && !(decoded.jti && (await db.isTokenRevoked(decoded.jti)))) {
        req.user = {
          ...decoded,
          authSource: source,
          normalizedRole: normalizeRole(decoded.role),
        };
      }
    }
    return next();
  } catch (err) {
    return next(err);
  }
};

export const authorizeRoles = (...allowedRoles) => {
  const normalizedAllowed = allowedRoles.map((r) => normalizeRole(r));
  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, "Autentikasi diperlukan.", 401);
    }
    if (!normalizedAllowed.includes(req.user.normalizedRole)) {
      return errorResponse(
        res,
        "Akses terlarang. Peran akun Anda tidak memiliki izin untuk aksi ini.",
        403
      );
    }
    return next();
  };
};

export const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return errorResponse(res, "Autentikasi admin diperlukan.", 401);
  }
  if (req.user.normalizedRole !== "ADMIN") {
    return errorResponse(
      res,
      "Akses ditolak. Endpoint ini khusus untuk Admin SCA Smart Laundry.",
      403
    );
  }
  return next();
};
