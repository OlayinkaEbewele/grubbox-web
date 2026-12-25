/**
 * Links to things that live outside this site: the mobile apps and the social
 * accounts. None of them exist yet, so each comes from an env var and is null
 * until it's set. Components hide a link, or mark it "coming soon", while
 * it's null rather than pointing at a page that 404s. Set the variable and
 * redeploy, and the link appears with no code change.
 */

function url(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && /^https?:\/\//.test(trimmed) ? trimmed : null;
}

export const APP_LINKS = {
  ios: url(process.env.NEXT_PUBLIC_IOS_APP_URL),
  android: url(process.env.NEXT_PUBLIC_ANDROID_APP_URL),
};

/** True once at least one store listing is live. */
export const APPS_AVAILABLE = Boolean(APP_LINKS.ios || APP_LINKS.android);

export const SOCIAL_LINKS = [
  { label: "Instagram", href: url(process.env.NEXT_PUBLIC_INSTAGRAM_URL) },
  { label: "X (Twitter)", href: url(process.env.NEXT_PUBLIC_X_URL) },
  { label: "TikTok", href: url(process.env.NEXT_PUBLIC_TIKTOK_URL) },
].filter((social): social is { label: string; href: string } => social.href !== null);
