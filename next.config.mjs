/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@napi-rs/canvas"]
};

export default nextConfig;
