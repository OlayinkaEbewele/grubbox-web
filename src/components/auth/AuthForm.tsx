"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ChevronLeftIcon } from "@/components/icons";
import { useAuth, type AuthMode } from "@/lib/auth";
import { API_ENABLED } from "@/lib/api/config";
import { bff } from "@/lib/api/browser";
import { isApiError, messageOf } from "@/lib/api/errors";
import { cn } from "@/lib/cn";

type Mode = AuthMode | "forgot";
type Tab = "login" | "signup";

const COPY: Record<Tab, { title: string; subtitle: string; cta: string }> = {
  login: {
    title: "Welcome back",
    subtitle: "Sign in to order from your favorite spots.",
    cta: "Sign in",
  },
  signup: {
    title: "Create your account",
    subtitle: "Join Grub Box and start ordering in minutes.",
    cta: "Create account",
  },
};

interface AuthFormProps {
  /** Which tab to open on. */
  initialMode?: AuthMode;
  /**
   * `h1` on the dedicated sign-in page, `h2` inside the dialog, where the page
   * already owns the h1.
   */
  headingLevel?: "h1" | "h2";
  /** Lets the dialog close itself once a session exists. */
  onSignedIn?: () => void;
  /** Wires the dialog's title to its `aria-labelledby`. */
  titleId?: string;
}

/** Field-level messages from the API, plus one for the form as a whole. */
interface Problems {
  fields: Record<string, string>;
  form: string | null;
  /** The API error code, for offering a way forward (e.g. EMAIL_TAKEN). */
  code?: string;
}

const NO_PROBLEMS: Problems = { fields: {}, form: null };

function problemsFrom(error: unknown): Problems {
  if (isApiError(error) && Object.keys(error.fields).length > 0) {
    return { fields: error.fields, form: null, code: error.code };
  }
  return { fields: {}, form: messageOf(error), code: isApiError(error) ? error.code : undefined };
}

/**
 * Sign in / sign up / forgot password / choose a new password. Shared by the
 * `/signin` page and the app-wide dialog so the two can't drift.
 */
