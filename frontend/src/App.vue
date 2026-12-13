<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { ApiError, GameState, Link, MoveRequest } from '../../shared/types'

const missions = [
  { title: 'First Delivery', goal: 'Deliver the packet to Vega.', help: 'Select a connected router to forward the packet. Each hop costs 10 points.' },
  { title: 'Race the Algorithm', goal: 'Find the lowest-cost route.', help: 'Add the link costs along your route. Dijkstra finds the lowest total for comparison.' },
  { title: 'Link Down', goal: 'Route around the outage.', help: 'A link fails after your first hop. The reroute hint shows the shortest path from that router after the outage.' },
  { title: 'Traffic Jam', goal: 'Find the fastest route.', help: 'Each queued packet adds 2 time units. Link labels show base cost → total delay. The queues stay fixed for each attempt.' },
]

const game = ref<GameState | null>(null)
const busy = ref(false)
const feedback = ref('')
const help = ref<HTMLDialogElement | null>(null)
const missionTitle = ref<HTMLElement | null>(null)
const completion = ref<HTMLButtonElement | null>(null)
const mission = computed(() => missions[(game.value?.mission ?? 1) - 1])
const packetRouter = computed(() => router(game.value?.packet.currentRouterId))

function router(id?: string) {
  return game.value?.network.routers.find(station => station.id === id)
}

function routeNames(path: string[]) {
  return path.map(id => router(id)?.label ?? id).join(' → ')
}

