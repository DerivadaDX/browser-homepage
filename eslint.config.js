module.exports = [
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 11,
      sourceType: 'module',
      globals: {
        document: 'readonly',
        window: 'readonly',
      },
    },
    rules: {},
  },
];
