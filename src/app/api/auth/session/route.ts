import { NextResponse } from "next/server";
import { authedRaw, CUSTOMER } from "@/lib/api/session";
import { readJson } from "@/lib/api/server";
import { apiDisabled, errorResponse } from "@/lib/api/respond";
import type { ApiCustomer } from "@/lib/api/customer";

/**
 * Who's signed in, checked with the API on every call. `{ customer: null }`
 * when nobody is (or the session has ended), rather than a 401, because
 * "signed out" is a normal answer here.
 */
export async function GET() {
  const disabled = apiDisabled();
  if (disabled) return disabled;

  try {
    const response = await authedRaw(CUSTOMER, "/me");
    if (!response || response.status === 401) {
      return NextResponse.json({ customer: null });
    }
    const customer = await readJson<ApiCustomer>(response);
    return NextResponse.json({ customer });
  } catch (error) {
    return errorResponse(error);
  }
}
