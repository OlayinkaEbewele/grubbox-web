import { NextResponse } from "next/server";
import { CUSTOMER, endSession } from "@/lib/api/session";
import { apiDisabled, errorResponse } from "@/lib/api/respond";

export async function POST() {
  const disabled = apiDisabled();
  if (disabled) return disabled;

  try {
    await endSession(CUSTOMER);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
