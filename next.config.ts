import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the dev server be opened from the LAN IP (e.g. a phone on the same Wi-Fi).
  allowedDevOrigins: ["192.168.0.101", "100.75.231.11"],
};

export default nextConfig;
