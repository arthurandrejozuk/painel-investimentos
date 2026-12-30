import { defineConfig } from 'vite'
import { atenderApi } from './server/api.ts'
import { carregarEnv } from './server/env.ts'

carregarEnv()

export default defineConfig({
  plugins: [
    {
      name: 'api-local',
      configureServer(servidor) {
        servidor.middlewares.use((req, res, next) => {
          atenderApi(req, res).then((atendido) => {
            if (!atendido) next()
          }, next)
        })
      },
    },
  ],
})
