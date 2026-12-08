import serverless from "serverless-http";
import app from "../../apps/api/dist/server.js";

const expressHandler = serverless(app, {
  request(req, event) {
    const clientIp =
      event?.headers?.["x-nf-client-connection-ip"] ||
      event?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
      event?.requestContext?.identity?.sourceIp ||
      "127.0.0.1";
    if (!req.socket?.remoteAddress) {
      try {
        Object.defineProperty(req.socket || {}, "remoteAddress", {
          value: clientIp,
          configurable: true,
        });
      } catch {
        // Ignore if socket is frozen
      }
    }
    if (event && event.rawUrl) {
      try {
        const parsed = new URL(event.rawUrl);
        req.url = parsed.pathname + parsed.search;
        return;
      } catch {
        // Fallback to path normalization below
      }
    }
    if (req.url && req.url.startsWith("/.netlify/functions/api")) {
      req.url = req.url.replace(/^\/\.netlify\/functions\/api/, "/api") || "/api";
    }
  },
});

export const handler = (event, context) => expressHandler(event, context);
