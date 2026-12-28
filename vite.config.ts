import path from "path"
import fs from "fs"
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import license from 'rollup-plugin-license'
import { SITE, SITE_PLACEHOLDERS } from './shared/site.ts'
import { cityNames } from './shared/cities.ts'

const SITE_PLACEHOLDER = /%(SITE_[A-Z_]+)%/g

/** `shared/site.ts` values plus the city list, so the public files never keep a copy of it. */
const PLACEHOLDERS: Record<string, string> = { ...SITE_PLACEHOLDERS, SITE_CITIES: cityNames('and'), SITE_CITIES_CS: cityNames('a') }

/** Licences a bundled dependency may carry; anything else fails the build. */
const ALLOWED_LICENSES = '(MIT OR ISC OR BSD-2-Clause OR BSD-3-Clause OR Apache-2.0 OR 0BSD OR Unlicense OR OFL-1.1)'

interface LicenseNotice { name: string | null; version: string | null; license: string | null; licenseText: string | null }

/** Fonts vendored into the repository rather than installed as packages; the OFL requires their licence to travel with them. */
const VENDORED_FONTS = [
  { name: 'Allo', licenseFile: 'src/assets/fonts/allo/OFL.txt' },
  { name: 'Allo SemiBold (map label glyphs)', licenseFile: 'public/fonts/allo-crisp/OFL.txt' },
]

const vendoredFontNotice = ({ name, licenseFile }: (typeof VENDORED_FONTS)[number]): LicenseNotice =>
  ({ name, version: null, license: 'OFL-1.1', licenseText: fs.readFileSync(path.resolve(import.meta.dirname, licenseFile), 'utf8') })

/** THIRD_PARTY_LICENSES.txt: every bundled package and vendored font with its full licence text. */
const thirdPartyNotices = (bundled: LicenseNotice[]): string =>
  [...bundled, ...VENDORED_FONTS.map(vendoredFontNotice)]
    .map((dep) => `${dep.name}${dep.version ? ` ${dep.version}` : ''} (${dep.license})\n\n${dep.licenseText?.trim() ?? ''}`)
    .join('\n\n---\n\n')

const fillSitePlaceholders = (text: string): string =>
  text.replace(SITE_PLACEHOLDER, (_match, key: string) => {
    const value = PLACEHOLDERS[key]
    if (value === undefined) throw new Error(`Unknown placeholder %${key}%; add it to SITE_PLACEHOLDERS in shared/site.ts`)
    return value
  })

/** Text files under `dir`, relative to it. */
const textFilesIn = (dir: string): string[] =>
  fs.readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => /(\.(txt|json|html|xml)|_headers|_redirects)$/.test(file) && fs.statSync(path.join(dir, file)).isFile())

/** Fills `shared/site.ts` values into index.html and the copied public files. */
const siteTemplate = (): Plugin => {
  let outDir = 'dist'
  let publicDir = 'public'
  return {
    name: 'site-template',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
      publicDir = config.publicDir
    },
    transformIndexHtml: { order: 'pre', handler: fillSitePlaceholders },
    writeBundle() {
      for (const file of textFilesIn(publicDir)) {
        const target = path.join(outDir, file)
        const text = fs.readFileSync(target, 'utf8')
        if (text.includes('%SITE_')) fs.writeFileSync(target, fillSitePlaceholders(text))
      }
    },
  }
}

