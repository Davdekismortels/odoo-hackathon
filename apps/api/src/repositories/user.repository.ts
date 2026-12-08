import { eq, and, gt, isNull } from "drizzle-orm";
import { db, users, sessions, passwordResetTokens, toDbTimestamp, withTransaction } from "../db/index.js";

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

// ==================== PASSWORD RESET TOKENS ====================

export type NewPasswordResetToken = typeof passwordResetTokens.$inferInsert;
export type PasswordResetTokenRow = typeof passwordResetTokens.$inferSelect;

export async function createPasswordResetToken(data: NewPasswordResetToken): Promise<void> {
  await db.insert(passwordResetTokens).values(data);
}

export async function invalidateUserPasswordResetTokens(userId: string): Promise<void> {
  const now = toDbTimestamp();
  await db
    .update(passwordResetTokens)
    .set({ usedAt: now })
    .where(and(eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.usedAt)));
}

export async function findValidPasswordResetToken(
  tokenHash: string
): Promise<PasswordResetTokenRow | undefined> {
  const now = toDbTimestamp();
  const results = await db
    .select()
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now)
      )
    )
    .limit(1);
  return results[0];
}

export async function completePasswordReset(
  resetTokenId: string,
  userId: string,
  passwordHash: string
): Promise<boolean> {
  return withTransaction(async (tx) => {
    const now = toDbTimestamp();
    const valid = await tx
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.id, resetTokenId),
          eq(passwordResetTokens.userId, userId),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now)
        )
      )
      .limit(1);

    if (!valid[0]) {
      return false;
    }

    const activeUsers = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);

    if (!activeUsers[0]) {
      return false;
    }

    await tx
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(eq(passwordResetTokens.id, resetTokenId));

    await tx
      .update(users)
      .set({ passwordHash, updatedAt: now })
      .where(and(eq(users.id, userId), isNull(users.deletedAt)));

    await tx
      .update(sessions)
      .set({ revoked: true })
      .where(eq(sessions.userId, userId));

    return true;
  });
}
