
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const preloadFilmsRoute: Plugin = {
  name: 'rewind-films-route-preload',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const films = Object.values(bundle ?? {}).find(output =>
        output.type === 'chunk' && output.isDynamicEntry && output.facadeModuleId?.endsWith('/src/pages/Search.tsx')
      )
      if (!films || films.type !== 'chunk') return html
      const styles = [...(films.viteMetadata?.importedCss ?? [])].join(' ')
      return html.replace('<script id="rewind-hero-preload">', () =>
        `<script id="rewind-hero-preload" data-films-module="${films.fileName}" data-films-styles="${styles}">`
      )
    },
  },
}

export default defineConfig(({ mode }) => {
  // Vite loads .env files after evaluating its config, so explicitly load the
  // local variables needed to set up the dev server's API proxy.
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  const basePath = env.VITE_BASE_PATH || '/'
  const publicBase = basePath.endsWith('/') ? basePath : `${basePath}/`

  return {
    base: basePath,
    plugins: [react(), {
      name: 'rewind-html',
      transformIndexHtml(html, { server }) {
        // An HTTP development server cannot answer upgraded asset requests.
        const servedHtml = server && !server.config.server.https
          ? html.replace('; upgrade-insecure-requests', '')
          : html
        if (env.VITE_PUBLIC_CATALOG_ONLY === 'true') {
          return servedHtml.replace(/\s*<link(?=[^>]*font-awesome[^>]*all\.min\.css)[^>]*>/i, '')
        }
        return servedHtml
      },
      generateBundle(_options, bundle) {
        if (publicBase === '/') return
        for (const output of Object.values(bundle)) {
          if (output.type === 'chunk') {
            output.code = output.code.replace(/(["'`])\/images\//g, `$1${publicBase}images/`)
          } else if (output.type === 'asset' && output.fileName.endsWith('.css')) {
            const css = typeof output.source === 'string'
              ? output.source
              : new TextDecoder().decode(output.source)
            output.source = css.replace(/url\((["']?)\/images\//g, `url($1${publicBase}images/`)
          }
        }
      },
    }, preloadFilmsRoute],
    server: {
      // The API dev CORS allowlist includes 5173 and 5174, not Vite's next free port.
      port: Number(env.VITE_DEV_PORT || 5173),
      strictPort: true,
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8081',
          changeOrigin: true,
        },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('/node_modules/')) return undefined
            if (id.includes('/node_modules/@supabase/')) return 'supabase-vendor'
            if (/\/node_modules\/(react|react-dom|react-router-dom|scheduler|@remix-run\/router)\//.test(id)) return 'react-vendor'
            return 'vendor'
          },
        },
      },
    },
  }
})
