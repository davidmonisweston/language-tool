/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ["language.informededucation.com", "192.168.0.106"],
  experimental: {
    typedRoutes: true
  }
};

export default nextConfig;
