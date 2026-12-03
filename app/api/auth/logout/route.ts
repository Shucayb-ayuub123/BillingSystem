import { handleError, json } from "@/lib/auth";
import { destroySession } from "@/lib/session";

export async function POST() {
  try {
    await destroySession();
    return json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
