import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// base './' so the same build runs from GitHub Pages (a sub-folder) and inside the Windows app (file://)
export default defineConfig({ base: './', plugins: [react(), tailwindcss()] });
