import { query, queryOne } from "@/lib/db";
import { ApiError, hashPassword, handleError, json } from "@/lib/auth";
import { createSession } from "@/lib/session";
import type { Role } from "@/lib/rbac";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!name || !email || !password) {
      throw new ApiError("Name, email and password are required", 422);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError("Please enter a valid email address", 422);
    }
    if (password.length < 6) {
      throw new ApiError("Password must be at least 6 characters", 422);
    }

    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM users WHERE email = $1",
      [email]
    );
    if (existing) throw new ApiError("An account with this email already exists", 409);

    const countRow = await queryOne<{ count: number }>("SELECT COUNT(*)::int AS count FROM users");
    const role: Role = (countRow?.count ?? 0) === 0 ? "admin" : "cashier";

    const password_hash = await hashPassword(password);
    const created = await queryOne<{ id: string; name: string; email: string; role: Role }>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1,$2,$3,$4)
       RETURNING id, name, email, role`,
      [name, email, password_hash, role]
    );
    if (!created) throw new ApiError("Could not create account", 500);

    await createSession({
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
    });

    return json({ user: created }, 201);
  } catch (error) {
    return handleError(error);
  }
}