export function AuthForm({
  initialMode = "login",
  headingLevel: Heading = "h1",
  onSignedIn,
  titleId,
}: AuthFormProps) {
  const { signIn, closeAuth, resetToken } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [problems, setProblems] = useState<Problems>(NO_PROBLEMS);
  const [pending, setPending] = useState(false);

  function switchTo(next: Mode) {
    setMode(next);
    setNotice(null);
    setProblems(NO_PROBLEMS);
  }

  async function run(action: () => Promise<void>) {
    setPending(true);
    setProblems(NO_PROBLEMS);
    setNotice(null);
    try {
      await action();
    } catch (error) {
      setProblems(problemsFrom(error));
    } finally {
      setPending(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;

    if (mode === "forgot") {
      await run(async () => {
        if (API_ENABLED) {
          await bff("/api/auth/password/forgot", {
            method: "POST",
            body: { email: email.trim() },
          });
        }
        setNotice(`If ${email.trim()} has an account, a reset link is on its way. It works for 15 minutes.`);
      });
      return;
    }

    if (mode === "reset") {
      await run(async () => {
        await bff("/api/auth/password/reset", {
          method: "POST",
          body: { token: resetToken, password },
        });
        setPassword("");
        switchTo("login");
        setNotice("Password changed. Sign in with your new password.");
      });
      return;
    }

    await run(async () => {
      await signIn(
        mode === "signup"
          ? { mode, email, password, name, phone }
          : { mode, email, password },
      );
      onSignedIn?.();
    });
  }

  function socialSignIn(provider: "Google" | "Apple", demoEmail: string) {
    if (API_ENABLED) {
      // The API answers 501 until the client IDs are configured.
      setProblems({
        fields: {},
        form: `${provider} sign-in isn’t available yet. Use your email instead.`,
      });
      return;
    }
    void signIn({ mode: "login", email: demoEmail }).then(() => onSignedIn?.());
  }

  if (mode === "forgot") {
    return (
      <>
        <BackButton onClick={() => switchTo("login")} />

        <Heading id={titleId} className="font-display mb-2 text-[26px]">
          Forgot password?
        </Heading>
        <p className="text-fg-subtle mb-6 text-sm leading-relaxed">
          Enter your email and we&rsquo;ll send you a link to reset your password.
        </p>

        <form onSubmit={submit} noValidate={API_ENABLED}>
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@email.com"
            required
            value={email}
            error={problems.fields.email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" size="lg" className="mt-5 w-full" disabled={pending}>
            {pending ? "Sending…" : "Send reset link"}
          </Button>
        </form>

        <Notice message={notice} />
        <FormError message={problems.form} />
      </>
    );
  }

  if (mode === "reset") {
    // Any refusal of the token itself (expired, already used, unknown) means
    // the only way on is a fresh link.
    const expired = problems.form !== null && problems.code !== "VALIDATION_FAILED";
    return (
      <>
        <Heading id={titleId} className="font-display mb-2 text-[26px]">
          Choose a new password
        </Heading>
        <p className="text-fg-subtle mb-6 text-sm leading-relaxed">
          Use at least 8 characters. You&rsquo;ll sign in with it from now on.
        </p>

        {resetToken ? (
          <form onSubmit={submit} noValidate>
            <PasswordField
              label="New password"
              autoComplete="new-password"
              value={password}
              error={problems.fields.password}
              onChange={setPassword}
            />
            <Button type="submit" size="lg" className="mt-5 w-full" disabled={pending}>
              {pending ? "Saving…" : "Save new password"}
            </Button>
          </form>
        ) : null}

        <FormError
          message={
            resetToken ? problems.form : "This reset link is incomplete. Ask for a new one."
          }
        />
        {(expired || !resetToken) && (
          <Button
            variant="outline"
            size="lg"
            className="mt-4 w-full"
            onClick={() => switchTo("forgot")}
          >
            Send a new link
          </Button>
        )}
      </>
    );
  }

  const copy = COPY[mode];
  const isSignup = mode === "signup";

  return (
    <>
      <div
        role="tablist"
        aria-label="Account access"
        className="bg-surface-3 mb-6 flex w-full rounded-full p-1.25"
      >
        {(["login", "signup"] as const).map((value) => {
          const selected = mode === value;
          return (
            <button
              key={value}
              role="tab"
              aria-selected={selected}
              onClick={() => switchTo(value)}
              className={cn(
                "flex-1 rounded-full py-2.5 text-sm font-extrabold transition-colors duration-200",
                selected ? "bg-primary text-canvas" : "text-fg-muted hover:text-fg",
              )}
            >
              {value === "login" ? "Sign in" : "Sign up"}
            </button>
          );
        })}
      </div>

      <Heading id={titleId} className="font-display mb-1.5 text-[26px]">
        {copy.title}
      </Heading>
      <p className="text-fg-subtle mb-6 text-sm">{copy.subtitle}</p>

      {/* The API's messages are clearer than the browser's own bubbles, so
          with the API on they replace them. */}
      <form onSubmit={submit} noValidate={API_ENABLED}>
        <div className="mb-5 flex flex-col gap-4">
          {isSignup && (
            <>
              <Field
                label="Full name"
                name="name"
                autoComplete="name"
                placeholder="Adaeze Okafor"
                required
                value={name}
                error={problems.fields.name}
                onChange={(event) => setName(event.target.value)}
              />
              <Field
                label="Phone number"
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="080 1234 5678"
                required
                value={phone}
                error={problems.fields.phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </>
          )}

          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@email.com"
            required
            value={email}
            error={problems.fields.email}
            onChange={(event) => setEmail(event.target.value)}
          />

          <PasswordField
            label="Password"
            autoComplete={isSignup ? "new-password" : "current-password"}
            value={password}
            error={problems.fields.password}
            onChange={setPassword}
            action={
              !isSignup && (
                <button
                  type="button"
                  onClick={() => switchTo("forgot")}
                  className="text-primary hover:text-primary-light text-[12.5px] font-bold transition-colors"
                >
                  Forgot?
                </button>
              )
            }
          />
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? (isSignup ? "Creating account…" : "Signing in…") : copy.cta}
        </Button>
      </form>

      <FormError
        message={problems.form}
        action={
          problems.code === "EMAIL_TAKEN" ? (
            <button
              type="button"
              onClick={() => switchTo("login")}
              className="text-primary hover:text-primary-light font-bold underline-offset-2 hover:underline"
            >
              Go to sign in
            </button>
          ) : null
        }
      />
      <Notice message={notice} />

      <div className="my-5 flex items-center gap-3">
        <span className="bg-hairline h-px flex-1" />
        <span className="text-fg-subtle text-xs font-semibold">or continue with</span>
        <span className="bg-hairline h-px flex-1" />
      </div>

      <div className="flex gap-3">
        <SocialButton label="Google" onClick={() => socialSignIn("Google", "you@gmail.com")}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.5c-.2 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.2s2.7-6.2 6-6.2c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.2 12 2.2 6.9 2.2 2.7 6.4 2.7 12s4.2 9.8 9.3 9.8c5.4 0 9-3.8 9-9.1 0-.6-.1-1.1-.2-1.6z"
            />
          </svg>
        </SocialButton>

        <SocialButton label="Apple" onClick={() => socialSignIn("Apple", "you@icloud.com")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M16.4 1.6c.1 1.1-.3 2.1-1 2.9-.7.8-1.8 1.4-2.9 1.3-.1-1 .4-2.1 1-2.8.7-.8 1.9-1.4 2.9-1.4zM19.8 17c-.5 1.1-.7 1.6-1.4 2.6-.9 1.4-2.2 3.1-3.8 3.1-1.4 0-1.8-.9-3.7-.9-1.9 0-2.4.9-3.7.9-1.6 0-2.8-1.5-3.7-2.9C1.4 17 .8 12.9 2.4 10.3c.9-1.5 2.4-2.4 4-2.4 1.4 0 2.3 1 3.5 1 1.1 0 1.9-1 3.6-1 1.3 0 2.7.7 3.7 2-3.2 1.7-2.7 6.2 1.6 7.1z" />
          </svg>
        </SocialButton>
      </div>

      {/* Restaurant owners land here from the header's "Sign in" too. */}
      <p className="text-fg-muted mt-5 text-center text-[13px]">
        Run a restaurant?{" "}
        <Link
          href="/partner/signin"
          onClick={closeAuth}
          className="text-primary hover:text-primary-light font-bold"
        >
          Partner sign in
        </Link>
      </p>

      {/* Without the API, say plainly that no account exists anywhere. */}
      {!API_ENABLED && (
        <p className="text-fg-subtle mt-5 text-center text-[11.5px] leading-relaxed">
          Demo sign-in: no account is created and nothing is sent anywhere. The
          session is kept in this browser until you log out.
        </p>
      )}
    </>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-fg-muted hover:text-fg mb-4.5 flex items-center gap-1.5 text-[13px] font-bold transition-colors"
    >
      <ChevronLeftIcon size={14} />
      Back to sign in
    </button>
  );
}

function Notice({ message }: { message: string | null }) {
  return (
    <p
      aria-live="polite"
      className={cn(
        "text-accent text-center text-[12.5px] font-semibold",
        message ? "mt-4" : "sr-only",
      )}
    >
      {message ?? ""}
    </p>
  );
}

function FormError({
  message,
  action,
}: {
  message: string | null;
  action?: React.ReactNode;
}) {
  return (
    <p
      role="alert"
      className={cn(
        "text-danger text-center text-[13px] font-semibold leading-relaxed",
        message ? "mt-4" : "sr-only",
      )}
    >
      {message ?? ""} {message && action}
    </p>
  );
}

function SocialButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-surface border-hairline text-fg hover:border-primary flex flex-1 items-center justify-center gap-2 rounded-[14px] border-2 py-3 text-[13.5px] font-bold transition-colors duration-150 active:scale-98"
    >
      {children}
      {label}
    </button>
  );
}

const INPUT =
  "bg-surface-3 text-fg placeholder:text-fg-subtle focus:border-primary w-full rounded-[14px] border-2 px-4 py-3.25 text-sm outline-none transition-colors duration-150";

interface FieldProps extends React.ComponentProps<"input"> {
  label: string;
  error?: string;
}

function Field({ label, error, name, ...props }: FieldProps) {
  const errorId = error ? `auth-${name}-error` : undefined;
  return (
    <label className="block">
      <span className="text-fg-muted mb-1.5 block text-[13px] font-bold">{label}</span>
      <input
        type="text"
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={cn(INPUT, error ? "border-danger" : "border-hairline")}
        {...props}
      />
      <FieldError id={errorId} message={error} />
    </label>
  );
}

function PasswordField({
  label,
  autoComplete,
  value,
  error,
  onChange,
  action,
}: {
  label: string;
  autoComplete: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  action?: React.ReactNode;
}) {
  const errorId = error ? "auth-password-error" : undefined;
  // The "Forgot?" action sits beside the label, not inside it: a button
  // inside a <label> becomes the thing the label names, which left the
  // password box unnamed and made clicking "Password" open "Forgot?".
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor="auth-password" className="text-fg-muted text-[13px] font-bold">
          {label}
        </label>
        {action}
      </div>
      <input
        id="auth-password"
        type="password"
        name="password"
        placeholder="••••••••"
        required
        minLength={autoComplete === "new-password" ? 8 : undefined}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={cn(INPUT, error ? "border-danger" : "border-hairline")}
      />
      <FieldError id={errorId} message={error} />
    </div>
  );
}

function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <span id={id} className="text-danger mt-1.5 block text-[12.5px] font-semibold">
      {message}
    </span>
  );
}
