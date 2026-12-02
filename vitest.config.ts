import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@contract": fileURLToPath(new URL("./contract", import.meta.url)),
    },
  },
  test: {
    exclude: ["node_modules/**", "dist/**", "server/**"],
  },
});
