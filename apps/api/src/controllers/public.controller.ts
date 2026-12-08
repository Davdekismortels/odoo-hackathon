import type { Request, Response } from "express";
import * as publicService from "../services/public.service.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

// POST /api/v1/trips/:tripId/publish  (auth required)
export const publish = asyncHandler(async (req: Request, res: Response) => {
  const pub = await publicService.publish(String(req.params.tripId), req.user!.id);
  res.json({ success: true, data: { public: pub } });
});

// DELETE /api/v1/trips/:tripId/publish  (auth required)
export const unpublish = asyncHandler(async (req: Request, res: Response) => {
  await publicService.unpublish(String(req.params.tripId), req.user!.id);
  res.json({ success: true, data: { message: "Unpublished" } });
});

// GET /api/v1/public/:slug  (no auth)
export const getPublic = asyncHandler(async (req: Request, res: Response) => {
  const data = await publicService.getPublicTrip(String(req.params.slug));
  res.json({ success: true, data });
});

// POST /api/v1/public/:slug/clone  (auth required)
export const clone = asyncHandler(async (req: Request, res: Response) => {
  const trip = await publicService.cloneTrip(String(req.params.slug), req.user!.id);
  res.status(201).json({ success: true, data: { trip } });
});

// GET /api/v1/admin/stats  (auth required, admin role enforced by requireAdmin middleware)
export const adminStats = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await publicService.getStats();
  res.json({ success: true, data: stats });
});

// GET /api/v1/admin/users  (auth required, admin role enforced by requireAdmin middleware)
export const adminUsers = asyncHandler(async (req: Request, res: Response) => {
  const search = req.query.q as string | undefined;
  const users = await publicService.getAdminUsers(search);
  res.json({ success: true, data: { users } });
});

// GET /api/v1/public  (no auth) — trending itineraries
export const getTrending = asyncHandler(async (req: Request, res: Response) => {
  const limit = Math.min(20, Number(req.query.limit ?? 8) || 8);
  const items = await publicService.getTrending(limit);
  res.json({ success: true, data: { items } });
});
