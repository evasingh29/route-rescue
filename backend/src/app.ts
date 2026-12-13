import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import Fastify from 'fastify'
import type { ApiError, GameState, HealthResponse, MoveRequest } from '../../shared/types.js'
import { forwardPacket, lastMission, startGame } from './simulation/game.js'

export function createApp(frontendDir?: URL) {
  const app = Fastify({ logger: true })
  const games = new Map<string, GameState>()

  app.get<{ Reply: HealthResponse }>('/api/health', async () => ({
    status: 'ok',
  }))

  app.post<{ Reply: GameState }>('/api/games', async (_, reply) => {
    const game = startGame(randomUUID())
    games.set(game.id, game)
    return reply.code(201).send(game)
  })

  app.get<{ Params: { id: string }; Reply: GameState | ApiError }>(
    '/api/games/:id',
    async (request, reply) => {
      const game = games.get(request.params.id)
      if (!game) return reply.code(404).send({ message: 'Game not found. Start a new delivery.' })
      return reply.header('Cache-Control', 'no-store').send(game)
    },
  )

  app.post<{ Params: { id: string; action: string }; Reply: GameState | ApiError }>(
    '/api/games/:id/mission/:action',
    async (request, reply) => {
      const game = games.get(request.params.id)
      if (!game) return reply.code(404).send({ message: 'Game not found' })

      const { action } = request.params
      if (action === 'retry') {
        const retry = startGame(game.id, game.mission)
        games.set(game.id, retry)
        return retry
      }
      if (action !== 'next' || !game.complete) {
        return reply.code(422).send({ message: 'Finish the mission first', state: game })
      }
      const mission = game.mission === lastMission ? 1 : game.mission + 1
      const next = startGame(game.id, mission)
      games.set(game.id, next)
      return next
    },
  )

  app.post<{ Params: { id: string }; Body: MoveRequest; Reply: GameState | ApiError }>(
    '/api/games/:id/moves',
    async (request, reply) => {
      const game = games.get(request.params.id)
      if (!game) return reply.code(404).send({ message: 'Game not found. Start a new delivery.' })

      const nextRouterId = request.body?.nextRouterId
      if (typeof nextRouterId !== 'string' || !nextRouterId.trim()) {
        return reply.code(400).send({ message: 'Provide a next router ID.', state: game })
      }

      const error = forwardPacket(game, nextRouterId)
      if (error) return reply.code(422).send({ message: error, state: game })
      return game
    },
  )

  if (frontendDir) {
    // Vite builds one page and places its JS and CSS under /assets.
    const index = readFileSync(new URL('index.html', frontendDir))
    app.get('/', async (_, reply) => reply.type('text/html; charset=utf-8').send(index))

    app.get<{ Params: { file: string } }>('/assets/:file', async (request, reply) => {
      const { file } = request.params
      // Only serve flat JS and CSS filenames from the generated assets folder.
      if (!/^[a-zA-Z0-9_-]+\.(js|css)$/.test(file)) return reply.callNotFound()

      const asset = new URL(`assets/${file}`, frontendDir)
      try {
        const body = await readFile(asset)
        const type = file.endsWith('.js') ? 'text/javascript' : 'text/css'
        return reply.type(`${type}; charset=utf-8`).send(body)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return reply.callNotFound()
        throw error
      }
    })
  }

  return app
}
