import { queryOne } from "@/lib/db";
import { ApiError, handleError, hashPassword, json, requirePermission } from "@/lib/auth";
import { ROLES, type Role } from "@/lib/rbac";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  try {
    const session = await requirePermission("users:update");
    const { id } = await params;
    const body = await request.json().catch(() => ({}));

    const target = await queryOne<{ id: string; role: Role }>(
      "SELECT id, role FROM users WHERE id = $1",
      [id]
    );
    if (!target) throw new ApiError("User not found", 404);

    const name = String(body.name ?? "").trim();
    if (!name) throw new ApiError("Name is required", 422);
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email) throw new ApiError("Email is required", 422);
    const role = (ROLES.includes(body.role) ? body.role : target.role) as Role;

    if (id === session.id && role !== "admin") {
      throw new ApiError("You cannot remove your own admin role", 400);
    }

    let passwordClause = "";
    const values: unknown[] = [name, email, role, body.is_active ?? true];

    if (body.password) {
      const pw = String(body.password);
      if (pw.length < 6) throw new ApiError("Password must be at least 6 characters", 422);
      const hash = await hashPassword(pw);
      passwordClause = ", password_hash = $5";
      values.push(hash);
    }
    values.push(id);

    const user = await queryOne(
      `UPDATE users SET name = $1, email = $2, role = $3, is_active = $4${passwordClause}, updated_at = now()
       WHERE id = $${values.length}
       RETURNING id, name, email, role, is_active, created_at`,
      values
    );
    return json({ user });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const session = await requirePermission("users:delete");
    const { id } = await params;
    if (id === session.id) throw new ApiError("You cannot delete your own account", 400);

    const target = await queryOne<{ role: Role }>("SELECT role FROM users WHERE id = $1", [id]);
    if (!target) throw new ApiError("User not found", 404);

    if (target.role === "admin") {
      const admins = await queryOne<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin' AND is_active = true"
      );
      if ((admins?.count ?? 0) <= 1) {
        throw new ApiError("Cannot delete the last active administrator", 400);
      }
    }

    await queryOne("DELETE FROM users WHERE id = $1 RETURNING id", [id]);
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
