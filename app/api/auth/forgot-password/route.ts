import { randomBytes } from "node:crypto";
import { query, queryOne } from "@/lib/db";
import { ApiError, handleError, json } from "@/lib/auth";
import { sendEmail } from "@/lib/email";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email) throw new ApiError("Email is required", 422);

    const user = await queryOne<{ id: string; name: string }>(
      "SELECT id, name FROM users WHERE email = $1",
      [email]
    );

    // Always respond with a generic message to avoid account enumeration.
    const generic = {
      message: "If an account with that email exists, a password reset link has been sent.",
    };
    if (!user) return json(generic);

    const token = randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + 1000 * 60 * 60);
    await query(
      "UPDATE users SET reset_token = $1, reset_token_expires = $2 WHERE id = $3",
      [token, expires.toISOString(), user.id]
    );

    const origin = new URL(request.url).origin;
    const resetUrl = `${origin}/reset-password?token=${token}`;

    const result = await sendEmail({
      to: email,
      subject: "Reset your password",
      type: "password_reset",
      html: `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px">
        <h2 style="color:#4f46e5">Password reset</h2>
        <p>Hi ${user.name},</p>
        <p>Click the button below to reset your password. This link expires in 1 hour.</p>
        <p><a href="${resetUrl}" style="display:inline-block;background:#4f46e5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Reset password</a></p>
        <p style="font-size:12px;color:#64748b">If you did not request this, you can ignore this email.</p>
      </div>`,
    });

    return json({
      ...generic,
      // Exposed only when email delivery is not configured, to ease local setup.
      ...(result.skipped ? { resetUrl } : {}),
    });
  } catch (error) {
    return handleError(error);
  }
}
