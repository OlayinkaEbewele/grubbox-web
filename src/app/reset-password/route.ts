import { NextResponse } from "next/server";

/**
 * Where emailed password-reset links point: `/reset-password?token=…`.
 * Forms open as dialogs here rather than as pages of their own, so this hands
 * the token to the home page, where the sign-in dialog opens on "Choose a new
 * password".
 */
export function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const target = new URL("/", url);
  if (token) target.searchParams.set("reset_token", token);
  return NextResponse.redirect(target);
}
