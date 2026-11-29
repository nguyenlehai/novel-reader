import antfu from '@antfu/eslint-config'

export default antfu({
    type: 'app',
    stylistic: {
        indent: 4,
        quotes: 'single',
    },
    typescript: true,
    react: true,
    vue: false,
    jsonc: false,
    yaml: false,
    ignores: [
        '.claude/**',
        '**/build',
        '**/.react-router',
        '**/.wrangler',
        '**/public',
        '**/*.md',
        '**/data/seed-*.json',
    ],
    rules: {
        'no-console': 'off',
        'ts/consistent-type-definitions': ['error', 'type'],
        'n/prefer-global/process': ['error', 'always'],
        'react-refresh/only-export-components': 'off',
        'react-hooks-extra/no-direct-set-state-in-use-effect': 'off',
        'react-dom/no-dangerously-set-innerhtml': 'off',
        'style/jsx-one-expression-per-line': 'off',
        'style/brace-style': 'off',
        'style/arrow-parens': 'off',
        'style/multiline-ternary': 'off',
    },
}, {
    // Worker and shared packages run their tests with the built-in `node --test` runner.
    files: ['apps/api/**/*.ts', 'packages/shared/test/**/*.ts'],
    rules: {
        'test/no-import-node-test': 'off',
    },
})
