import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  base: mode === 'r2' ? '/' : './',
  publicDir: mode === 'r2' ? false : mode === 'demo' ? 'public' : '.pages',
  plugins: [react()],
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/.dev.vars*',
        '**/.wrangler/**',
        '**/photos-to-be-uploaded/**',
      ],
    },
  },
}))
