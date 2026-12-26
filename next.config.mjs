import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const headers = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)" },
  // Whoever has the link can come in, but search engines do not show it.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  // Browsers only listen to it over https.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];
export default {
  poweredByHeader: false,
  // The address of each image of art/ carries its version.
  headers: async () => [{ source: "/:path*", headers }, { source: "/art/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }],
  // Each build is told apart, so a browser that keeps the app for when there is no connection knows when it is old.
  env: { NEXTO_BUILD: String(Date.now()), APP_VERSION: version },
  // What the server sends of a section is always the same: the data is in the browser.
  experimental: { staleTimes: { dynamic: 300, static: 86_400 } },
};
