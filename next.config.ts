import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["ffmpeg-static"],
  // Runtime media belongs in Spaces or a mounted volume, never in the server bundle.
  outputFileTracingExcludes: { "/*": ["./storage/**/*"] },
  outputFileTracingIncludes: { "/api/media": ["./node_modules/ffmpeg-static/ffmpeg*", "./node_modules/ffmpeg-static/index.js"] },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default nextConfig;
