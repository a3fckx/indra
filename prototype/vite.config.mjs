import { discoverBuild } from './src/discover/build.mjs'
import { defineConfig } from 'vite'

// The shared CSS references hosted fonts. Keep the pilot on its packaged fonts.
export default defineConfig({
  base: './',
  plugins: [
    discoverBuild(),
    {
      name: 'indra-local-type',
      enforce: 'pre',
      transform(source, id) {
        if (id.endsWith('/design/components.css'))
          return source.replace(
            /^@import url\(['"]https:\/\/fonts\.googleapis\.com\/[^\n]+;\s*/m,
            '',
          )
      },
    },
  ],
})
