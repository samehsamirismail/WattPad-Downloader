import hooks from 'eslint-plugin-react-hooks'
import ts from 'typescript-eslint'

const serverOnly = (names, message) => ({ 'no-restricted-imports': ['error', { patterns: [{ group: names, allowTypeImports: true, message }] }] })

export default ts.config(
  { ignores: ['**/node_modules/', '**/.next/', '**/next-env.d.ts', 'packages/core/src/db/types.ts', 'test-results/', 'playwright-report/'] },
  ts.configs.strict,
  { rules: {
    '@typescript-eslint/no-non-null-assertion': 'off',
    '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
  } },
  { files: ['apps/web/**/*.{ts,tsx}'], ...hooks.configs.flat.recommended },
  // ARCHITECTURE 5.2: only packages/core talks to the database, storage and Supabase.
  { files: ['apps/web/**/*.{ts,tsx}'], ignores: ['apps/web/proxy.ts', 'apps/web/lib/request.ts'],
    rules: serverOnly(['@app/core/db', '@app/core/storage', '@app/core/supabase', '@supabase/*', 'pg', 'kysely'], 'Call a function in packages/core instead.') },
  { files: ['apps/web/components/**/*.{ts,tsx}'], rules: serverOnly(['@app/core/*', '@supabase/*', 'pg', 'kysely'], 'Components run in the browser. Use @app/shared.') },
  { files: ['packages/shared/**/*.ts'], rules: { 'no-restricted-globals': ['error', { name: 'process', message: 'Shared code runs in the browser and reads no environment.' }], ...serverOnly(['@app/core/*'], 'Shared code runs in the browser.') } },
)
