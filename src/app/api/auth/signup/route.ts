import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api/server";
import { CUSTOMER, startSession, type ApiTokens } from "@/lib/api/session";
import { apiDisabled, errorResponse, readBody } from "@/lib/api/respond";
import type { ApiCustomer } from "@/lib/api/customer";

/** Customer sign-up: creates the account and signs straight in. */
export async function POST(request: Request) {
  const disabled = apiDisabled();
  if (disabled) return disabled;

  try {
    const { name, email, phone, password } = await readBody<{
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
    }>(request);
    const data = await apiFetch<{ tokens: ApiTokens; customer: ApiCustomer }>("/auth/signup", {
      method: "POST",
      body: { name, email, phone, password },
    });
    await startSession(CUSTOMER, data.tokens);
    return NextResponse.json({ customer: data.customer }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
