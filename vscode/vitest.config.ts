import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // `.spec.ts`, não `.test.ts`: o `claude plugin test` da raiz roda todo `*.test.ts(x)` do
    // repositório, e estes testes são da extensão (vitest), não do mod.
    include: ['tests/**/*.spec.ts', 'tests/**/*.spec.tsx'],
    environment: 'node',
  },
})
