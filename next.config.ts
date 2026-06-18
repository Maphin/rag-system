import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  serverExternalPackages: [
    "pdf-parse",
    "@huggingface/transformers",
    "onnxruntime-node",
  ],
};

export default nextConfig;
