import { eq, and, gt, isNull } from "drizzle-orm";
import { db, users, sessions, toDbTimestamp } from "../db/index.js";

export type NewUser = typeof users.$inferInsert;
export type UserRow = typeof users.$inferSelect;

// ==================== USER QUERIES ====================

export async function findUserByEmail(email: string): Promise<UserRow | undefined> {
  const results = await db
    .select()
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt)))
    .limit(1);
  return results[0];
}

export async function findUserById(id: string): Promise<UserRow | undefined> {
  const results = await db
    .select()
    .from(users)
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
    .limit(1);
  return results[0];
}

export async function createUser(data: NewUser): Promise<UserRow> {
  await db.insert(users).values(data);
  const created = await findUserById(data.id as string);
  if (!created) throw new Error("Failed to create user");
  return created;
}

// ==================== SESSION QUERIES ====================

export type NewSession = typeof sessions.$inferInsert;
export type SessionRow = typeof sessions.$inferSelect;

export async function createSession(data: NewSession): Promise<void> {
  await db.insert(sessions).values(data);
}

export async function findValidSession(
  userId: string,
  tokenHash: string,
  sessionId?: string
): Promise<SessionRow | undefined> {
  const now = toDbTimestamp();
  const conditions = [
    eq(sessions.userId, userId),
    eq(sessions.refreshTokenHash, tokenHash),
    eq(sessions.revoked, false),
    gt(sessions.expiresAt, now),
  ];
  if (sessionId) {
    conditions.push(eq(sessions.id, sessionId));
  }
  const results = await db
    .select()
    .from(sessions)
    .where(and(...conditions))
    .limit(1);
  return results[0];
}

export async function revokeSession(id: string): Promise<void> {
  await db.update(sessions).set({ revoked: true }).where(eq(sessions.id, id));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await db.update(sessions).set({ revoked: true }).where(eq(sessions.userId, userId));
}

// ==================== PROFILE ====================

export async function updateUser(
  id: string,
  data: { fullName?: string; avatarUrl?: string | null; language?: string }
): Promise<UserRow | undefined> {
  await db
    .update(users)
    .set({ ...data, updatedAt: toDbTimestamp() })
    .where(and(eq(users.id, id), isNull(users.deletedAt)));
  return findUserById(id);
}

export async function softDeleteUser(id: string): Promise<void> {
  const now = toDbTimestamp();
  await db
    .update(users)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(users.id, id));
}
