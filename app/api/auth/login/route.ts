import { queryOne } from "@/lib/db";
import { ApiError, handleError, json, verifyPassword } from "@/lib/auth";
import { createSession } from "@/lib/session";
import type { Role } from "@/lib/rbac";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!email || !password) {
      throw new ApiError("Email and password are required", 422);
    }

    const user = await queryOne<{
      id: string;
      name: string;
      email: string;
      role: Role;
      password_hash: string;
      is_active: boolean;
    }>("SELECT * FROM users WHERE email = $1", [email]);

    if (!user) throw new ApiError("Invalid email or password", 401);
    if (!user.is_active) throw new ApiError("This account has been deactivated", 403);

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) throw new ApiError("Invalid email or password", 401);

    await createSession({ id: user.id, name: user.name, email: user.email, role: user.role });

    return json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    return handleError(error);
  }
}
