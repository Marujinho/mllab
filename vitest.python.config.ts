import { defineConfig } from 'vitest/config';

/** Roda o Python das aulas num Python local (MLLAB_PYTHON ou python3, com numpy/pandas/scikit-learn/matplotlib). */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['scripts/python.check.ts'],
    testTimeout: 120_000,
  },
});
