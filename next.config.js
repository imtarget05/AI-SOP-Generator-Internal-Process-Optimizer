/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["@anthropic-ai/sdk", "@notionhq/client"],
};

module.exports = nextConfig;
