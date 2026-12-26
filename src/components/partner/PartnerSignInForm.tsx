"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ChevronLeftIcon, GrubMark } from "@/components/icons";
import { usePartnerAuth } from "@/lib/partner";
import { cn } from "@/lib/cn";

/*
 * Inputs and buttons share one radius (14px) and one focus treatment, so the
 * form reads as a single set of controls. Placeholders and helper text use
 * the lighter `fg-faint` / `fg-muted` greys: the default `fg-subtle` washes
 * out on a bright kitchen tablet.
 */
const INPUT =
  "border-hairline bg-surface-3 text-fg placeholder:text-fg-faint w-full rounded-[14px] border-2 px-4 py-3.25 text-sm outline-none transition-colors duration-150 hover:border-white/20 focus:border-primary focus-visible:outline-none";

const PRIMARY =
  "bg-primary text-canvas w-full rounded-[14px] px-6 py-3.5 text-[15px] font-extrabold shadow-[0_5px_0_var(--color-primary-deep)] transition-[box-shadow,transform,background-color] duration-150 hover:bg-primary-light hover:shadow-[0_3px_0_var(--color-primary-deep)] active:translate-y-[2px] active:shadow-[0_1px_0_var(--color-primary-deep)] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-primary";

const SECONDARY =
  "border-hairline bg-surface text-fg w-full rounded-[14px] border-2 px-6 py-3.25 text-sm font-extrabold transition-colors duration-150 hover:border-primary hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-primary";

export function PartnerSignInForm() {
  const router = useRouter();
  const { signIn, signInDemo } = usePartnerAuth();
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const passwordId = useId();
  const errorId = useId();

  if (mode === "forgot") {
    return (
      <div className="w-full max-w-[420px]">
        <button
          type="button"
          onClick={() => {
            setMode("signin");
            setResetSent(false);
          }}
          className="text-fg-muted hover:text-fg mb-5 flex items-center gap-1.5 rounded-md text-[13px] font-bold transition-colors"
        >
          <ChevronLeftIcon size={14} />
          Back to sign in
        </button>
        <h1 className="font-display mb-2 text-[30px] leading-tight">Reset your password</h1>
        <p className="text-fg-muted mb-6 text-sm leading-relaxed">
          Enter your work email and we&rsquo;ll send you a link to set a new one.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setResetSent(true);
          }}
          className="flex flex-col gap-4"
        >
          <label className="block">
            <span className="text-fg-muted mb-1.5 block text-[13px] font-bold">Work email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="kitchen@restaurant.com"
              className={INPUT}
            />
          </label>
          <button type="submit" className={PRIMARY}>
            Send reset link
          </button>
        </form>
        <p aria-live="polite" className="text-accent mt-4 text-center text-[13px] font-semibold">
          {resetSent ? `If ${email} has a restaurant account, a reset link is on its way.` : ""}
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[420px]">
      <p className="bg-surface-3 border-hairline text-fg-muted mb-5 inline-flex items-center gap-2 rounded-full border-2 py-1 pr-3 pl-1 text-[12px] font-extrabold tracking-wide uppercase">
        <span className="bg-primary text-canvas flex size-6 items-center justify-center rounded-full">
          <GrubMark size={13} />
        </span>
        Partner portal
      </p>

      <h1 className="font-display mb-2 text-[30px] leading-tight">Partner sign in</h1>
      <p className="text-fg-muted mb-7 text-sm leading-relaxed">
        Sign in to your kitchen dashboard to manage orders, menu, and payouts.
      </p>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          const result = signIn(email, remember);
          if (!result.ok) {
            setError(true);
            return;
          }
          router.push("/partner/dashboard");
        }}
        className="flex flex-col gap-4"
      >
        <label className="block">
          <span className="text-fg-muted mb-1.5 block text-[13px] font-bold">Work email</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError(false);
            }}
            aria-invalid={error || undefined}
            aria-describedby={error ? errorId : undefined}
            placeholder="kitchen@restaurant.com"
            className={cn(INPUT, error && "border-danger")}
          />
        </label>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor={passwordId} className="text-fg-muted text-[13px] font-bold">
              Password
            </label>
            <button
              type="button"
              onClick={() => setMode("forgot")}
              className="text-primary hover:text-primary-light rounded-md text-[12.5px] font-bold transition-colors"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <input
              id={passwordId}
              type={showPassword ? "text" : "password"}
              name="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              className={cn(INPUT, "pr-12")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="text-fg-muted hover:text-fg hover:bg-surface absolute top-1/2 right-2 flex size-9 -translate-y-1/2 items-center justify-center rounded-[10px] transition-colors"
            >
              <EyeIcon crossed={showPassword} />
            </button>
          </div>
        </div>

        <label className="text-fg-muted flex cursor-pointer items-center gap-2.5 self-start text-[13px] font-semibold select-none">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
            className="accent-primary size-4 cursor-pointer"
          />
          Keep me signed in
        </label>

        {error && (
          <p id={errorId} role="alert" className="text-danger text-[13px] leading-relaxed font-semibold">
            There&rsquo;s no restaurant account for that email.{" "}
            <Link href="/partner/apply" className="underline underline-offset-2">
              Sign up your restaurant
            </Link>{" "}
            or try the demo below.
          </p>
        )}

        <button type="submit" className={cn(PRIMARY, "mt-1")}>
          Sign in to dashboard
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <span className="bg-hairline h-px flex-1" />
        <span className="text-fg-faint text-xs font-semibold">or look around first</span>
        <span className="bg-hairline h-px flex-1" />
      </div>

      <button
        type="button"
        onClick={() => {
          signInDemo(remember);
          router.push("/partner/dashboard");
        }}
        className={SECONDARY}
      >
        Try Bukka Hut demo
      </button>
      <p className="text-fg-faint mt-2.5 text-center text-[11.5px] leading-relaxed">
        A sample kitchen with live orders. Demo only — nothing is sent anywhere.
      </p>

      <p className="text-fg-muted mt-7 text-center text-[13.5px]">
        New to Grub Box?{" "}
        <Link href="/partner/apply" className="text-primary hover:text-primary-light font-bold">
          Sign up your restaurant
        </Link>
      </p>
    </div>
  );
}

function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <path d="M4 4l16 16" />}
    </svg>
  );
}
