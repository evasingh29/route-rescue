import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { GameState } from '../../shared/types.js'
import { createApp } from './app.js'
import { forwardPacket, startGame } from './simulation/game.js'

test('Level 1 validates moves, records hops, and ends at the destination', async t => {
  const app = createApp()
  t.after(() => app.close())

  const start = await app.inject({ method: 'POST', url: '/api/games' })
  assert.equal(start.statusCode, 201)
  const game = start.json<GameState>()
  assert.deepEqual(game.nextHops, ['luna', 'mars'])
  const url = `/api/games/${game.id}`
  const move = (nextRouterId: string) =>
    app.inject({ method: 'POST', url: `${url}/moves`, payload: { nextRouterId } })

  for (const invalid of ['vega', 'earth', 'unknown']) {
    const response = await move(invalid)
    assert.equal(response.statusCode, 422)
    assert.deepEqual(response.json().state, game)
  }
  assert.equal((await move('')).statusCode, 400)
  assert.deepEqual((await app.inject(url)).json(), game)

  for (const routerId of ['luna', 'orion', 'vega']) {
    assert.equal((await move(routerId)).statusCode, 200)
  }
  const delivered = (await app.inject(url)).json<GameState>()
  assert.deepEqual(delivered.route, ['earth', 'luna', 'orion', 'vega'])
  assert.equal(delivered.packet.currentRouterId, 'vega')
  assert.equal(delivered.complete, true)
  assert.equal(delivered.score, 70)
  assert.deepEqual(delivered.nextHops, [])
  assert.equal((await move('orion')).statusCode, 422)
  assert.deepEqual((await app.inject(url)).json(), delivered)

  const retry = (await app.inject({ method: 'POST', url: '/api/games' })).json<GameState>()
  assert.notEqual(retry.id, game.id)
  assert.deepEqual(retry.route, ['earth'])
  assert.equal(retry.score, 100)
  assert.equal(retry.complete, false)
  assert.equal((await app.inject('/api/games/unknown')).statusCode, 404)
})

test('a direct link must be active to forward a packet', () => {
  const game = startGame('test')
  game.network.links[0].active = false

  assert.equal(forwardPacket(game, 'luna'), 'Link failed')
  assert.deepEqual(game.route, ['earth'])
  assert.equal(game.score, 100)
  assert.equal(forwardPacket(game, 'mars'), undefined)
  assert.deepEqual(game.route, ['earth', 'mars'])
})

test('mission progression, Dijkstra results, outage, and queue delays', async t => {
  const app = createApp()
  t.after(() => app.close())
  const start = await app.inject({ method: 'POST', url: '/api/games' })
  const url = `/api/games/${start.json<GameState>().id}`

  function post(path: string, nextRouterId?: string) {
    return app.inject({
      method: 'POST',
      url: url + path,
      ...(nextRouterId && { payload: { nextRouterId } }),
    })
  }

  async function moveAlong(...routers: string[]) {
    let game = (await app.inject(url)).json<GameState>()
    for (const router of routers) {
      const response = await post('/moves', router)
      assert.equal(response.statusCode, 200)
      game = response.json<GameState>()
    }
    return game
  }

  assert.equal((await post('/mission/next')).statusCode, 422)
  assert.equal((await moveAlong('luna', 'orion', 'vega')).complete, true)

  const two = (await post('/mission/next')).json<GameState>()
  assert.equal(two.mission, 2)
  assert.deepEqual(two.optimal, { path: ['earth', 'luna', 'orion', 'vega'], cost: 5 })
  const slower = await moveAlong('mars', 'orion', 'vega')
  assert.equal(slower.complete, true)
  assert.equal(slower.pathCost, 10)
  assert.equal(slower.score, 50)
  const retry = (await post('/mission/retry')).json<GameState>()
  assert.equal(retry.mission, 2)
  assert.equal(retry.pathCost, 0)
  assert.equal(retry.score, 100)
  assert.deepEqual(retry.route, ['earth'])
  assert.equal((await moveAlong('luna', 'orion', 'vega')).pathCost, 5)

  assert.equal((await post('/mission/next')).json<GameState>().mission, 3)
  const outage = await moveAlong('luna')
  assert.equal(outage.linkFailed, true)
  assert.deepEqual(outage.reroute, { path: ['luna', 'mars', 'titan', 'vega'], cost: 7 })
  const atOrion = await moveAlong('orion')
  assert.ok(!atOrion.nextHops.includes('vega'))
  const blocked = await post('/moves', 'vega')
  assert.equal(blocked.statusCode, 422)
  assert.equal(blocked.json().message, 'Link failed')
  assert.deepEqual(blocked.json().state, atOrion)
  assert.equal((await moveAlong('mars', 'titan', 'vega')).complete, true)
  const outageRetry = (await post('/mission/retry')).json<GameState>()
  assert.equal(outageRetry.linkFailed, false)
  assert.equal(outageRetry.reroute, null)
  assert.ok(outageRetry.network.links.every(link => link.active))
  assert.equal((await moveAlong('luna', 'mars', 'titan', 'vega')).complete, true)

  const four = (await post('/mission/next')).json<GameState>()
  assert.equal(four.mission, 4)
  assert.equal(four.cheapest?.cost, 5)
  assert.equal(four.cheapestDelay, 15)
  assert.deepEqual(four.optimal, { path: ['earth', 'mars', 'titan', 'vega'], cost: 8 })
  const queued = await moveAlong('luna', 'orion', 'vega')
  assert.equal(queued.complete, true)
  assert.equal(queued.pathCost, 5)
  assert.equal(queued.delay, 15)
  assert.equal(queued.score, 25)
  await post('/mission/retry')
  const fast = await moveAlong('mars', 'titan', 'vega')
  assert.equal(fast.complete, true)
  assert.equal(fast.pathCost, 8)
  assert.equal(fast.delay, 8)
  assert.equal(fast.score, 60)
  assert.equal((await post('/mission/next')).json<GameState>().mission, 1)
})
