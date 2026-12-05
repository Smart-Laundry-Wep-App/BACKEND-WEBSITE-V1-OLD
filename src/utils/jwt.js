import crypto from "crypto";
import jwt from "jsonwebtoken";
import { config } from "../config/env.js";

export const generateToken = (payload) => {
  const jti = payload?.jti || crypto.randomUUID();
  return jwt.sign({ ...payload, jti }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
};

export const verifyToken = (token) => {
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
};
