import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api/server";
import { apiDisabled, errorResponse, readBody } from "@/lib/api/respond";

/** Sends a reset link if the email has an account. Never says whether it does. */
export async function POST(request: Request) {
  const disabled = apiDisabled();
  if (disabled) return disabled;

  try {
    const { email } = await readBody<{ email?: string }>(request);
    await apiFetch("/auth/password/forgot", { method: "POST", body: { email } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
