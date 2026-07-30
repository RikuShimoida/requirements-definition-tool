import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // ビルド済み dist ではなくソースを直接テストする
      "@rdt/core": fileURLToPath(new URL("./packages/core/src/index.ts", import.meta.url)),
      "@rdt/github": fileURLToPath(new URL("./packages/github/src/index.ts", import.meta.url)),
      "@rdt/ai": fileURLToPath(new URL("./packages/ai/src/index.ts", import.meta.url)),
    },
  },
  test: {
    include: ["packages/*/src/**/*.test.ts"],
    environment: "node",
  },
});