const mapLinks = computed(() => (game.value?.network.links ?? []).map(link => {
  const from = router(link.source)!
  const to = router(link.target)!
  return { ...link, from, to, x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
}))

function linkLabel(link: Link) {
  if (!link.active) return '×'
  if (game.value?.mission === 4) return `${link.cost} → ${link.estimatedDelay ?? link.cost}`
  return link.cost
}

async function requestGame(path: string, body?: MoveRequest) {
  if (busy.value) return
  busy.value = true
  feedback.value = ''
  let focusTitle = false
  try {
    const response = await fetch(path, {
      method: 'POST',
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
    if (!response.ok) {
      const error: ApiError = await response.json()
      if (error.state) game.value = error.state
      feedback.value = error.message
      return
    }
    const updated: GameState = await response.json()
    const outage = updated.linkFailed && !game.value?.linkFailed
    game.value = updated
    if (body && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await new Promise(resolve => setTimeout(resolve, 340))
    }
    feedback.value = updated.complete ? 'Packet delivered' : outage ? 'Link failed · Orion ↔ Vega' : ''
    focusTitle = !body
  } catch {
    feedback.value = 'Server unavailable. Try again.'
  } finally {
    busy.value = false
    await nextTick()
    if (focusTitle) missionTitle.value?.focus()
    if (game.value?.complete) completion.value?.focus()
  }
}

function move(nextRouterId: string) {
  if (game.value && !game.value.complete) {
    void requestGame(`/api/games/${game.value.id}/moves`, { nextRouterId })
  }
}

function missionAction(action: 'retry' | 'next') {
  if (game.value) void requestGame(`/api/games/${game.value.id}/mission/${action}`)
}
</script>

<template>
  <main class="shell" :class="{ playing: game }">
    <header v-if="game" class="masthead">
      <div class="brand">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 2 30 16 16 30 2 16Z M9 16h14 M16 9v14" />
          <circle cx="16" cy="16" r="3" />
        </svg>
        ROUTE RESCUE
      </div>
      <span class="score">Score <strong>{{ game.score }}</strong></span>
    </header>

    <template v-if="!game">
      <section class="launch" aria-labelledby="launch-title">
        <svg class="orbital" viewBox="0 0 1100 680" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <g transform="translate(795 332)">
            <circle r="224" class="orbit-ring" />
            <circle r="171" class="orbit-ring inner-ring" />
            <circle r="108" class="orbit-ring" />
            <g class="orbit-lines" transform="rotate(-27)">
              <ellipse rx="310" ry="91" />
              <ellipse rx="268" ry="66" />
              <path d="M-202-61 A310 91 0 0 1 119-84" class="orbit-arc" />
              <circle cx="0" cy="-91" r="3" class="orbit-node" />
              <circle cx="0" cy="66" r="2" class="orbit-point" />
              <circle cx="268" cy="0" r="2" class="orbit-point" />
            </g>
            <circle cy="-171" r="2" class="orbit-point" />
            <circle cx="-224" r="2.5" class="orbit-point" />
            <circle cx="108" r="3" class="orbit-node" />
          </g>
          <g class="stars">
            <circle cx="75" cy="83" r="1" /><circle cx="125" cy="520" r="1" />
            <circle cx="415" cy="102" r="1.5" /><circle cx="550" cy="562" r="1" />
            <circle cx="1000" cy="88" r="1" /><circle cx="965" cy="615" r="1.5" />
          </g>
        </svg>
        <div class="launch-copy">
          <p class="subtitle"><span></span> SAVE THE INTERNET</p>
          <h1 id="launch-title">ROUTE<br />RESCUE</h1>
          <p class="intro">Guide packets through orbital relays. Find a route around outages and congestion.</p>
          <button class="primary launch-button" :disabled="busy" @click="requestGame('/api/games')">
            {{ busy ? 'Starting…' : 'Start Game' }} <span aria-hidden="true">↗</span>
          </button>
          <p v-if="feedback" class="start-error" role="status">{{ feedback }}</p>
        </div>
        <aside class="how-to">
          <h2>How to Play</h2>
          <ol>
            <li>Click connected routers to move your packet.</li>
            <li>Reach the destination using the best route.</li>
            <li>Watch out for failed links and congestion.</li>
          </ol>
        </aside>
      </section>
    </template>

    <template v-else>
      <section class="mission" aria-labelledby="mission-title">
        <div class="mission-head">
          <div>
            <p class="eyebrow">MISSION 0{{ game.mission }} / 04</p>
            <h1 id="mission-title" ref="missionTitle" tabindex="-1">{{ mission.title }}</h1>
            <p class="goal">{{ mission.goal }}</p>
          </div>
          <div class="actions">
            <button :disabled="busy" @click="missionAction('retry')">Retry</button>
            <button :disabled="busy" @click="help?.showModal()">Help</button>
            <button :disabled="busy || !game.complete" @click="missionAction('next')">
              {{ game.mission === 4 ? 'Play Again' : 'Next Mission' }}
            </button>
          </div>
        </div>
        <div class="board">
          <svg :key="game.mission" viewBox="0 0 710 375" role="group" aria-label="Interactive network map">
            <defs>
              <radialGradient id="station-metal" cx=".32" cy=".18" r=".85">
                <stop stop-color="#4d5052" /><stop offset="1" stop-color="#141517" />
              </radialGradient>
            </defs>
            <g aria-hidden="true">
              <line v-for="link in mapLinks" :key="link.source + link.target"
                :x1="link.from.x" :y1="link.from.y" :x2="link.to.x" :y2="link.to.y"
                :class="{ failed: !link.active, reachable: link.active && !game.complete &&
                  [link.source, link.target].includes(game.packet.currentRouterId) }" />
            </g>
            <g v-for="link in mapLinks" :key="link.source + link.target"
              :transform="`translate(${link.x} ${link.y})`">
              <title>{{ link.from.label }} to {{ link.to.label }}: {{ link.active ? linkLabel(link) : 'Link failed' }}</title>
              <template v-if="game.mission > 1">
                <rect :x="game.mission === 4 ? -27 : -12" y="-11"
                  :width="game.mission === 4 ? 54 : 24" height="22" rx="5" class="link-pill" />
                <text class="link-label" :class="{ 'failed-label': !link.active }" y="4">{{ linkLabel(link) }}</text>
                <rect v-for="n in (link.queuedPackets ?? 0)" :key="n"
                  :x="(n - 1) * 9 - ((link.queuedPackets ?? 1) - 1) * 4.5 - 3" y="16"
                  width="6" height="6" rx="1" class="queue-packet" />
              </template>
            </g>
            <g v-for="station in game.network.routers" :key="station.id"
              :transform="`translate(${station.x} ${station.y})`"
              class="router" :class="{
                'next-hop': game.nextHops.includes(station.id),
                current: station.id === game.packet.currentRouterId,
                destination: station.id === game.packet.destinationRouterId,
              }"
              role="button" :tabindex="game.complete ? -1 : 0" :aria-disabled="busy || game.complete"
              :aria-label="station.label + (game.nextHops.includes(station.id) ? ', valid hop' : '') +
                (station.id === game.packet.currentRouterId ? ', packet here' : '') +
                (station.id === game.packet.destinationRouterId ? ', destination' : '')"
              @click="move(station.id)" @keydown.enter.prevent="move(station.id)"
              @keydown.space.prevent="move(station.id)">
              <circle class="hit-area" r="34" />
              <circle class="outer-ring" r="27" />
              <circle class="station-disc" r="20" />
              <path class="station-icon" d="M-9 5h18v-7h-18Z M-5 1h1 M0 1h1 M5 1h1 M0-2v-6 M-4-8a5 5 0 0 1 8 0" />
              <text y="47">{{ station.label }}</text>
              <text v-if="station.id === game.packet.destinationRouterId" y="-38" class="destination-label">DESTINATION</text>
            </g>
            <g v-if="packetRouter" class="packet" aria-hidden="true"
              :style="{ transform: `translate(${packetRouter.x}px, ${packetRouter.y}px)` }">
              <circle r="12" /><path d="M0-7 7 0 0 7-7 0Z" />
            </g>
          </svg>

          <section v-if="game.complete && !busy" class="completion" aria-labelledby="completion-title">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 30 16 16 30 2 16Z M10 16l4 4 8-8" /></svg>
            <h2 id="completion-title">{{ game.mission === 4 ? 'Network rescued' : 'Packet delivered' }}</h2>
            <p v-if="game.mission === 2">Your cost <strong>{{ game.pathCost }}</strong> · Optimal <strong>{{ game.optimal?.cost }}</strong></p>
            <p v-if="game.mission === 2 && game.optimal">{{ routeNames(game.optimal.path) }}</p>
            <p v-if="game.mission === 4">Your delay <strong>{{ game.delay }}</strong> · Fastest <strong>{{ game.optimal?.cost }}</strong></p>
            <p v-if="game.mission === 4">Cheapest route · Cost {{ game.cheapest?.cost }} · Delay {{ game.cheapestDelay }}</p>
            <p v-if="game.mission === 4 && game.optimal">Fastest route · {{ routeNames(game.optimal.path) }}</p>
            <p v-if="game.mission === 1 || game.mission === 3">{{ game.route.length - 1 }} hops · {{ game.score }} points</p>
            <button ref="completion" class="primary" @click="missionAction('next')">
              {{ game.mission === 4 ? 'Play Again' : 'Next Mission' }} <span aria-hidden="true">↗</span>
            </button>
          </section>
        </div>
        <div class="map-footer">
          <span role="status">{{ feedback || (game.complete ? '' : 'Select a router') }}</span>
          <span v-if="game.mission === 4">Delay {{ game.delay }} · Cost → Delay on links</span>
          <span v-else-if="game.mission > 1">Route cost {{ game.pathCost }}</span>
          <span v-else>{{ game.route.length - 1 }} hops</span>
        </div>
      </section>

      <dialog ref="help" aria-labelledby="help-title" @click.self="help?.close()">
        <h2 id="help-title">{{ mission.title }}</h2>
        <p>{{ mission.help }}</p>
        <p v-if="game.reroute">Reroute from {{ router(game.reroute.path[0])?.label }} · {{ routeNames(game.reroute.path) }}</p>
        <p class="protocol">Game actions use HTTP/JSON. The map simulates packet forwarding.</p>
        <form method="dialog"><button autofocus>Close</button></form>
      </dialog>
    </template>
  </main>
</template>

<style src="./style.css"></style>
