/**
 * Shared Pascal wall-opening & level-footprint geometry extractor.
 *
 * Delegates canonical spatial anatomy extraction to `@kruschdev/pascal-mep-kernel`
 * while preserving 100% backwards-compatible structural framing exports & signatures.
 * Handles BOTH native `door`/`window` nodes AND Pascal's standard wall-attached
 * `item` nodes (`asset.category === 'door' | 'window'` with `asset.dimensions`).
 * Framework-free: zero React, Three.js, or `@pascal-app/*` imports.
 */

import {
  type CanonicalWallOpening,
  type SceneNodeLike as KernelSceneNodeLike,
  classifyOpeningKind as kernelClassifyOpeningKind,
  clusterLevelFootprints as kernelClusterLevelFootprints,
  extractBoundedWallFaces,
  extractCanonicalWallOpenings,
  extractCanonicalWalls,
  isOutdoorOrUnwalledSlab,
  resolveWallHeightM as kernelResolveWallHeightM,
} from '@kruschdev/pascal-mep-kernel'
import { type SceneNodeLike, belongsToLevel } from './tables'

const CANOPY_OR_OUTDOOR_SLAB_RE = /\b(canopy|awning|overhang|trellis|pergola)\b/i
const OUTDOOR_ZONE_NAME_RE =
  /\b(exterior|outdoor|pool|patio|deck|porch|balcony|terrace|yard|garden|lanai|courtyard|driveway|walkway|lawn|plaza)\b/i

/**
 * Return a filtered scene view omitting outdoor/unwalled site slabs (patios, walkways, decks,
 * balconies, pools) and elevated porch canopies when the level has enclosing walls (`>= 3`),
 * so structural girders, columns, and ridge beams stay strictly within the enclosed building.
 */
function excludeOutdoorLevelSlabs(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  levelId: string | null,
): Readonly<Record<string, SceneNodeLike>> {
  const levelWalls: SceneNodeLike[] = []
  const levelSlabs: SceneNodeLike[] = []
  const outdoorZonePolys: Array<ReadonlyArray<readonly [number, number]>> = []

  for (const n of Object.values(nodes)) {
    if (n.visible === false) continue
    if (!belongsToLevel(nodes, n, levelId)) continue
    if (n.type === 'wall' && Array.isArray(n.start) && Array.isArray(n.end)) {
      levelWalls.push(n)
    } else if (n.type === 'slab' && Array.isArray(n.polygon) && n.polygon.length >= 3) {
      levelSlabs.push(n)
    } else if ((n.type === 'zone' || n.type === 'room') && Array.isArray(n.polygon) && n.polygon.length >= 3) {
      const label = `${String(n.name ?? '')} ${String(n.category ?? '')}`
      if (OUTDOOR_ZONE_NAME_RE.test(label)) {
        outdoorZonePolys.push(n.polygon as ReadonlyArray<readonly [number, number]>)
      }
    }
  }

  if (levelWalls.length < 3 || levelSlabs.length === 0) return nodes

  const canonicalWalls = extractCanonicalWalls(nodes as Readonly<Record<string, KernelSceneNodeLike>>, levelId)
  let baseWallElev = Number.POSITIVE_INFINITY
  let hSum = 0
  for (const w of levelWalls) {
    const e = typeof w.elevation === 'number' && Number.isFinite(w.elevation) ? w.elevation : 0
    if (e < baseWallElev) baseWallElev = e
    hSum += resolveWallHeightM(nodes, w, 2.55)
  }
  if (!Number.isFinite(baseWallElev)) baseWallElev = 0
  const avgWallH = hSum / levelWalls.length

  const excludedSlabIds = new Set<string>()
  // Detect closed wall shell directly via planar bounded faces (works even if a walled building
  // has no interior slab node) or via any enclosed slab on a >= 4-wall level.
  const hasClosedBuildingShell =
    levelWalls.length >= 4 &&
    (extractBoundedWallFaces(canonicalWalls).faces.length > 0 ||
      levelSlabs.some(
        (slab) => !isOutdoorOrUnwalledSlab(slab as KernelSceneNodeLike, canonicalWalls, outdoorZonePolys, baseWallElev),
      ))

  for (const slab of levelSlabs) {
    const slabElev = typeof slab.elevation === 'number' && Number.isFinite(slab.elevation) ? slab.elevation : 0
    const rawLabel = `${String(slab.name ?? '')} ${String(slab.category ?? '')} ${String(slab.role ?? '')} ${String(slab.material ?? '')}`
    const isCanopy =
      CANOPY_OR_OUTDOOR_SLAB_RE.test(rawLabel) ||
      (levelId !== null && slabElev >= baseWallElev + Math.max(1.2, avgWallH - 0.35))
    const isNamedOrZoneOutdoor = isOutdoorOrUnwalledSlab(
      slab as KernelSceneNodeLike,
      hasClosedBuildingShell ? canonicalWalls : [],
      outdoorZonePolys,
      baseWallElev,
    )
    if (isCanopy || isNamedOrZoneOutdoor) {
      excludedSlabIds.add(slab.id)
    }
  }

  if (excludedSlabIds.size === 0) return nodes
  const filtered: Record<string, SceneNodeLike> = {}
  for (const [id, n] of Object.entries(nodes)) {
    if (!excludedSlabIds.has(id)) filtered[id] = n
  }
  return filtered
}

