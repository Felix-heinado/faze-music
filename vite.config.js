import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue2';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '~@': fileURLToPath(new URL('./src', import.meta.url)),
        vue: 'vue/dist/vue.runtime.esm.js',
      },
      extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.vue'],
    },
    define: {
      'process.env.IS_ELECTRON': 'false',
      'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
      'process.env.VUE_APP_NETEASE_API_URL': JSON.stringify(env.VITE_API_URL || '/api'),
      'process.env.VUE_APP_REAL_IP': 'undefined',
      'process.env.VUE_APP_LASTFM_API_KEY': 'undefined',
      'process.env.VUE_APP_LASTFM_API_SHARED_SECRET': 'undefined',
      'process.platform': JSON.stringify('web'),
      'process.env': '{}',
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: true } },
    },
    build: { sourcemap: false, chunkSizeWarningLimit: 1200, commonjsOptions: { requireReturnsDefault: 'preferred' } },
    css: { preprocessorOptions: { scss: { silenceDeprecations: ['legacy-js-api', 'import', 'global-builtin', 'color-functions'] } } },
  };
});
