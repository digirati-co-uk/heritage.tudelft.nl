import { withContentlayer } from "next-contentlayer";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  ...(process.env.NEXT_PUBLIC_LIVE_IIIF_PREVIEW === "1" && {
    experimental: { turbopackFileSystemCacheForBuild: true },
  }),
  transpilePackages: ["@repo/ui"],
  typescript: {
    ignoreBuildErrors: true,
  },
  async redirects() {
    return [
      {
        source: "/:locale/collections/museumcollectie",
        destination: "/:locale/collections",
        permanent: true,
      },
      {
        source: "/:locale/manifests/:manifest",
        destination: "/:locale/objects/:manifest",
        permanent: true,
      },
    ];
  },
};

const withNextIntl = createNextIntlPlugin();

// Netlify runs the webpack plugin even when the search step already
// generated content. Keep the plugin for development and ordinary builds.
const preparedPreview =
  process.env.NEXT_PUBLIC_LIVE_IIIF_PREVIEW === "1" && process.env.DELFT_CONTENT_READY === "1";
export default withNextIntl(preparedPreview ? nextConfig : withContentlayer(nextConfig));
