import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import del from 'rollup-plugin-delete'
import pkg from './package.json'
import { resolve } from 'path';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
  ],
  define: {
    'import.meta.env.APP_VERSION': JSON.stringify(pkg.version),
    'import.meta.env.APP_STATUS': JSON.stringify(pkg.appStatus)
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  build: {
    minify: 'esbuild',
    cssMinify: 'lightningcss',
    outDir: 'dist',
    assetsDir: 'assets',
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, 'src/index.js'),
      name: 'Vue3DDice',
      fileName: 'vue-3d-dice',
    },
    rollupOptions: {
      plugins: [
        del({
          targets: [
            'dist/**',
          ],
          runOnce: true
        })
      ],
      external: ['vue', 'three'],
      output: {
        exports: 'named',
        globals: {
          vue: 'Vue',
          three: 'THREE',
        },
      },
    },
    sourcemap: true
  },
})
