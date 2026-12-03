import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, hashPassword, json, requireUser, verifyPassword } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body = await request.json().catch(() => ({}));
    const current = String(body.current_password ?? "");
    const next = String(body.new_password ?? "");
    if (!current || !next) throw new ApiError("Current and new password are required", 422);
    if (next.length < 6) throw new ApiError("Password must be at least 6 characters", 422);

    const user = await queryOne<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = $1",
      [session.id]
    );
    if (!user) throw new ApiError("User not found", 404);
    const valid = await verifyPassword(current, user.password_hash);
    if (!valid) throw new ApiError("Current password is incorrect", 400);

    const hash = await hashPassword(next);
    await query("UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2", [
      hash,
      session.id,
    ]);
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
