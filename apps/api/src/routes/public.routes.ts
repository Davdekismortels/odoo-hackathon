import { Router } from "express";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import * as publicCtrl from "../controllers/public.controller.js";

const router = Router();

// ── Publish / unpublish (scoped under /api/v1/trips/:tripId) ─────────────────
router.post("/trips/:tripId/publish", requireAuth, publicCtrl.publish);
router.delete("/trips/:tripId/publish", requireAuth, publicCtrl.unpublish);

// ── Public read (no auth) ─────────────────────────────────────────────────────
router.get("/public", publicCtrl.getTrending);          // GET /public (trending)
router.get("/public/:slug", publicCtrl.getPublic);

// ── Clone (auth required) ─────────────────────────────────────────────────────
router.post("/public/:slug/clone", requireAuth, publicCtrl.clone);

// ── Admin ─────────────────────────────────────────────────────────────────────
router.get("/admin/stats", requireAuth, requireAdmin, publicCtrl.adminStats);
router.get("/admin/users", requireAuth, requireAdmin, publicCtrl.adminUsers);

export default router;