/**
 * Resolve a wall's true height in meters: explicit `wall.height` -> enclosing `level.height` -> fallback.
 * Commercial scenes (e.g. 5 m double-height halls) often omit `wall.height` and rely on `level.height`.
 */
export function resolveWallHeightM(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  wall: SceneNodeLike,
  fallbackM = 2.55,
): number {
  return kernelResolveWallHeightM(
    nodes as Readonly<Record<string, KernelSceneNodeLike>>,
    wall as KernelSceneNodeLike,
    fallbackM,
  )
}

export type ExtractedWallOpening = {
  id: string
  wallId: string
  kind: 'door' | 'window'
  name: string
  /** Distance from wall.start along wall axis (meters). */
  uCenterM: number
  /** Rough opening width (meters). */
  widthM: number
  /** Rough opening height (meters). */
  heightM: number
  /** Sill elevation above wall base (meters, 0 for doors). */
  sillYM: number
  /** Head elevation above wall base (meters). */
  headYM: number
}

export type FootprintCluster = {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  widthM: number
  depthM: number
  avgWallHeightM: number
  baseElevationM: number
}

/** Backwards-compatible alias for canonical `belongsToLevel` from `./tables`. */
export const belongsToStructuralLevel = belongsToLevel

export function classifyOpeningKind(node: SceneNodeLike): 'door' | 'window' | null {
  return kernelClassifyOpeningKind(node as KernelSceneNodeLike)
}

/**
 * Normalize pre-extracted kernel `CanonicalWallOpening[]` into structural framing
 * `(uCenterM, widthM, heightM, sillYM, headYM)` dimensions without rescanning the scene.
 */
export function normalizeCanonicalWallOpenings(
  canonical: readonly CanonicalWallOpening[],
  wallLenM: number,
  wallHeightM: number,
): ExtractedWallOpening[] {
  if (!Number.isFinite(wallLenM) || wallLenM < 0.3 || !Number.isFinite(wallHeightM) || wallHeightM <= 0.3 || canonical.length === 0) {
    return []
  }
  return canonical.map((op) => {
    const maxW = Math.max(0.14, wallLenM - 0.16)
    const rawW = Number.isFinite(op.widthM) && op.widthM > 0 ? op.widthM : 0.45
    const widthM = Math.min(maxW, Math.max(Math.min(0.45, maxW), rawW))
    const minU = Math.min(wallLenM / 2, widthM / 2 + 0.08)
    const maxU = Math.max(minU, wallLenM - widthM / 2 - 0.08)
    const rawU = Number.isFinite(op.uCenterM) ? op.uCenterM : wallLenM / 2
    const uCenterM = Math.max(minU, Math.min(maxU, rawU))
    const maxSill = Math.max(0, wallHeightM - 0.55)
    const rawSill = Number.isFinite(op.framedSillYM) ? Math.max(0, op.framedSillYM) : 0
    const sillYM = op.kind === 'door' ? 0 : Math.min(maxSill, rawSill)
    const availH = Math.max(0.1, wallHeightM - sillYM - 0.12)
    const rawH = Number.isFinite(op.heightM) && op.heightM > 0 ? op.heightM : 0.45
    const heightM = Math.min(availH, Math.max(Math.min(0.45, availH), rawH))
    const headYM = sillYM + heightM
    return {
      id: op.id,
      wallId: op.wallId,
      kind: op.kind,
      name: op.name ?? op.kind,
      uCenterM,
      widthM,
      heightM,
      sillYM,
      headYM,
    }
  })
}

/**
 * Extract all doors and windows hosted by a given wall node, normalized to wall-local
 * `(uCenterM, widthM, heightM, sillYM, headYM)`.
 * Uses `framedSillYM` from `@kruschdev/pascal-mep-kernel` so IRC cripple-stud framing stays exact.
 */
export function extractWallOpenings(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  wall: SceneNodeLike,
): ExtractedWallOpening[] {
  if (!Array.isArray(wall.start) || !Array.isArray(wall.end)) return []
  const wallLenM = Math.hypot(
    Number(wall.end[0]) - Number(wall.start[0]),
    Number(wall.end[1]) - Number(wall.start[1]),
  )
  if (!Number.isFinite(wallLenM) || wallLenM < 0.3) return []
  const wallHeightM = resolveWallHeightM(nodes, wall, 2.55)

  const canonical = extractCanonicalWallOpenings(
    nodes as Readonly<Record<string, KernelSceneNodeLike>>,
    wall as KernelSceneNodeLike,
    { wallHeightM },
  )

  return normalizeCanonicalWallOpenings(canonical, wallLenM, wallHeightM)
}

