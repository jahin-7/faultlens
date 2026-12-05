import type { NextConfig } from "next";

// FastAPI serves the model; the browser only ever talks to this origin. No secrets live in the
// frontend: the assistant key stays in backend/.env and nothing here is exposed via NEXT_PUBLIC_.
const API_URL = process.env.FAULTLENS_API_URL ?? "http://127.0.0.1:8000";
const isDev = process.env.NODE_ENV !== "production";
// Set FORCE_HTTPS=1 when serving over HTTPS (npm run dev:https / start:https). HSTS is only sent
// then, because pinning HTTPS on plain localhost would break other local projects.
const forceHttps = process.env.FORCE_HTTPS === "1";

const csp = [
  "default-src 'self'",
  // Next.js injects inline bootstrap scripts (and the theme script); dev also needs eval for HMR.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(forceHttps ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(forceHttps ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The dev-mode badge sits over the sidebar's sign-in button during demos.
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default nextConfig;
