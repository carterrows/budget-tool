/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }] }];
  },
  serverExternalPackages: ["better-sqlite3"]
};

module.exports = nextConfig;