/**
 * Partition slabs and walls on a level into connected building footprint clusters.
 * Guarantees detached rooms/buildings on the same level never bridge empty yard with
 * a single giant roof, girder, or ridge beam.
 */
export function clusterLevelFootprints(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  levelId: string | null,
  gapToleranceM = 0.35,
): FootprintCluster[] {
  const enclosedNodes = excludeOutdoorLevelSlabs(nodes, levelId)
  const clusters = kernelClusterLevelFootprints(
    enclosedNodes as Readonly<Record<string, KernelSceneNodeLike>>,
    levelId,
    gapToleranceM,
  )
  if (clusters.length === 0) {
    const b = computeLevelBoundsFromNodes(enclosedNodes, levelId)
    return [
      {
        minX: b.minX,
        maxX: b.maxX,
        minZ: b.minZ,
        maxZ: b.maxZ,
        widthM: Math.max(0, b.maxX - b.minX),
        depthM: Math.max(0, b.maxZ - b.minZ),
        avgWallHeightM: b.avgWallHeightM,
        baseElevationM: b.baseElevationM,
      },
    ]
  }
  return clusters.map((c) => ({
    minX: c.minX,
    maxX: c.maxX,
    minZ: c.minZ,
    maxZ: c.maxZ,
    widthM: c.widthM,
    depthM: c.depthM,
    avgWallHeightM: c.avgWallHeightM,
    baseElevationM: c.baseElevationM,
  }))
}

function computeLevelBoundsFromNodes(
  enclosedNodes: Readonly<Record<string, SceneNodeLike>>,
  levelId: string | null,
): { minX: number; maxX: number; minZ: number; maxZ: number; avgWallHeightM: number; baseElevationM: number } {
  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minZ = Number.POSITIVE_INFINITY
  let maxZ = Number.NEGATIVE_INFINITY
  let hSum = 0
  let hCount = 0
  let minElev = Number.POSITIVE_INFINITY

  for (const n of Object.values(enclosedNodes)) {
    if (n.visible === false) continue
    if (!belongsToLevel(enclosedNodes, n, levelId)) continue

    if (n.type === 'wall' && Array.isArray(n.start) && Array.isArray(n.end)) {
      const sx = Number(n.start[0])
      const sz = Number(n.start[1])
      const ex = Number(n.end[0])
      const ez = Number(n.end[1])
      if (Number.isFinite(sx) && Number.isFinite(sz) && Number.isFinite(ex) && Number.isFinite(ez)) {
        if (sx < minX) minX = sx
        if (ex < minX) minX = ex
        if (sx > maxX) maxX = sx
        if (ex > maxX) maxX = ex
        if (sz < minZ) minZ = sz
        if (ez < minZ) minZ = ez
        if (sz > maxZ) maxZ = sz
        if (ez > maxZ) maxZ = ez
      }
      hSum += resolveWallHeightM(enclosedNodes, n, 2.55)
      hCount += 1
      const e = typeof n.elevation === 'number' && Number.isFinite(n.elevation) ? n.elevation : 0
      if (e < minElev) minElev = e
    } else if (n.type === 'slab' && Array.isArray(n.polygon)) {
      for (const pt of n.polygon) {
        if (!Array.isArray(pt) || pt.length < 2) continue
        const x = Number(pt[0])
        const z = Number(pt[1])
        if (Number.isFinite(x) && Number.isFinite(z)) {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (z < minZ) minZ = z
          if (z > maxZ) maxZ = z
        }
      }
      const e = typeof n.elevation === 'number' && Number.isFinite(n.elevation) ? n.elevation : 0
      if (e < minElev) minElev = e
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minZ)) {
    return { minX: 0, maxX: 9.144, minZ: 0, maxZ: 7.315, avgWallHeightM: 2.7432, baseElevationM: 0 }
  }

  return {
    minX,
    maxX,
    minZ,
    maxZ,
    avgWallHeightM: hCount > 0 ? hSum / hCount : 2.55,
    baseElevationM: Number.isFinite(minElev) ? minElev : 0,
  }
}

/**
 * Compute world-space XZ bounds, average wall height, and base elevation of a level
 * from its visible walls and enclosed slabs in a single O(N) pass.
 */
export function computeLevelBounds(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  levelId: string | null,
): { minX: number; maxX: number; minZ: number; maxZ: number; avgWallHeightM: number; baseElevationM: number } {
  return computeLevelBoundsFromNodes(excludeOutdoorLevelSlabs(nodes, levelId), levelId)
}
