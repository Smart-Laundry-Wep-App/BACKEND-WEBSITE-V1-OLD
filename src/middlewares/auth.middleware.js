import { verifyToken } from "../utils/jwt.js";
import { errorResponse } from "../utils/response.js";

const ADMIN_ROLES = new Set(["admin", "super admin", "kasir & operator", "operator"]);

export function normalizeRole(role) {
  const raw = String(role || "").trim().toLowerCase();
  if (ADMIN_ROLES.has(raw)) return "ADMIN";
  return "USER";
}

export function isAdminRole(role) {
  return normalizeRole(role) === "ADMIN";
}

export const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return errorResponse(res, "Akses ditolak. Token autentikasi tidak ditemukan.", 401);
  }

  const token = authHeader.split(" ")[1];
  const decoded = verifyToken(token);

  if (!decoded) {
    return errorResponse(
      res,
      "Sesi tidak valid atau telah kedaluwarsa. Silakan login kembali.",
      401
    );
  }

  req.user = {
    ...decoded,
    normalizedRole: normalizeRole(decoded.role),
  };
  next();
};

export const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.split(" ")[1];
    const decoded = verifyToken(token);
    if (decoded) {
      req.user = {
        ...decoded,
        normalizedRole: normalizeRole(decoded.role),
      };
    }
  }
  next();
};

export const authorizeRoles = (...allowedRoles) => {
  const normalizedAllowed = allowedRoles.map((r) => normalizeRole(r));
  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, "Autentikasi diperlukan.", 401);
    }
    const userRole = req.user.normalizedRole || normalizeRole(req.user.role);
    if (!normalizedAllowed.includes(userRole)) {
      return errorResponse(
        res,
        "Akses ditolak. Anda tidak memiliki izin untuk aksi ini.",
        403
      );
    }
    next();
  };
};

export const requireAdmin = authorizeRoles("ADMIN");
