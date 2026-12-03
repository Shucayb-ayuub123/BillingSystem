import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, hashPassword, json } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const token = String(body.token ?? "").trim();
    const password = String(body.password ?? "");

    if (!token || !password) throw new ApiError("Token and new password are required", 422);
    if (password.length < 6) throw new ApiError("Password must be at least 6 characters", 422);

    const user = await queryOne<{ id: string }>(
      `SELECT id FROM users
       WHERE reset_token = $1 AND reset_token_expires > now()
       LIMIT 1`,
      [token]
    );
    if (!user) throw new ApiError("This reset link is invalid or has expired", 400);

    const hash = await hashPassword(password);
    await query(
      `UPDATE users
       SET password_hash = $1, reset_token = NULL, reset_token_expires = NULL, updated_at = now()
       WHERE id = $2`,
      [hash, user.id]
    );

    return json({ ok: true, message: "Password updated. You can now sign in." });
  } catch (error) {
    return handleError(error);
  }
}
