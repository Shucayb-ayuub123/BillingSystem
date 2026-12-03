import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { getSession, type SessionUser } from "./session";
import { can, type Role } from "./rbac";
import { queryOne } from "./db";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function requireUser(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new ApiError("Unauthorized", 401);
  return session;
}

export async function requirePermission(permission: string): Promise<SessionUser> {
  const session = await requireUser();
  if (!can(session.role, permission)) {
    throw new ApiError("You do not have permission to perform this action", 403);
  }
  return session;
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function handleError(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[api error]", error);
  const message =
    error instanceof Error ? error.message : "An unexpected error occurred";
  return NextResponse.json({ error: message }, { status: 500 });
}

export function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function str(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value).trim();
}

export function requireFields<T extends QueryResultRow>(
  obj: Record<string, unknown>,
  fields: string[]
) {
  for (const f of fields) {
    const v = obj[f];
    if (v === undefined || v === null || v === "") {
      throw new ApiError(`Field "${f}" is required`, 422);
    }
  }
}

export type { Role };
