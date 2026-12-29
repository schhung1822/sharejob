import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // eslint-config-next 16 kéo eslint-plugin-react-hooks v7 và bật thêm bộ quy tắc của React Compiler.
    // Dự án chưa dùng React Compiler và mã hiện có (viết theo bộ quy tắc v5) vướng 306 chỗ ở 50 tệp,
    // nên tạm tắt đúng sáu quy tắc đang vướng để giữ nguyên mức kiểm tra như trước khi nâng Next.
    // `rules-of-hooks`, `exhaustive-deps` và các quy tắc mới khác của v7 vẫn bật.
    // Muốn bật lại: đổi từng dòng sang "warn", sửa dần rồi xoá dòng đó.
    rules: {
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/purity": "off",
      "react-hooks/immutability": "off",
      "react-hooks/static-components": "off",
      "react-hooks/use-memo": "off",
    },
  },
  globalIgnores(["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
