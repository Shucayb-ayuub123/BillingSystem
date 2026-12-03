import { handleError, json } from "@/lib/auth";
import { getSession } from "@/lib/session";

export async function GET() {
  try {
    const session = await getSession();
    return json({ user: session });
  } catch (error) {
    return handleError(error);
  }
}
