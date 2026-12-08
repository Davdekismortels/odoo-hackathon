import serverless from "serverless-http";
import app from "../../apps/api/dist/server.js";

const expressHandler = serverless(app, {
  request(req, event) {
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
