import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
// Every page is built; functions/ (the MCP and APIs) deploy beside dist as Pages Functions.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": at("./src") } },
  build: { rollupOptions: { input: { index: at("./index.html"), app: at("./app.html"), login: at("./login.html"), telegram: at("./-/telegram/index.html"), oauth: at("./-/oauth/index.html") } } },
});
