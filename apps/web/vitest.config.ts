import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

export default defineConfig({
    define: {
        __MARKET__: JSON.stringify(process.env.MARKET === 'us' ? 'us' : 'vn'),
    },
    plugins: [tsconfigPaths()],
    test: {
        include: ['app/**/*.test.ts'],
        environment: 'node',
    },
})
