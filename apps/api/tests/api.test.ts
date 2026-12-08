import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tempDbPath = path.join(
  os.tmpdir(),
  `traveloop-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
);

// Set test environment before importing app/env/db
process.env.NODE_ENV = "test";
process.env.DB_DIALECT = "sqlite";
process.env.DATABASE_URL = tempDbPath;
process.env.JWT_SECRET = "integration-test-secret-key-at-least-32-chars-long";
process.env.CORS_ORIGIN = "http://localhost:5173, http://localhost:5174";
process.env.LOG_LEVEL = "silent";

const { default: app } = await import("../src/server.js");
const { runMigrations } = await import("../src/db/migrate.js");
const { runSeed } = await import("../src/db/seed.js");
const { db, users, cities, activities, passwordResetTokens, closeDb, buildMysqlSslConfig } = await import(
  "../src/db/index.js"
);
const { eq } = await import("drizzle-orm");
const { validateJwtSecretForProduction } = await import("../src/config/env.js");
const { verifyAccessToken, verifyRefreshToken } = await import("../src/utils/jwt.js");
const { hashToken } = await import("../src/utils/crypto.js");

let server: Server;
let baseUrl: string;
let ipCounter = 1;

function nextClientIp(): string {
  ipCounter += 1;
  return `10.10.0.${ipCounter}`;
}

async function apiRequest(
  method: string,
  route: string,
  opts: { body?: unknown; token?: string; headers?: Record<string, string>; ip?: string } = {}
) {
  const headers: Record<string, string> = {
    "x-forwarded-for": opts.ip ?? nextClientIp(),
    ...opts.headers,
  };
  if (opts.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  if (opts.token) {
    headers["authorization"] = `Bearer ${opts.token}`;
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, body: json };
}

before(async () => {
  await runMigrations();
  await runSeed();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
  await closeDb();
  for (const suffix of ["", "-wal", "-shm"]) {
    const file = `${tempDbPath}${suffix}`;
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }
});

describe("Traveloop API Integration & Security Regression Suite", () => {
  it("exposes health check with DB status, helmet CSP/Referrer-Policy, and trimmed CORS", async () => {
    const res = await apiRequest("GET", "/api/health", {
      headers: { origin: "http://localhost:5174" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.equal(res.body.dbDialect, "sqlite");
    assert.equal(res.body.dbConnected, true);

    // Security headers (BUG-T5)
    assert.ok(res.headers.get("content-security-policy")?.includes("default-src 'self'"));
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("access-control-allow-origin"), "http://localhost:5174");
  });

  it("enforces production JWT_SECRET validation rules", () => {
    assert.ok(validateJwtSecretForProduction(undefined)?.includes("at least 32"));
    assert.ok(validateJwtSecretForProduction("short")?.includes("at least 32"));
    assert.ok(
      validateJwtSecretForProduction("super-secret-dev-key-change-me-123456")?.includes("placeholder")
    );
    assert.equal(
      validateJwtSecretForProduction("a-valid-cryptographically-strong-secret-key-999"),
      null
    );
  });

  it("completes signup, login, JWT refresh token rotation, logout revocation, and soft-delete blocking", async () => {
    const email = `alice-${Date.now()}@example.com`;
    const password = "Password1!";

    const signupRes = await apiRequest("POST", "/api/v1/auth/signup", {
      body: { email, password, fullName: "Alice Traveler" },
    });
    assert.equal(signupRes.status, 201);
    assert.equal(signupRes.body.success, true);

    const { accessToken, refreshToken } = signupRes.body.data;
    const decodedAccess = verifyAccessToken(accessToken);
    const decodedRefresh = verifyRefreshToken(refreshToken);
    assert.equal(decodedAccess.tokenType, "access");
    assert.equal(decodedRefresh.tokenType, "refresh");
    assert.ok(decodedRefresh.jti);

    // Token confusion prevented: refresh token cannot be used as access token
    const confusedRes = await apiRequest("GET", "/api/v1/auth/me", { token: refreshToken });
    assert.equal(confusedRes.status, 401);

    // authLimiter is NOT applied to /me (12 consecutive requests from same IP succeed)
    const sameIp = nextClientIp();
    for (let i = 0; i < 12; i++) {
      const meRes = await apiRequest("GET", "/api/v1/auth/me", { token: accessToken, ip: sameIp });
      assert.equal(meRes.status, 200);
    }

    // Refresh rotation (BUG-T5)
    const refreshRes = await apiRequest("POST", "/api/v1/auth/refresh", {
      body: { refreshToken },
    });
    assert.equal(refreshRes.status, 200);
    const rotatedRefresh = refreshRes.body.data.refreshToken;
    const rotatedAccess = refreshRes.body.data.accessToken;
    assert.notEqual(rotatedRefresh, refreshToken);

    // Old refresh token is revoked after rotation
    const replayRes = await apiRequest("POST", "/api/v1/auth/refresh", {
      body: { refreshToken },
    });
    assert.equal(replayRes.status, 401);

    // Logout revokes active sessions
    const logoutRes = await apiRequest("POST", "/api/v1/auth/logout", { token: rotatedAccess });
    assert.equal(logoutRes.status, 200);

    const afterLogoutRefresh = await apiRequest("POST", "/api/v1/auth/refresh", {
      body: { refreshToken: rotatedRefresh },
    });
    assert.equal(afterLogoutRefresh.status, 401);

    // Login works, then soft-delete blocks login, refresh, and /me (BUG-T5)
    const loginRes = await apiRequest("POST", "/api/v1/auth/login", {
      body: { email, password },
    });
    assert.equal(loginRes.status, 200);
    const activeAccess = loginRes.body.data.accessToken;
    const activeRefresh = loginRes.body.data.refreshToken;

    const delRes = await apiRequest("DELETE", "/api/v1/auth/account", { token: activeAccess });
    assert.equal(delRes.status, 200);

    const deletedLogin = await apiRequest("POST", "/api/v1/auth/login", {
      body: { email, password },
    });
    assert.equal(deletedLogin.status, 401);

    const deletedRefresh = await apiRequest("POST", "/api/v1/auth/refresh", {
      body: { refreshToken: activeRefresh },
    });
    assert.equal(deletedRefresh.status, 401);

    const deletedMe = await apiRequest("GET", "/api/v1/auth/me", { token: activeAccess });
    assert.equal(deletedMe.status, 404);
  });

  it("supports forgot-password and reset-password with non-enumeration, hashed one-time tokens, and session revocation", async () => {
    const email = `reset-${Date.now()}@example.com`;
    const oldPassword = "Password1!";
    const newPassword = "NewPassword1!";

    const signupRes = await apiRequest("POST", "/api/v1/auth/signup", {
      body: { email, password: oldPassword, fullName: "Reset Traveler" },
    });
    assert.equal(signupRes.status, 201);
    const userId = signupRes.body.data.user.id;
    const oldRefreshToken = signupRes.body.data.refreshToken;

    // Non-enumeration: unknown email returns 200 with generic message and no devResetToken
    const unknownRes = await apiRequest("POST", "/api/v1/auth/forgot-password", {
      body: { email: `missing-${Date.now()}@example.com` },
    });
    assert.equal(unknownRes.status, 200);
    assert.equal(unknownRes.body.success, true);
    assert.equal(unknownRes.body.data.devResetToken, undefined);

    // Production mode suppresses devResetToken even for existing users
    const prevNodeEnv = process.env.NODE_ENV;
    let prodRes;
    try {
      process.env.NODE_ENV = "production";
      prodRes = await apiRequest("POST", "/api/v1/auth/forgot-password", {
        body: { email },
      });
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
    assert.equal(prodRes.status, 200);
    assert.equal(prodRes.body.data.message, unknownRes.body.data.message);
    assert.equal(prodRes.body.data.devResetToken, undefined);

    // Dev/test mode issues devResetToken and stores SHA-256 hash only
    const forgotRes = await apiRequest("POST", "/api/v1/auth/forgot-password", {
      body: { email },
    });
    assert.equal(forgotRes.status, 200);
    assert.equal(forgotRes.body.data.message, unknownRes.body.data.message);
    const devResetToken = forgotRes.body.data.devResetToken;
    assert.equal(typeof devResetToken, "string");
    assert.ok(devResetToken.length >= 32);

    const tokenRows = await db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, userId));
    assert.equal(tokenRows.length, 2);
    const activeTokenRow = tokenRows.find((r) => r.tokenHash === hashToken(devResetToken));
    assert.ok(activeTokenRow);
    assert.notEqual(activeTokenRow.tokenHash, devResetToken);
    assert.equal(activeTokenRow.usedAt, null);
    const supersededRow = tokenRows.find((r) => r.id !== activeTokenRow.id);
    assert.ok(supersededRow);
    assert.notEqual(supersededRow.usedAt, null);

    // Weak new password is rejected by Zod validation
    const weakResetRes = await apiRequest("POST", "/api/v1/auth/reset-password", {
      body: { token: devResetToken, newPassword: "weak" },
    });
    assert.equal(weakResetRes.status, 400);

    // Invalid token is rejected
    const invalidTokenRes = await apiRequest("POST", "/api/v1/auth/reset-password", {
      body: { token: "non-existent-reset-token", newPassword },
    });
    assert.equal(invalidTokenRes.status, 400);

    // Expired token is rejected
    const expiredRawToken = "expired-raw-token-for-test";
    await db.insert(passwordResetTokens).values({
      id: crypto.randomUUID(),
      userId,
      tokenHash: hashToken(expiredRawToken),
      expiresAt: "2000-01-01 00:00:00",
    });
    const expiredTokenRes = await apiRequest("POST", "/api/v1/auth/reset-password", {
      body: { token: expiredRawToken, newPassword },
    });
    assert.equal(expiredTokenRes.status, 400);

    // Valid reset succeeds
    const resetRes = await apiRequest("POST", "/api/v1/auth/reset-password", {
      body: { token: devResetToken, newPassword },
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.body.success, true);

    // Reused token is rejected
    const reuseRes = await apiRequest("POST", "/api/v1/auth/reset-password", {
      body: { token: devResetToken, newPassword: "AnotherPassword1!" },
    });
    assert.equal(reuseRes.status, 400);

    // Old refresh session is revoked
    const oldRefreshRes = await apiRequest("POST", "/api/v1/auth/refresh", {
      body: { refreshToken: oldRefreshToken },
    });
    assert.equal(oldRefreshRes.status, 401);

    // Old password no longer works
    const oldLoginRes = await apiRequest("POST", "/api/v1/auth/login", {
      body: { email, password: oldPassword },
    });
    assert.equal(oldLoginRes.status, 401);

    // New password works and issues fresh tokens
    const newLoginRes = await apiRequest("POST", "/api/v1/auth/login", {
      body: { email, password: newPassword },
    });
    assert.equal(newLoginRes.status, 200);
    assert.ok(newLoginRes.body.data.accessToken);
    assert.ok(newLoginRes.body.data.refreshToken);

    // Soft-deleted user cannot obtain devResetToken
    await apiRequest("DELETE", "/api/v1/auth/account", {
      token: newLoginRes.body.data.accessToken,
    });
    const deletedForgotRes = await apiRequest("POST", "/api/v1/auth/forgot-password", {
      body: { email },
    });
    assert.equal(deletedForgotRes.status, 200);
    assert.equal(deletedForgotRes.body.data.devResetToken, undefined);
  });

  it("enforces RBAC 403 on /admin/* for non-admin users and SQL search for admins (BUG-T1, BUG-T2)", async () => {
    const userEmail = `regular-${Date.now()}@example.com`;
    const adminEmail = `admin-${Date.now()}@example.com`;
    const password = "Password1!";

    const userSignup = await apiRequest("POST", "/api/v1/auth/signup", {
      body: { email: userEmail, password, fullName: "Regular User" },
    });
    const userToken = userSignup.body.data.accessToken;

    const unauthStats = await apiRequest("GET", "/api/v1/admin/stats");
    assert.equal(unauthStats.status, 401);

    const forbiddenStats = await apiRequest("GET", "/api/v1/admin/stats", { token: userToken });
    assert.equal(forbiddenStats.status, 403);

    const forbiddenUsers = await apiRequest("GET", "/api/v1/admin/users", { token: userToken });
    assert.equal(forbiddenUsers.status, 403);

    const adminSignup = await apiRequest("POST", "/api/v1/auth/signup", {
      body: { email: adminEmail, password, fullName: "Admin Chief" },
    });
    const adminId = adminSignup.body.data.user.id;
    await db.update(users).set({ role: "admin" }).where(eq(users.id, adminId));

    const adminLogin = await apiRequest("POST", "/api/v1/auth/login", {
      body: { email: adminEmail, password },
    });
    const adminToken = adminLogin.body.data.accessToken;

    const statsRes = await apiRequest("GET", "/api/v1/admin/stats", { token: adminToken });
    assert.equal(statsRes.status, 200);
    assert.ok(statsRes.body.data.totalUsers >= 2);

    const searchRes = await apiRequest("GET", `/api/v1/admin/users?q=${encodeURIComponent("Admin Chief")}`, {
      token: adminToken,
    });
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.users.length, 1);
    assert.equal(searchRes.body.data.users[0].email, adminEmail);
  });

  it("blocks javascript: URLs, validates PATCH /packing/:itemId, and eliminates trip stopCount N+1 (BUG-T4, BUG-T5, BUG-T7)", async () => {
    const email = `planner-${Date.now()}@example.com`;
    const signup = await apiRequest("POST", "/api/v1/auth/signup", {
      body: { email, password: "Password1!", fullName: "Planner User" },
    });
    const token = signup.body.data.accessToken;

    // XSS URL blocked on trip coverImageUrl and profile avatarUrl
    const badTrip = await apiRequest("POST", "/api/v1/trips", {
      token,
      body: {
        name: "XSS Trip",
        startDate: "2027-01-01",
        endDate: "2027-01-05",
        coverImageUrl: "javascript:alert(1)",
      },
    });
    assert.equal(badTrip.status, 400);

    const badAvatar = await apiRequest("PATCH", "/api/v1/auth/profile", {
      token,
      body: { avatarUrl: "javascript:alert(document.cookie)" },
    });
    assert.equal(badAvatar.status, 400);

    // Create two trips and add stops to verify aggregated stopCount
    const allCities = await db.select().from(cities).limit(2);
    assert.ok(allCities.length >= 2);

    const trip1Res = await apiRequest("POST", "/api/v1/trips", {
      token,
      body: {
        name: "Japan Adventure",
        startDate: "2027-03-01",
        endDate: "2027-03-10",
        coverImageUrl: "https://example.com/japan.jpg",
      },
    });
    assert.equal(trip1Res.status, 201);
    const trip1Id = trip1Res.body.data.trip.id;

    const trip2Res = await apiRequest("POST", "/api/v1/trips", {
      token,
      body: {
        name: "Empty Weekend",
        startDate: "2027-04-01",
        endDate: "2027-04-03",
      },
    });
    assert.equal(trip2Res.status, 201);
    const trip2Id = trip2Res.body.data.trip.id;

    await apiRequest("POST", `/api/v1/trips/${trip1Id}/stops`, {
      token,
      body: { cityId: allCities[0].id, arrivalDate: "2027-03-01", departureDate: "2027-03-05" },
    });
    await apiRequest("POST", `/api/v1/trips/${trip1Id}/stops`, {
      token,
      body: { cityId: allCities[1].id, arrivalDate: "2027-03-05", departureDate: "2027-03-10" },
    });

    const listRes = await apiRequest("GET", "/api/v1/trips", { token });
    assert.equal(listRes.status, 200);
    const t1 = listRes.body.data.trips.find((t: any) => t.id === trip1Id);
    const t2 = listRes.body.data.trips.find((t: any) => t.id === trip2Id);
    assert.equal(t1.stopCount, 2);
    assert.equal(t2.stopCount, 0);

    // Packing PATCH validation (BUG-T5)
    const addPacking = await apiRequest("POST", `/api/v1/trips/${trip1Id}/packing`, {
      token,
      body: { name: "Passport", category: "documents", quantity: 1 },
    });
    assert.equal(addPacking.status, 201);
    const itemId = addPacking.body.data.item.id;

    const invalidPatch = await apiRequest("PATCH", `/api/v1/trips/${trip1Id}/packing/${itemId}`, {
      token,
      body: {},
    });
    assert.equal(invalidPatch.status, 400);

    const validPatch = await apiRequest("PATCH", `/api/v1/trips/${trip1Id}/packing/${itemId}`, {
      token,
      body: { quantity: 2, isPacked: true },
    });
    assert.equal(validPatch.status, 200);
    assert.equal(validPatch.body.data.item.quantity, 2);
  });

  it("prevents IDOR on reorderStops & removeActivityFromStop and prevents public trip activity data leak (BUG-T1, BUG-T3)", async () => {
    const userA = await apiRequest("POST", "/api/v1/auth/signup", {
      body: { email: `usera-${Date.now()}@example.com`, password: "Password1!", fullName: "User A" },
    });
    const userB = await apiRequest("POST", "/api/v1/auth/signup", {
      body: { email: `userb-${Date.now()}@example.com`, password: "Password1!", fullName: "User B" },
    });
    const tokenA = userA.body.data.accessToken;
    const tokenB = userB.body.data.accessToken;

    const cityRows = await db.select().from(cities).limit(2);
    const activityRows = await db.select().from(activities).limit(2);
    assert.ok(cityRows.length >= 2 && activityRows.length >= 2);

    const tripARes = await apiRequest("POST", "/api/v1/trips", {
      token: tokenA,
      body: { name: "Trip A Public", startDate: "2027-05-01", endDate: "2027-05-06" },
    });
    const tripAId = tripARes.body.data.trip.id;

    const tripBRes = await apiRequest("POST", "/api/v1/trips", {
      token: tokenB,
      body: { name: "Trip B Private", startDate: "2027-06-01", endDate: "2027-06-04" },
    });
    const tripBId = tripBRes.body.data.trip.id;

    const stopA1Res = await apiRequest("POST", `/api/v1/trips/${tripAId}/stops`, {
      token: tokenA,
      body: { cityId: cityRows[0].id, arrivalDate: "2027-05-01", departureDate: "2027-05-03" },
    });
    const stopA2Res = await apiRequest("POST", `/api/v1/trips/${tripAId}/stops`, {
      token: tokenA,
      body: { cityId: cityRows[1].id, arrivalDate: "2027-05-03", departureDate: "2027-05-06" },
    });
    const stopB1Res = await apiRequest("POST", `/api/v1/trips/${tripBId}/stops`, {
      token: tokenB,
      body: { cityId: cityRows[1].id, arrivalDate: "2027-06-01", departureDate: "2027-06-04" },
    });

    const stopA1Id = stopA1Res.body.data.stop.id;
    const stopA2Id = stopA2Res.body.data.stop.id;
    const stopB1Id = stopB1Res.body.data.stop.id;

    // IDOR: User B tries to reorder User A's stop inside Trip B
    const idorReorder = await apiRequest("PATCH", `/api/v1/trips/${tripBId}/stops/reorder`, {
      token: tokenB,
      body: { stopIds: [stopA1Id] },
    });
    assert.equal(idorReorder.status, 403);

    // Verify Stop A1 orderIndex was not mutated
    const stopsAAfter = await apiRequest("GET", `/api/v1/trips/${tripAId}/stops`, { token: tokenA });
    assert.equal(stopsAAfter.body.data.stops[0].id, stopA1Id);
    assert.equal(stopsAAfter.body.data.stops[0].orderIndex, 0);

    // Owner can validly reorder own stops inside a transaction
    const ownerReorder = await apiRequest("PATCH", `/api/v1/trips/${tripAId}/stops/reorder`, {
      token: tokenA,
      body: { stopIds: [stopA2Id, stopA1Id] },
    });
    assert.equal(ownerReorder.status, 200);
    assert.equal(ownerReorder.body.data.stops[0].id, stopA2Id);
    assert.equal(ownerReorder.body.data.stops[0].orderIndex, 0);
    assert.equal(ownerReorder.body.data.stops[1].id, stopA1Id);
    assert.equal(ownerReorder.body.data.stops[1].orderIndex, 1);

    // Non-existent activityId is rejected (BUG-T3)
    const badActRes = await apiRequest(
      "POST",
      `/api/v1/trips/${tripAId}/stops/${stopA1Id}/activities`,
      { token: tokenA, body: { activityId: "00000000-0000-4000-8000-000000000000" } }
    );
    assert.equal(badActRes.status, 404);

    // Add activity to Stop A1 and a different activity to private Stop B1
    const addActA = await apiRequest(
      "POST",
      `/api/v1/trips/${tripAId}/stops/${stopA1Id}/activities`,
      { token: tokenA, body: { activityId: activityRows[0].id } }
    );
    assert.equal(addActA.status, 201);
    const entryA1Id = addActA.body.data.entry.id;

    const addActB = await apiRequest(
      "POST",
      `/api/v1/trips/${tripBId}/stops/${stopB1Id}/activities`,
      { token: tokenB, body: { activityId: activityRows[1].id } }
    );
    assert.equal(addActB.status, 201);

    // IDOR: deleting entryA1 via stopA2 returns 404 and does NOT delete entryA1
    const wrongStopDel = await apiRequest(
      "DELETE",
      `/api/v1/trips/${tripAId}/stops/${stopA2Id}/activities/${entryA1Id}`,
      { token: tokenA }
    );
    assert.equal(wrongStopDel.status, 404);

    const checkStopA1Acts = await apiRequest(
      "GET",
      `/api/v1/trips/${tripAId}/stops/${stopA1Id}/activities`,
      { token: tokenA }
    );
    assert.equal(checkStopA1Acts.body.data.activities.length, 1);

    // Publish Trip A and verify getPublicTripData does NOT leak Trip B's stopActivities (BUG-T1)
    const pubRes = await apiRequest("POST", `/api/v1/trips/${tripAId}/publish`, { token: tokenA });
    assert.equal(pubRes.status, 200);
    const slug = pubRes.body.data.public.slug;

    const publicTripRes = await apiRequest("GET", `/api/v1/public/${slug}`);
    assert.equal(publicTripRes.status, 200);
    const returnedActivities = publicTripRes.body.data.stops.flatMap((s: any) => s.activities);
    assert.equal(returnedActivities.length, 1);
    assert.equal(returnedActivities[0].activityId, activityRows[0].id);
    assert.equal(
      returnedActivities.some((a: any) => a.stopId === stopB1Id),
      false
    );
  });

  it("validates MySQL schema.sql DDL isolation, tables, indexes, and SSL config helper", () => {
    const schemaSqlPath = path.resolve(__dirname, "../mysql/schema.sql");
    const ddl = fs.readFileSync(schemaSqlPath, "utf8");

    assert.match(ddl, /CREATE DATABASE IF NOT EXISTS `traveloop_db`/i);
    assert.match(ddl, /USE `traveloop_db`;/i);
    assert.match(ddl, /CHARACTER SET utf8mb4/i);
    assert.match(ddl, /ENGINE=InnoDB/i);

    const expectedTables = [
      "users",
      "sessions",
      "password_reset_tokens",
      "audit_logs",
      "countries",
      "cities",
      "activities",
      "trips",
      "stops",
      "stop_activities",
      "budget_entries",
      "packing_items",
      "trip_notes",
      "public_itineraries",
      "saved_destinations",
      "trip_clones",
    ];
    for (const table of expectedTables) {
      assert.ok(
        ddl.includes(`CREATE TABLE IF NOT EXISTS \`${table}\``),
        `Missing table ${table} in schema.sql`
      );
    }

    // Balanced parentheses check
    let depth = 0;
    for (const ch of ddl) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      assert.ok(depth >= 0, "Unbalanced closing parenthesis in schema.sql");
    }
    assert.equal(depth, 0, "Unclosed parenthesis in schema.sql");

    const sslConfig = buildMysqlSslConfig();
    assert.equal(typeof sslConfig.rejectUnauthorized, "boolean");
  });
});
