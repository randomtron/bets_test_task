import tseslint from 'typescript-eslint';

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: ['src/**/*.ts'],
  })),
  {
    files: ['test/**/*.js'],
    rules: { 'no-unused-vars': 'error', 'no-unreachable': 'error' },
  },
];
