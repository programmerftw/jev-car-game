import { defineConfig, globalIgnores } from 'eslint/config';
import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';
export default defineConfig([...next, ...ts, {
  rules: { 'react-hooks/immutability': 'off', 'react-hooks/refs': 'off', 'react-hooks/set-state-in-effect': 'off' },
}, globalIgnores(['.next/**', 'coverage/**', 'test-results/**', 'playwright-report/**', 'next-env.d.ts'])]);
