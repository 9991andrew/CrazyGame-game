import { defineConfig } from 'vite';

// CrazyGames serves builds from a sub-path, so every asset URL must be relative.
export default defineConfig({ base: './' });
