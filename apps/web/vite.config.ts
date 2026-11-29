import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import tsconfigPaths from 'vite-tsconfig-paths'

const market = process.env.MARKET === 'us' ? 'us' : 'vn'

export default defineConfig({
    define: {
        __MARKET__: JSON.stringify(market),
    },
    plugins: [tailwindcss(), reactRouter(), tsconfigPaths()],
    ssr: {
        noExternal: ['@truyen/shared'],
    },
})
