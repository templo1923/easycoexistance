/** @type {import('next').NextConfig} */
const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
console.log(
  `[build-env] CLERK_PUBLISHABLE_KEY=${pk ? `OK (len ${pk.length}, prefix ${pk.slice(0, 8)})` : "MISSING"}`
);
console.log(`[build-env] CLERK_SECRET_KEY=${process.env.CLERK_SECRET_KEY ? "OK" : "MISSING"}`);
console.log(`[build-env] DATABASE_URL=${process.env.DATABASE_URL ? "OK" : "MISSING"}`);
console.log(`[build-env] EASYCOEXISTENCE_API_KEY=${process.env.EASYCOEXISTENCE_API_KEY ? "OK" : "MISSING"}`);

const nextConfig = {
  reactStrictMode: true,
};

export default nextConfig;
