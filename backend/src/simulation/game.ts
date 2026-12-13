import type { GameState, NetworkGraph } from '../../../shared/types.js'
import { getNeighbors, linkDelay, shortestPath } from './graph.js'

const network: NetworkGraph = {
  routers: [
    { id: 'earth', label: 'Earth', x: 95, y: 190 },
    { id: 'luna', label: 'Luna', x: 246, y: 82 },
    { id: 'mars', label: 'Mars', x: 246, y: 290 },
    { id: 'orion', label: 'Orion', x: 441, y: 86 },
    { id: 'vega', label: 'Vega', x: 615, y: 190 },
  ],
  links: [
    { source: 'earth', target: 'luna', cost: 1, active: true },
    { source: 'earth', target: 'mars', cost: 1, active: true },
    { source: 'luna', target: 'orion', cost: 1, active: true },
    { source: 'mars', target: 'luna', cost: 1, active: true },
    { source: 'mars', target: 'orion', cost: 1, active: true },
    { source: 'orion', target: 'vega', cost: 1, active: true },
  ],
}

function nextHops(network: NetworkGraph, routerId: string) {
  return getNeighbors(network, routerId).map(neighbor => neighbor.routerId)
}

export const lastMission = 4

export function startGame(id: string, mission = 1): GameState {
  const map = structuredClone(network)
  if (mission > 1) {
    const costs = [1, 4, 3, 3, 5, 1]
    map.links.forEach((link, index) => { link.cost = costs[index] })
  }
  if (mission >= 3) {
    map.routers.push({ id: 'titan', label: 'Titan', x: 441, y: 290 })
    map.links.push(
      { source: 'mars', target: 'titan', cost: 2, active: true },
      { source: 'titan', target: 'vega', cost: 2, active: true },
    )
  }
  if (mission === 4) {
    map.links[2].queuedPackets = 3
    map.links[5].queuedPackets = 2
    // Each packet ahead of ours adds two time units.
    for (const link of map.links) {
      link.estimatedDelay = link.cost + 2 * (link.queuedPackets ?? 0)
    }
  }

  const cheapest = mission === 4 ? shortestPath(map, 'earth', 'vega') : null
  let cheapestDelay = null
  if (cheapest) {
    cheapestDelay = 0
    for (let i = 1; i < cheapest.path.length; i++) {
      const hop = getNeighbors(map, cheapest.path[i - 1], true)
        .find(neighbor => neighbor.routerId === cheapest.path[i])
      cheapestDelay += hop!.cost
    }
  }
  return {
    id,
    mission,
    network: map,
    packet: { currentRouterId: 'earth', destinationRouterId: 'vega' },
    route: ['earth'],
    nextHops: nextHops(map, 'earth'),
    score: 100,
    complete: false,
    pathCost: 0,
    delay: 0,
    optimal: mission === 2 || mission === 4 ? shortestPath(map, 'earth', 'vega', mission === 4) : null,
    cheapest,
    cheapestDelay,
    reroute: null,
    linkFailed: false,
  }
}

export function forwardPacket(state: GameState, nextRouterId: string): string | undefined {
  if (state.complete) return 'Packet already delivered'
  const current = state.packet.currentRouterId
  const link = state.network.links.find(link =>
    (link.source === current && link.target === nextRouterId) ||
    (link.target === current && link.source === nextRouterId),
  )
  if (!link) return 'Invalid hop'
  if (!link.active) return 'Link failed'

  state.packet.currentRouterId = nextRouterId
  state.route.push(nextRouterId)
  state.pathCost += link.cost
  state.delay += linkDelay(link)
  const penalty = state.mission === 1 ? 10 : (state.mission === 4 ? linkDelay(link) : link.cost) * 5
  state.score = Math.max(0, state.score - penalty)
  state.complete = nextRouterId === state.packet.destinationRouterId

  // The outage happens after the first accepted hop on every attempt.
  if (state.mission === 3 && state.route.length === 2) {
    const failed = state.network.links.find(link => link.source === 'orion' && link.target === 'vega')
    if (failed) failed.active = false
    state.linkFailed = true
    state.reroute = shortestPath(state.network, nextRouterId, state.packet.destinationRouterId)
  }

  state.nextHops = state.complete ? [] : nextHops(state.network, nextRouterId)
}
