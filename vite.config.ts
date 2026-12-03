import { defineConfig } from 'vite'

// base: './' keeps asset paths relative, so the site works on GitHub Pages
// under https://<user>.github.io/<repo>/ whatever the repo is called.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
})
