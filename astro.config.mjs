import {defineConfig, fontProviders} from 'astro/config';
import {satteri} from '@astrojs/markdown-satteri';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import {codeFrame, siteTheme} from './src/plugins/code-blocks.mjs';
import {
  emojiShortcodes,
  externalLinks,
  responsiveImages,
  stickyPairs,
  unwrapImages,
  youTubeEmbeds,
} from './src/plugins/markdown.mjs';
import devPages from './src/integrations/dev-pages.mjs';
import redirects from './src/integrations/redirects.mjs';

export default defineConfig({
  site: 'https://seanmcn.com',
  trailingSlash: 'always',
  // Optimised images and downloaded fonts are cached here between builds.
  // The default sits in node_modules, which `npm ci` wipes on every Amplify
  // build, so every image was re-optimised each time. amplify.yml caches it.
  cacheDir: './.astro-cache',
  // Each page has one stylesheet of 4-9 KB compressed (see
  // src/styles/base.scss). Inlined, it arrives with the HTML instead of
  // blocking the first paint on a second request. Most visits land on a
  // single page from a search, so a shared cached file would rarely pay off.
  build: {inlineStylesheets: 'always'},
  // Downloaded at build time and served from _astro/ with the rest of the
  // site, so pages don't wait on a stylesheet from Google before rendering.
  // optimizedFallbacks is off because the arrows and bullets in the UI
  // aren't in these fonts: they come from the next font in the stack, and
  // Astro's metric-matched Times New Roman and Courier New draw them thinner
  // than Georgia and Menlo do.
  fonts: [
    {
      name: 'Source Serif 4',
      cssVariable: '--font-serif',
      provider: fontProviders.google(),
      weights: [400, 600, 700],
      styles: ['normal'],
      fallbacks: ['georgia', 'Times New Roman', 'serif'],
      optimizedFallbacks: false,
      options: {experimental: {variableAxis: {opsz: [['8', '60']]}}},
    },
    {
      name: 'IBM Plex Mono',
      cssVariable: '--font-mono',
      provider: fontProviders.google(),
      weights: [400],
      styles: ['normal'],
      fallbacks: ['SFMono-Regular', 'menlo', 'consolas', 'monospace'],
      optimizedFallbacks: false,
    },
    {
      name: 'Kalam',
      cssVariable: '--font-hand',
      provider: fontProviders.google(),
      weights: [400],
      styles: ['normal'],
      fallbacks: ['cursive'],
      optimizedFallbacks: false,
    },
  ],
  markdown: {
    processor: satteri({
      features: {smartPunctuation: true},
      mdastPlugins: [
        youTubeEmbeds, unwrapImages, stickyPairs, emojiShortcodes,
      ],
      hastPlugins: [externalLinks, responsiveImages],
    }),
    shikiConfig: {
      theme: siteTheme,
      langAlias: {console: 'bash', terminal: 'bash'},
      transformers: [codeFrame],
    },
    // Mermaid blocks stay as source; src/scripts/mermaid.js draws them.
    syntaxHighlight: {type: 'shiki', excludeLangs: ['mermaid', 'math']},
  },
  integrations: [
    mdx(),
    sitemap({
      // Search, and the subscribe pages that only follow a form post.
      filter: (page) => {
        const {pathname} = new URL(page);

        return pathname !== '/search/' &&
          !/^\/subscribe\/.+/.test(pathname);
      },
    }),
    redirects(),
    devPages(),
  ],
  vite: {
    css: {preprocessorOptions: {scss: {quietDeps: true}}},
    // The dev server's startup scan misses packages that are only reached
    // lazily (mermaid) or from a page's script (fuse.js, on search), so it
    // would find them mid-session and serve those pages a stale bundle (504
    // Outdated Optimize Dep) after its next re-optimisation. That left search
    // dead.
    optimizeDeps: {
      include: ['mermaid', 'fuse.js'],
    },
  },
});
