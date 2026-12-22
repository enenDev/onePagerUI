// import { defineConfig } from "vite";
// import react from "@vitejs/plugin-react";
// // import path from "path";
// import tailwindcss from "@tailwindcss/vite";
// import { fileURLToPath, URL } from "node:url";

// // https://vite.dev/config/
// export default defineConfig({
//   plugins: [react(), tailwindcss()],
//   resolve: {
//     alias: {
//       // "@": path.resolve(__dirname, "./src"),
//       "@": fileURLToPath(new URL("./src", import.meta.url)),
//     },
//   },
// });

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// import path from "path";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // any request starting with /api gets proxied
      "api/v1": {
        target: "https://dev.onepager-bk.unileverservices.com", // your backend
        changeOrigin: true,
        secure: false, // set false if backend uses self-signed https
        // rewrite: (path) => path.replace(/^\/api/, ''), // uncomment to strip /api prefix
      },
    },
  },
  resolve: {
    alias: {
      // "@": path.resolve(__dirname, "./src"),
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
