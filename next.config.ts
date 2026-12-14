import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
if (basePath && !/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(basePath)) {
  throw new Error("NEXT_PUBLIC_BASE_PATH must start with a slash and contain URL-safe path segments.");
}

export default {
  basePath,
  output: "export",
  trailingSlash: true,
  poweredByHeader: false,
  devIndicators: false,
} satisfies NextConfig;
