import { createApp } from './app.js'

const production = process.env.NODE_ENV === 'production' || process.argv.includes('--production')
const host = production ? '0.0.0.0' : '127.0.0.1'
const port = Number(process.env.PORT ?? 3000)

// The compiled entry point is in backend/dist/backend/src.
const frontendDir = production ? new URL('../../../../frontend/dist/', import.meta.url) : undefined
const server = createApp(frontendDir)

try {
  await server.listen({ host, port })
} catch (error) {
  server.log.error(error)
  process.exitCode = 1
}
