import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { NetworkGraph } from '../../../shared/types.js'
import { shortestPath } from './graph.js'

function exampleGraph(): NetworkGraph {
  return {
    routers: ['A', 'B', 'C', 'D'].map(id => ({ id, label: id, x: 0, y: 0 })),
    links: [
      { source: 'A', target: 'B', cost: 9, active: true },
      { source: 'A', target: 'C', cost: 2, active: true },
      { source: 'C', target: 'B', cost: 3, active: true },
      { source: 'C', target: 'D', cost: 1, active: false },
    ],
  }
}

test('Dijkstra prefers lower cost over fewer hops in either direction', () => {
  const graph = exampleGraph()
  assert.deepEqual(shortestPath(graph, 'A', 'B'), { path: ['A', 'C', 'B'], cost: 5 })
  assert.deepEqual(shortestPath(graph, 'B', 'A'), { path: ['B', 'C', 'A'], cost: 5 })
})

test('Dijkstra skips inactive links and finds the alternate path', () => {
  const graph = exampleGraph()
  graph.links[2].active = false
  assert.deepEqual(shortestPath(graph, 'A', 'B'), { path: ['A', 'B'], cost: 9 })
  assert.equal(shortestPath(graph, 'A', 'D'), null)
})

test('Dijkstra handles the starting router and unknown endpoints', () => {
  const graph = exampleGraph()
  assert.deepEqual(shortestPath(graph, 'A', 'A'), { path: ['A'], cost: 0 })
  assert.equal(shortestPath(graph, 'A', 'unknown'), null)
  assert.equal(shortestPath(graph, 'unknown', 'A'), null)
})

test('Dijkstra can minimize delay independently of base cost', () => {
  const graph = exampleGraph()
  graph.links[1].estimatedDelay = 10
  assert.deepEqual(shortestPath(graph, 'A', 'B'), { path: ['A', 'C', 'B'], cost: 5 })
  assert.deepEqual(shortestPath(graph, 'A', 'B', true), { path: ['A', 'B'], cost: 9 })
})
