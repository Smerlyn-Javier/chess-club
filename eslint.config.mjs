import tseslint from 'typescript-eslint'
export default tseslint.config({ignores:['.next/**','node_modules/**','src/generated/**','next-env.d.ts','test-results/**','playwright-report/**']},...tseslint.configs.recommended)