export default defineConfig({
  server: {
    proxy: {
      // Dev-only relay for DPMP_REALTIME_URL (bound by `npm run dev`): egov.presov.sk offers only legacy TLS ciphers local workerd rejects.
      '/__dev/dpmp.csv': {
        target: 'https://egov.presov.sk',
        changeOrigin: true,
        rewrite: () => '/geodatakatalog/dpmp.csv',
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      "@shared": path.resolve(import.meta.dirname, "./shared"),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    siteTemplate(),
    license({
      thirdParty: {
        includePrivate: false,
        allow: { test: ALLOWED_LICENSES, failOnUnlicensed: true, failOnViolation: true },
        output: { file: path.resolve(import.meta.dirname, 'dist', SITE.THIRD_PARTY_LICENSES_FILE), template: thirdPartyNotices },
      },
    }),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.png'],
      // Icons, favicon and iOS launch screens come from pwa-assets.config.ts; their <link> tags are injected into index.html.
      pwaAssets: {
        config: true,
        overrideManifestIcons: true,
      },
      manifest: {
        id: '/',
        name: SITE.INSTALL_NAME,
        short_name: SITE.INSTALL_SHORT_NAME,
        description: 'Real-time Public Transport Visualization',
        theme_color: '#191d24',
        background_color: '#000000',
        display: 'standalone',
      },
      workbox: {
        // Admin pages load on demand; precaching them would ship them to every installed PWA.
        globIgnores: ['**/AdminRoutes-*'],
        importScripts: ['/push-sw.js'],
        // Generated icons aren't picked up by includeManifestIcons; #boot-splash (512) and notifications (192) need them offline.
        // The UI font and the labels' glyphs every user needs (Latin and Czech/Slovak letters) install with the app; other ranges load on use.
        globPatterns: ['**/*.{js,css,html}', 'pwa-*.png', 'apple-touch-icon-*.png', 'favicon.ico', 'fonts/*/0-255.pbf', 'fonts/*/256-511.pbf', 'assets/*.woff2'],
        navigateFallback: '/',
        navigateFallbackDenylist: [/^\/admin/, /^\/mcp/, /^\/api/, /^\/cdn-cgi/, /\.well-known/, /manifest\.webmanifest$/, /\.json$/, /\.xml$/, /\.txt$/],
        manifestTransforms: [
          (manifestEntries) => {
            const manifest = manifestEntries.map((entry) => {
              if (entry.url === 'index.html') {
                entry.url = '/';
              }
              return entry;
            });
            return { manifest, warnings: [] };
          }
        ],
        runtimeCaching: [
          {
            // Station floor plans and street-level platforms, the static data not kept in IndexedDB. A build's files never
            // change; the pattern must keep requiring the build folder, as `current.json` beside it has to stay fresh.
            urlPattern: new RegExp(`^${SITE.STATIC_DATA_URL.replaceAll('.', '\\.')}/(indoor|platforms)/[0-9a-z]+/.+\\.json$`),
            handler: 'CacheFirst',
            options: {
              cacheName: 'floor-plans',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 14 * 24 * 60 * 60 // 14 Days: a new build comes weekly
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Our own label glyphs (`MAP_GLYPHS`): a range is fetched once, when a label first needs it. Same origin only:
            // a RegExp route matches a cross-origin URL only from its start, so CARTO's glyphs keep their rule below.
            urlPattern: /\/fonts\/[^/]+\/\d+-\d+\.pbf$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-glyphs',
              expiration: { maxEntries: 50, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Cache CARTO Map Style & Tiles JSON
            urlPattern: /^https:\/\/([a-z0-9-]+\.)?basemaps\.cartocdn\.com\/(gl|vector)\/.*\.json$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'carto-map-styles',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 30 * 24 * 60 * 60 // 30 Days
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Cache CARTO Sprites & Fonts; CARTO serves them under a versioned `/v/<build>/` prefix.
            urlPattern: /^https:\/\/([a-z0-9-]+\.)?basemaps\.cartocdn\.com\/(v\/[^/]+\/)?(gl|fonts)\/.*\.(png|pbf|json)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'carto-map-resources',
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 180 * 24 * 60 * 60 // 180 Days
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Cache CARTO Vector Tiles
            urlPattern: /^https:\/\/([a-z0-9-]+\.)?basemaps\.cartocdn\.com\/(v\/[^/]+\/)?(vector|vectortiles)\/.*\.(mvt|pbf)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'carto-vector-tiles',
              expiration: {
                maxEntries: 1000,
                maxAgeSeconds: 30 * 24 * 60 * 60 // 30 Days
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    })
  ],
  // maplibre-gl v6 spawns its worker with { type: 'module' }, so the bundled
  // worker must be emitted as ESM rather than Vite's default IIFE.
  worker: {
    format: 'es',
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/@tanstack/react-query/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/maplibre-gl/')) {
            return 'vendor-map';
          }
          if (id.includes('node_modules/framer-motion/') || id.includes('node_modules/lucide-react/')) {
            return 'vendor-ui';
          }
        }
      }
    }
  }
})

