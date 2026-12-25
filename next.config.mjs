const headers = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)" },
  // Browsers only listen to it over https.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];
export default {
  devIndicators: false,
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers }],
  // Each build is told apart, so a browser that keeps the app for when there is no connection knows when it is old.
  env: { NEXTO_BUILD: String(Date.now()) },
  // What the server sends of a section is always the same: the data is in the browser.
  experimental: { staleTimes: { dynamic: 300, static: 86_400 } },
};
