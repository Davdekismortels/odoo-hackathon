import { hashPassword, verifyPassword } from "../utils/password.js";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../utils/jwt.js";
import { hashToken, addDays } from "../utils/crypto.js";
import { toDbTimestamp } from "../db/index.js";
import * as userRepo from "../repositories/user.repository.js";
import type { SignupInput, LoginInput } from "@traveloop/shared";

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface AuthResult {
  user: {
    id: string;
    email: string;
    fullName: string;
    role: "user" | "admin";
  };
  tokens: AuthTokens;
}

// ==================== SIGNUP ====================

export async function signup(
  input: SignupInput,
  meta: { ipAddress?: string; userAgent?: string }
): Promise<AuthResult> {
  const existing = await userRepo.findUserByEmail(input.email);
  if (existing) {
    throw Object.assign(new Error("Email already in use"), { code: "CONFLICT" });
  }

  const passwordHash = await hashPassword(input.password);
  const id = crypto.randomUUID();

  await userRepo.createUser({
    id,
    email: input.email,
    passwordHash,
    fullName: input.fullName,
  });

  const user = await userRepo.findUserById(id);
  if (!user) throw new Error("Failed to create user");

  const tokens = await createSessionTokens(user.id, meta);

  return {
    user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role as "user" | "admin" },
    tokens,
  };
}

// ==================== LOGIN ====================

export async function login(
  input: LoginInput,
  meta: { ipAddress?: string; userAgent?: string }
): Promise<AuthResult> {
  const user = await userRepo.findUserByEmail(input.email);

  // Use same error for wrong email or password (prevents email enumeration)
  if (!user) {
    throw Object.assign(new Error("Invalid email or password"), { code: "UNAUTHORIZED" });
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw Object.assign(new Error("Invalid email or password"), { code: "UNAUTHORIZED" });
  }

  const tokens = await createSessionTokens(user.id, meta);

  return {
    user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role as "user" | "admin" },
    tokens,
  };
}

// ==================== REFRESH ====================

export async function refresh(
  refreshToken: string,
  meta: { ipAddress?: string; userAgent?: string }
): Promise<AuthTokens> {
  let userId: string;
  let sessionId: string;
  try {
    const payload = verifyRefreshToken(refreshToken);
    userId = payload.sub;
    sessionId = payload.jti;
  } catch {
    throw Object.assign(new Error("Invalid refresh token"), { code: "UNAUTHORIZED" });
  }

  const tokenHash = hashToken(refreshToken);
  const session = await userRepo.findValidSession(userId, tokenHash, sessionId);
  if (!session) {
    throw Object.assign(new Error("Session not found or expired"), { code: "UNAUTHORIZED" });
  }

  // Rotate: revoke old session, verify active user, issue new tokens
  await userRepo.revokeSession(session.id);
  const user = await userRepo.findUserById(userId);
  if (!user) throw Object.assign(new Error("User not found"), { code: "UNAUTHORIZED" });

  return createSessionTokens(user.id, meta);
}

// ==================== LOGOUT ====================

export async function logout(userId: string): Promise<void> {
  await userRepo.revokeAllUserSessions(userId);
}

// ==================== HELPERS ====================

async function createSessionTokens(
  userId: string,
  meta: { ipAddress?: string; userAgent?: string }
): Promise<AuthTokens> {
  const user = await userRepo.findUserById(userId);
  if (!user) throw new Error("User not found");

  const sessionId = crypto.randomUUID();

  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role as "user" | "admin",
  });

  const refreshToken = signRefreshToken(user.id, sessionId);
  const refreshTokenHash = hashToken(refreshToken);
  const expiresAt = toDbTimestamp(addDays(new Date(), 7));

  await userRepo.createSession({
    id: sessionId,
    userId: user.id,
    refreshTokenHash,
    expiresAt,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return { accessToken, refreshToken };
}
