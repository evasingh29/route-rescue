import type { Link, NetworkGraph, RouteResult } from '../../../shared/types.js'

export function linkDelay(link: Link) {
  return link.estimatedDelay ?? link.cost
}

export function getNeighbors(graph: NetworkGraph, routerId: string, byDelay = false) {
  const neighbors: { routerId: string; cost: number }[] = []

  // Each active link can carry a packet in either direction.
  for (const link of graph.links) {
    if (!link.active) continue
    if (link.source === routerId) neighbors.push({ routerId: link.target, cost: byDelay ? linkDelay(link) : link.cost })
    if (link.target === routerId) neighbors.push({ routerId: link.source, cost: byDelay ? linkDelay(link) : link.cost })
  }

  return neighbors
}

export function shortestPath(graph: NetworkGraph, start: string, destination: string, byDelay = false): RouteResult | null {
  const unvisited = graph.routers.map(router => router.id)
  if (!unvisited.includes(start) || !unvisited.includes(destination)) return null

  const distance = Object.fromEntries(unvisited.map(id => [id, Infinity]))
  const previous = {} as Record<string, string | undefined>
  distance[start] = 0

  // With nonnegative costs, the nearest unvisited router has its final distance.
  while (unvisited.length > 0) {
    let nearest = 0
    for (let i = 1; i < unvisited.length; i++) {
      if (distance[unvisited[i]] < distance[unvisited[nearest]]) nearest = i
    }

    const [current] = unvisited.splice(nearest, 1)
    const currentCost = distance[current]
    if (currentCost === Infinity) break

    if (current === destination) {
      const path = [current]
      let parent = previous[current]
      while (parent !== undefined) {
        path.unshift(parent)
        parent = previous[parent]
      }
      return { path, cost: currentCost }
    }

    for (const neighbor of getNeighbors(graph, current, byDelay)) {
      const newCost = currentCost + neighbor.cost
      if (newCost < distance[neighbor.routerId]) {
        distance[neighbor.routerId] = newCost
        previous[neighbor.routerId] = current
      }
    }
  }

  return null
}
