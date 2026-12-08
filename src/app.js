import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import { config } from "./config/env.js";
import apiRoutes from "./routes/index.js";
import { notFoundHandler } from "./middlewares/notFound.middleware.js";
import { errorHandler } from "./middlewares/error.middleware.js";

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

// CORS configuration: mengizinkan Web Admin, Flutter Web, Android Emulator (10.0.2.2), & perangkat LAN (non-production)
const allowedOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5000",
  "http://127.0.0.1:5000",
  "https://sca-smart-laundry-admin.vercel.app",
  "https://sca-smart-laundry-uas-rendra.vercel.app",
];

if (config.corsOrigin && config.corsOrigin !== "*") {
  config.corsOrigin.split(",").forEach((origin) => {
    const trimmed = origin.trim();
    if (trimmed && !allowedOrigins.includes(trimmed)) {
      allowedOrigins.push(trimmed);
    }
  });
}

const LOCAL_DEV_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i;

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (native mobile apps, curl, Postman, WebView)
      if (!origin) return callback(null, true);
      const isLocalDev =
        config.nodeEnv !== "production" && LOCAL_DEV_ORIGIN_REGEX.test(origin);
      if (config.corsOrigin === "*" || allowedOrigins.includes(origin) || isLocalDev) {
        return callback(null, true);
      }
      const corsErr = new Error(`CORS error: Origin ${origin} not allowed`);
      corsErr.statusCode = 403;
      return callback(corsErr);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept"],
  })
);

// Security headers
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  if (config.nodeEnv === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

app.use(cookieParser());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

if (config.nodeEnv !== "test") {
  app.use(morgan("dev"));
}

// Root landing endpoint
app.get("/", (req, res) => {
  res.json({
    name: "SCA Smart Laundry API Server",
    version: "1.0.0",
    docs: "/api",
    health: "/api/health",
  });
});

// API Routes
app.use("/api", apiRoutes);

// 404 & Error handlers
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
