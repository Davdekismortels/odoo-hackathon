import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const JWT_ISSUER = "traveloop-api";

export interface JwtPayload {
  sub: string; // user id
  email: string;
  role: "user" | "admin";
  tokenType?: "access";
  iss?: string;
}

export interface RefreshJwtPayload {
  sub: string;
  jti: string;
  tokenType: "refresh";
  iss?: string;
}

export function signAccessToken(payload: Omit<JwtPayload, "tokenType" | "iss">): string {
  return jwt.sign(
    {
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
      tokenType: "access",
    },
    env.JWT_SECRET,
    {
      expiresIn: env.JWT_EXPIRY,
      issuer: JWT_ISSUER,
    } as jwt.SignOptions
  );
}

export function signRefreshToken(userId: string, sessionId: string): string {
  return jwt.sign(
    {
      sub: userId,
      jti: sessionId,
      tokenType: "refresh",
    },
    env.JWT_SECRET,
    {
      expiresIn: env.REFRESH_TOKEN_EXPIRY,
      issuer: JWT_ISSUER,
    } as jwt.SignOptions
  );
}

export function verifyAccessToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    issuer: JWT_ISSUER,
  }) as JwtPayload;
  if (decoded.tokenType !== "access" || !decoded.sub) {
    throw new Error("Invalid access token type");
  }
  return decoded;
}

export function verifyRefreshToken(token: string): RefreshJwtPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    issuer: JWT_ISSUER,
  }) as RefreshJwtPayload;
  if (decoded.tokenType !== "refresh" || !decoded.sub || !decoded.jti) {
    throw new Error("Invalid refresh token type");
  }
  return decoded;
}
