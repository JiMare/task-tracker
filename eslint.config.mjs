import nextTypescript from "eslint-config-next/typescript";
import { defineConfig } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig([...nextTypescript, {
    extends: [...nextCoreWebVitals],
}, {
    ignores: ["node_modules/**", ".next/**", ".next-test/**", "playwright-report/**", "test-results/**", "out/**", "build/**", "next-env.d.ts"]
}]);
