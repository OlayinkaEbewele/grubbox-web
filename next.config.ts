import type { NextConfig } from "next";

/**
 * Set GRUBBOX_API_URL (e.g. https://grubbox-api-staging.onrender.com/v1) to use
 * the real API; leave it unset to run on the built-in mock data.
 */
const apiUrl = process.env.GRUBBOX_API_URL?.trim() || null;
const apiHost = apiUrl ? new URL(apiUrl) : null;

const nextConfig: NextConfig = {
  // Browser code only needs to know whether the API is on, never where it is.
  env: {
    NEXT_PUBLIC_API_ENABLED: apiUrl ? "1" : "",
  },

  async redirects() {
    return [
      // The listing moved to /browse; keep old links working.
      { source: "/restaurants", destination: "/browse", permanent: true },
    ];
  },

  images: {
    // Mock food photography. Replace with your own CDN when menus become real.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      // Uploaded photos are served by the API (`/files/{id}`).
      ...(apiHost
        ? [
            {
              protocol: apiHost.protocol.replace(":", "") as "http" | "https",
              hostname: apiHost.hostname,
              port: apiHost.port,
              pathname: "/**",
            },
          ]
        : []),
    ],
  },
};

export default nextConfig;
