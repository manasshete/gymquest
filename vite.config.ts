import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: { input: ['index.html', 'download/index.html'] },
    // Keep the portable Android entry self-contained.
    modulePreload: { polyfill: false },
  },
})
