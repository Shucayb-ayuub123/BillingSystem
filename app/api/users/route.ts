import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, hashPassword, json, requirePermission } from "@/lib/auth";
import { ROLES, type Role } from "@/lib/rbac";

export async function GET() {
  try {
    await requirePermission("users:view");
    const users = await query(
      `SELECT id, name, email, role, is_active, created_at
       FROM users ORDER BY created_at ASC`
    );
    return json({ users });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("users:create");
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const role = (ROLES.includes(body.role) ? body.role : "cashier") as Role;

    if (!name || !email || !password) throw new ApiError("Name, email and password are required", 422);
    if (password.length < 6) throw new ApiError("Password must be at least 6 characters", 422);

    const existing = await queryOne("SELECT id FROM users WHERE email = $1", [email]);
    if (existing) throw new ApiError("An account with this email already exists", 409);

    const hash = await hashPassword(password);
    const user = await queryOne(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1,$2,$3,$4)
       RETURNING id, name, email, role, is_active, created_at`,
      [name, email, hash, role]
    );
    return json({ user }, 201);
  } catch (error) {
    return handleError(error);
  }
}
