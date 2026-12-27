"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountScreen, AccountForm } from "@/components/account/AccountScreen";
import { Avatar } from "@/components/account/Avatar";
import { Field } from "@/components/ui/Field";
import { useAuth } from "@/lib/auth";
import { isApiError, messageOf } from "@/lib/api/errors";
import { AVATAR_PRESETS } from "@/lib/data/profile";
import { cn } from "@/lib/cn";

const CRUMBS = [
  { label: "Home", href: "/" },
  { label: "Your profile", href: "/profile" },
  { label: "Edit profile" },
];

export function EditProfileView() {
  return (
    <AccountScreen
      title="Edit profile"
      description="Your name and picture are shown to riders when they deliver your order."
      crumbs={CRUMBS}
    >
      <EditProfileForm />
    </AccountScreen>
  );
}

/**
 * Only mounted once AccountScreen has a session to show, so the fields start
 * from the saved details. Holding this state in the screen itself seeded it
 * before the session was read, and a direct visit opened an empty form whose
 * required fields then blocked saving.
 */
function EditProfileForm() {
  const router = useRouter();
  const { session, updateProfile } = useAuth();

  const [name, setName] = useState(session?.name ?? "");
  const [email, setEmail] = useState(session?.email ?? "");
  const [phone, setPhone] = useState(session?.phone ?? "");
  const [avatar, setAvatar] = useState<string | null>(session?.avatar ?? null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Preview the initial that would be derived from whatever is typed now,
  // rather than the one saved last time.
  const previewInitial = name.trim().charAt(0).toUpperCase() || "G";

  return (
    <AccountForm
      submitLabel="Save changes"
      pending={pending}
      error={error}
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        setError(null);
        setFieldErrors({});
        try {
          await updateProfile({ name, email, phone, avatar });
          router.push("/profile");
        } catch (failure) {
          const fields = isApiError(failure) ? failure.fields : {};
          if (Object.keys(fields).length > 0) setFieldErrors(fields);
          else setError(messageOf(failure));
          setPending(false);
        }
      }}
    >
      {/* Picture ------------------------------------------------------- */}
      <fieldset>
        <legend className="text-fg-muted mb-3 text-[13px] font-bold">
          Profile picture
        </legend>

        <div className="mb-4 flex items-center gap-4">
          <Avatar
            avatar={avatar}
            initial={previewInitial}
            className="size-16 flex-none"
            textClassName="text-[26px]"
          />
          <p className="text-fg-subtle text-[12.5px] leading-relaxed">
            Pick one of these for now — photo uploads arrive with the rest of
            the account backend.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {/* Using your initial is a real choice, so it's the first option. */}
          <button
            type="button"
            onClick={() => setAvatar(null)}
            aria-pressed={avatar === null}
            aria-label="Use your initial"
            className={cn(
              "flex size-11 items-center justify-center rounded-full border-2 transition-colors duration-150",
              avatar === null
                ? "border-primary"
                : "border-transparent hover:border-hairline",
            )}
          >
            <Avatar
              avatar={null}
              initial={previewInitial}
              className="size-9"
              textClassName="text-[15px]"
            />
          </button>

          {AVATAR_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setAvatar(preset)}
              aria-pressed={avatar === preset}
              aria-label={`Use ${preset} as your picture`}
              className={cn(
                "bg-surface-3 flex size-11 items-center justify-center rounded-full border-2 text-lg transition-colors duration-150",
                avatar === preset
                  ? "border-primary"
                  : "border-transparent hover:border-hairline",
              )}
            >
              {preset}
            </button>
          ))}
        </div>
      </fieldset>

      <Field
        label="Full name"
        name="name"
        required
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <FieldError message={fieldErrors.name} />
      <Field
        label="Email"
        name="email"
        type="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <FieldError message={fieldErrors.email} />
      <Field
        label="Phone number"
        name="phone"
        type="tel"
        required
        placeholder="080 1234 5678"
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
      />
      <FieldError message={fieldErrors.phone} />
    </AccountForm>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-danger -mt-3 text-[12.5px] font-semibold">
      {message}
    </p>
  );
}
