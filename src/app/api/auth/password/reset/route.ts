import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api/server";
import { apiDisabled, errorResponse, readBody } from "@/lib/api/respond";

/** Sets a new password from an emailed reset link (valid 15 minutes). */
export async function POST(request: Request) {
  const disabled = apiDisabled();
  if (disabled) return disabled;

  try {
    const { token, password } = await readBody<{ token?: string; password?: string }>(request);
    await apiFetch("/auth/password/reset", { method: "POST", body: { token, password } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
