import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'prompt',
    injectRegister: null,
    includeAssets: ['apple-touch-icon.png'],
    manifest: {
      name: 'Moody Expense Tracker',
      short_name: 'Moody Expense Tracker',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      theme_color: '#0B1220',
      background_color: '#0B1220',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      skipWaiting: false,
      clientsClaim: false,
      globPatterns: ['**/*.{html,js,css,svg,png,ico,woff,woff2,json}'],
      navigateFallbackDenylist: [/^\/api(?:\/|$)/, /\/[^/]+\.[^/]+$/],
    },
  })],
})
