import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api/server";
import { CUSTOMER, startSession, type ApiTokens } from "@/lib/api/session";
import { apiDisabled, errorResponse, readBody } from "@/lib/api/respond";
import type { ApiCustomer } from "@/lib/api/customer";

/** Customer sign-in: exchanges email + password for a session cookie. */
export async function POST(request: Request) {
  const disabled = apiDisabled();
  if (disabled) return disabled;

  try {
    const { email, password } = await readBody<{ email?: string; password?: string }>(request);
    const data = await apiFetch<{ tokens: ApiTokens; customer: ApiCustomer }>("/auth/login", {
      method: "POST",
      body: { email, password },
    });
    await startSession(CUSTOMER, data.tokens);
    return NextResponse.json({ customer: data.customer });
  } catch (error) {
    return errorResponse(error);
  }
}
