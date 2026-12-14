import { defineConfig, mergeConfig } from 'vite'
import app from './vite.config.mjs'
import { THREAD } from './src/client.mjs'
import { workspace } from './service/workspace.mjs'

// Build from the seed study in memory. Never open the user's saved workspace.
export default defineConfig(
  mergeConfig(app, {
    base: './',
    build: { outDir: 'dist-preview' },
    plugins: [
      {
        name: 'public-ICON-pilot',
        transformIndexHtml: {
          order: 'pre',
          handler: (html) =>
            html
              .replace('/src/main.jsx', '/src/desk/preview.jsx')
              .replace(
                'Indra · Climate research',
                'Indra · Explore the ICON pilot',
              ),
        },
        resolveId(id) {
          if (id === 'virtual:indra-pilot') return '\0' + id
        },
        async load(id) {
          if (id !== '\0virtual:indra-pilot') return
          const db = workspace(undefined, undefined, { peerIds: [] })
          const { data, errors } = await db.query(
            '{threads {' + THREAD + '} commons}',
          )
          if (errors) throw errors[0]
          const { proof, climateClaw } = db.root.federation()
          const snapshot = {
            threads: data.threads,
            commons: data.commons,
            federation: { peers: [], proof, climateClaw },
            runtime: { ready: false },
            turns: [],
            panelReviews: [],
            watching: [],
          }
          snapshot.threads[0].messages[0].actor = 'Researcher'
          return 'export default ' + JSON.stringify(snapshot)
        },
      },
    ],
  }),
)
