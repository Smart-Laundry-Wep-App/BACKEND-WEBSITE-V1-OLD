import dotenv from "dotenv";
dotenv.config();

const DEFAULT_DEV_JWT_SECRET = "sca_smart_laundry_super_secret_jwt_key_2026";
const nodeEnv = process.env.NODE_ENV || "development";
const resolvedJwtSecret = process.env.JWT_SECRET || DEFAULT_DEV_JWT_SECRET;

if (nodeEnv === "production") {
  if (
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET === DEFAULT_DEV_JWT_SECRET ||
    process.env.JWT_SECRET.length < 32
  ) {
    throw new Error(
      "FATAL: JWT_SECRET wajib disetel (minimal 32 karakter acak dan bukan default dev) saat NODE_ENV=production"
    );
  }
}

export const config = {
  port: process.env.PORT || 5000,
  host: process.env.HOST || "0.0.0.0",
  nodeEnv,
  jwtSecret: resolvedJwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:3000",
  databaseUrl: process.env.DATABASE_URL || "",
  dbPath: process.env.DB_PATH || "",
  dbHost: process.env.DB_HOST || "127.0.0.1",
  dbPort: Number(process.env.DB_PORT || 3306),
  dbUser: process.env.DB_USER || "root",
  dbPassword: process.env.DB_PASSWORD ?? "",
  dbName: process.env.DB_NAME || "sca_smart_laundry_v2",
  dbSsl: String(process.env.DB_SSL || "false").toLowerCase() === "true",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  facebookAppId: process.env.FACEBOOK_APP_ID || "",
  midtransIsProduction:
    String(process.env.MIDTRANS_IS_PRODUCTION || "false").toLowerCase() === "true",
  midtransServerKey: process.env.MIDTRANS_SERVER_KEY || "",
  midtransClientKey: process.env.MIDTRANS_CLIENT_KEY || "",
  midtransFinishUrl:
    process.env.MIDTRANS_FINISH_URL || "https://sca-smart-laundry.web.app/payment/finish",
};
