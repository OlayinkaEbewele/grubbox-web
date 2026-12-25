This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## External links

The app store badges and the footer’s social links stay hidden or show
"Coming soon" until their URLs are set. Add any of these to `.env` locally or
to the Vercel project settings, then redeploy:

| Variable | Used for |
| --- | --- |
| `NEXT_PUBLIC_IOS_APP_URL` | App Store badge (landing and rider pages) |
| `NEXT_PUBLIC_ANDROID_APP_URL` | Google Play badge |
| `NEXT_PUBLIC_INSTAGRAM_URL` | Footer social link |
| `NEXT_PUBLIC_X_URL` | Footer social link |
| `NEXT_PUBLIC_TIKTOK_URL` | Footer social link |

Each must be a full `https://` URL. Setting either app URL also switches the
landing and rider page copy from "coming soon" to "download".

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
