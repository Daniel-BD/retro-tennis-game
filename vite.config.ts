import { defineConfig } from 'vite';

// Relative base so the build works under any sub-path (GitHub Pages, itch.io, Netlify...).
export default defineConfig({
  base: './',
});
