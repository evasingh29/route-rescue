export interface HealthResponse {
  status: 'ok'
}

export interface Router {
  id: string
  label: string
  x: number
  y: number
}

export interface Link {
  source: string
  target: string
  cost: number
  active: boolean
  queuedPackets?: number
  estimatedDelay?: number
}

export interface NetworkGraph {
  routers: Router[]
  links: Link[]
}

export interface Packet {
  currentRouterId: string
  destinationRouterId: string
}

export interface RouteResult {
  path: string[]
  cost: number
}

export interface GameState {
  id: string
  mission: number
  pathCost: number
  delay: number
  optimal: RouteResult | null
  cheapest: RouteResult | null
  cheapestDelay: number | null
  reroute: RouteResult | null
  linkFailed: boolean
  network: NetworkGraph
  packet: Packet
  route: string[]
  nextHops: string[]
  score: number
  complete: boolean
}

export interface MoveRequest {
  nextRouterId: string
}

export interface ApiError {
  message: string
  state?: GameState
}
