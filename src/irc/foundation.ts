/**
 * Pure framework-free IRC 2021/2024 Chapter 4 (R403, R404, R408) & Chapter 5 (R506)
 * Standard Residential Foundation Engine (`@kruschdev/pascal-plugin-structural/irc`).
 * ZERO imports from React, Three.js, `@pascal-app/*`, Next.js, or Node/Bun.
 *
 * Covers:
 * - Monolithic thickened-edge slab-on-grade (IRC R403.1.1 / R506 / IECC)
 * - Continuous strip footing + poured concrete / CMU stem-wall crawlspace (IRC R403 / R408)
 * - Full basement retaining wall + continuous spread footing + basement slab (IRC R404.1)
 * - Pier-and-beam perimeter/interior pier footings + PT girders (IRC R403.1 / R404.1.9)
 * - Deep-caisson delegation marker (`deep-foundation.ts`)
 */

import {
  DEFAULT_DESIGN_PARAMS,
  FEET_TO_METERS,
  type FloorSystemKind,
  type FoundationConfig,
  type FoundationSystemKind,
  type FoundationWallMaterial,
  INCHES_TO_METERS,
  METERS_TO_FEET,
  type ResolvedFoundationSystemKind,
  type SceneNodeLike,
  type SeismicCategory,
  type StructuralDesignParams,
  type Vec2,
  type WallOverrideRule,
  belongsToLevel,
  isLowestWalledLevelInBuilding,
  resolveNodeLevelId,
  sortAssembliesByLevel,
} from './tables'

export type FoundationWallRole = 'exterior-perimeter' | 'interior-bearing' | 'interior-nonbearing'

export interface FoundationWallSegment {
  readonly wallId: string
  readonly start: Vec2
  readonly end: Vec2
  readonly lengthM: number
  readonly lengthFt: number
  readonly baseElevationM: number
  readonly role: FoundationWallRole
  readonly getsFooting: boolean
}

export interface ResidentialFoundationDesign {
  readonly levelId: string | null
  readonly system: ResolvedFoundationSystemKind
  readonly wallMaterial: FoundationWallMaterial
  readonly storiesSupported: 1 | 2 | 3
  readonly soilBearingPsf: number
  readonly groundSnowPsf: number
  readonly frostDepthIn: number
  readonly seismicCategory: SeismicCategory
  readonly concretePsi: number
  readonly footingWidthIn: number
  readonly footingThicknessIn: number
  readonly footingBottomDepthIn: number
  readonly stemWallHeightIn: number
  readonly stemWallThicknessIn: number
  readonly slabThicknessIn: number
  readonly thickenedEdgeDepthIn: number
  readonly thickenedEdgeWidthIn: number
  readonly unbalancedBackfillFt: number
  readonly wallVerticalRebar: string
  readonly footingHorizontalRebar: string
  readonly slabReinforcement: string
  readonly anchorBoltSpec: string
  readonly anchorBoltSpacingFt: number
  readonly hasVaporRetarder: boolean
  readonly crawlspaceConditioned: boolean
  readonly crawlspaceClearanceIn: number
  readonly requiredCrawlVentSqFt: number
  readonly frostProtectedShallow: boolean
  readonly slabEdgeInsulationR: number
  readonly perimeterWallLinearFt: number
  readonly interiorBearingLinearFt: number
  readonly totalFootingLinearFt: number
  readonly interiorSlabAreaSqFt: number
  readonly pierCount: number
  readonly walls: FoundationWallSegment[]
  readonly codeBasis: string
}

export interface ResidentialFoundationAuditFinding {
  readonly id: string
  readonly severity: 'error' | 'warning' | 'info'
  readonly category: 'foundation'
  readonly codeRef: string
  readonly nodeId?: string
  readonly message: string
  readonly remediation: string
}

export interface ResidentialFoundationUnitPricing {
  readonly concretePerCuYdUsd?: number
  readonly rebarPerLbUsd?: number
  readonly gravelPerCuYdUsd?: number
  readonly vaporRetarderPerSqFtUsd?: number
  readonly rigidXpsPerSqFtUsd?: number
  readonly waterproofingDrainPerLfUsd?: number
  readonly pierFootingEachUsd?: number
}

export interface ResidentialFoundationBomSummary {
  readonly system: ResolvedFoundationSystemKind
  readonly stripFootingConcreteCuYd: number
  readonly stemOrBasementWallConcreteCuYd: number
  readonly slabConcreteCuYd: number
  readonly totalConcreteCuYd: number
  readonly footingAndWallRebarLbs: number
  readonly slabReinforcementLbs: number
  readonly totalRebarLbs: number
  readonly capillaryGravelCuYd: number
  readonly vaporRetarderSqFt: number
  readonly perimeterRigidXpsSqFt: number
  readonly waterproofingAndDrainLf: number
  readonly pierCount: number
  readonly standardFoundationUsd: number
  readonly slabOnGradeUsd: number
  readonly totalFoundationUsd: number
}

export interface SizeResidentialFoundationOptions {
  readonly levelId?: string | null
  readonly assembly?: SceneNodeLike
  readonly design?: Partial<StructuralDesignParams>
  readonly foundationSystem?: FoundationSystemKind
  readonly foundationConfig?: FoundationConfig
}

const DEFAULT_FOUNDATION_PRICING: Required<ResidentialFoundationUnitPricing> = {
  concretePerCuYdUsd: 185,
  rebarPerLbUsd: 1.45,
  gravelPerCuYdUsd: 52,
  vaporRetarderPerSqFtUsd: 0.35,
  rigidXpsPerSqFtUsd: 1.85,
  waterproofingDrainPerLfUsd: 24,
  pierFootingEachUsd: 240,
}

const BASEMENT_LEVEL_RE = /\b(basement|cellar|lower[\s_-]*level|sub[\s_-]*grade)\b/i
const OUTDOOR_SLAB_RE =
  /\b(pool|patio|deck|porch|terrace|yard|lawn|driveway|walkway|sidewalk|courtyard|garden|apron|stoop|balcony|roof[\s_-]*deck)\b/i

function round2(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

function posFinite(val: unknown, fallback: number): number {
  const n = Number(val)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

function nonNegFinite(val: unknown, fallback: number): number {
  const n = Number(val)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

function polygonAreaSqM(poly: ReadonlyArray<Vec2>): number {
  if (poly.length < 3) return 0
  let sum = 0
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, z1] = poly[i]!
    const [x2, z2] = poly[(i + 1) % poly.length]!
    if (!Number.isFinite(x1) || !Number.isFinite(z1) || !Number.isFinite(x2) || !Number.isFinite(z2)) {
      return 0
    }
    sum += x1 * z2 - x2 * z1
  }
  return Math.abs(sum) * 0.5
}

function pointInPolygon2D(px: number, pz: number, poly: ReadonlyArray<Vec2>): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!
    const [xj, zj] = poly[j]!
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/**
 * Resolve canonical residential foundation system for a level.
 * Respects explicit `foundationSystem` override, otherwise infers from `floorSystem` and level metadata.
 */
export function resolveFoundationSystem(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  levelId?: string | null,
  assembly?: SceneNodeLike,
  explicitSystem?: FoundationSystemKind,
): ResolvedFoundationSystemKind {
  const rawSystem = explicitSystem ?? (assembly?.foundationSystem as FoundationSystemKind | undefined) ?? 'auto'
  if (
    rawSystem === 'monolithic-slab' ||
    rawSystem === 'stem-wall-crawlspace' ||
    rawSystem === 'basement' ||
    rawSystem === 'pier-and-beam' ||
    rawSystem === 'deep-caisson'
  ) {
    return rawSystem
  }

  const floorSystem = (assembly?.floorSystem as FloorSystemKind | undefined) ?? 'tji-ijoist'
  if (floorSystem === 'slab-on-grade') return 'monolithic-slab'

  const levelNode = levelId ? nodes[levelId] : undefined
  const levelLabel = `${String(levelNode?.name ?? '')} ${String(levelNode?.category ?? '')}`
  if (BASEMENT_LEVEL_RE.test(levelLabel)) return 'basement'

  return 'stem-wall-crawlspace'
}

/**
 * IRC 2021/2024 Tables R403.1(1), R403.1(2), R403.1(3) minimum continuous strip footing width (inches)
 * for light-frame construction by stories supported, ground snow load, and soil bearing capacity.
 */
export function lookupIrcMinStripFootingWidthIn(
  stories: 1 | 2 | 3,
  groundSnowPsf: number,
  soilBearingPsf: number,
): number {
  const soil = posFinite(soilBearingPsf, 1500)
  const snow = nonNegFinite(groundSnowPsf, 30)

  // Table R403.1(1) <=30 psf, R403.1(2) 50 psf, R403.1(3) 70 psf — light-frame walls
  // Rows: [1500 psf, 2000 psf, 3000 psf, 4000 psf]
  const table30: Record<1 | 2 | 3, readonly [number, number, number, number]> = {
    1: [12, 12, 12, 12],
    2: [15, 12, 12, 12],
    3: [23, 17, 12, 12],
  }
  const table50: Record<1 | 2 | 3, readonly [number, number, number, number]> = {
    1: [15, 12, 12, 12],
    2: [20, 15, 12, 12],
    3: [26, 20, 13, 12],
  }
  const table70: Record<1 | 2 | 3, readonly [number, number, number, number]> = {
    1: [19, 14, 12, 12],
    2: [24, 18, 12, 12],
    3: [30, 23, 15, 12],
  }

  const s: 1 | 2 | 3 = Number.isFinite(stories)
    ? stories >= 3
      ? 3
      : stories >= 2
        ? 2
        : 1
    : 1
  const row = snow <= 30 ? table30[s] : snow <= 50 ? table50[s] : table70[s]
  if (soil >= 4000) return row[3]
  if (soil >= 3000) return row[2]
  if (soil >= 2000) return row[1]
  return row[0]
}

/**
 * IRC R404.1.2 / R404.1.1 foundation wall thickness and vertical reinforcement schedule
 * for poured concrete or CMU walls retaining unbalanced backfill.
 */
export function sizeFoundationWallRebar(
  wallMaterial: FoundationWallMaterial,
  unbalancedBackfillFt: number,
  _wallHeightFt: number,
): { minThicknessIn: number; verticalRebar: string } {
  const bf = nonNegFinite(unbalancedBackfillFt, 0)
  if (bf <= 4) {
    return {
      minThicknessIn: 8,
      verticalRebar: wallMaterial === 'cmu' ? '#4 @ 72" OC grouted' : '#4 @ 48" OC (min shrinkage/temp)',
    }
  }
  if (bf <= 6) {
    return {
      minThicknessIn: 8,
      verticalRebar: wallMaterial === 'cmu' ? '#4 @ 48" OC grouted' : '#4 @ 36" OC',
    }
  }
  if (bf <= 7) {
    return {
      minThicknessIn: 8,
      verticalRebar: wallMaterial === 'cmu' ? '#5 @ 32" OC grouted' : '#4 @ 24" OC',
    }
  }
  if (bf <= 8) {
    return {
      minThicknessIn: wallMaterial === 'cmu' ? 10 : 8,
      verticalRebar: wallMaterial === 'cmu' ? '#5 @ 24" OC grouted' : '#5 @ 24" OC',
    }
  }
  return {
    minThicknessIn: 10,
    verticalRebar: wallMaterial === 'cmu' ? '#6 @ 16" OC grouted' : '#5 @ 16" OC',
  }
}

/**
 * Classify walls on a level into exterior perimeter, interior bearing, or non-bearing partition.
 * Exterior perimeter walls and explicitly load-bearing interior walls receive continuous footings;
 * non-bearing interior partitions are excluded from concrete footings.
 */
export function classifyFoundationWalls(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  levelId: string | null,
  wallOverrides: Readonly<Record<string, WallOverrideRule | string>> = {},
): {
  walls: FoundationWallSegment[]
  interiorSlabAreaSqFt: number
} {
  const all = Object.values(nodes)
  const levelWalls = all.filter(
    (n) =>
      n.type === 'wall' &&
      n.visible !== false &&
      Array.isArray(n.start) &&
      Array.isArray(n.end) &&
      (!levelId || belongsToLevel(nodes, n, levelId)),
  )

  const interiorSlabs = all.filter((n) => {
    if (n.type !== 'slab' || !Array.isArray(n.polygon) || n.polygon.length < 3) return false
    if (levelId && !belongsToLevel(nodes, n, levelId)) return false
    const label = `${String(n.name ?? '')} ${String(n.category ?? '')}`
    return !OUTDOOR_SLAB_RE.test(label)
  })

  const slabPolys: Array<ReadonlyArray<Vec2>> = interiorSlabs.map((s) => s.polygon as ReadonlyArray<Vec2>)

  // Compute global wall bounding box as fallback exterior-envelope test when no slab polygons exist
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const w of levelWalls) {
    const sx = Number(w.start![0])
    const sz = Number(w.start![1])
    const ex = Number(w.end![0])
    const ez = Number(w.end![1])
    if (!Number.isFinite(sx) || !Number.isFinite(sz) || !Number.isFinite(ex) || !Number.isFinite(ez)) continue
    minX = Math.min(minX, sx, ex)
    maxX = Math.max(maxX, sx, ex)
    minZ = Math.min(minZ, sz, ez)
    maxZ = Math.max(maxZ, sz, ez)
  }

  const walls: FoundationWallSegment[] = []
  for (const w of levelWalls) {
    const rawOv = wallOverrides[w.id]
    const ov = typeof rawOv === 'string' ? ({ construction: rawOv } as WallOverrideRule) : rawOv
    if (ov?.construction === 'skip') continue

    const sx = Number(w.start![0])
    const sz = Number(w.start![1])
    const ex = Number(w.end![0])
    const ez = Number(w.end![1])
    if (!Number.isFinite(sx) || !Number.isFinite(sz) || !Number.isFinite(ex) || !Number.isFinite(ez)) continue
    const lenM = Math.hypot(ex - sx, ez - sz)
    if (lenM < 0.25) continue

    const ux = (ex - sx) / lenM
    const uz = (ez - sz) / lenM
    const nx = -uz
    const nz = ux
    const mx = (sx + ex) / 2
    const mz = (sz + ez) / 2

    let isExterior = false
    if (slabPolys.length > 0) {
      // Probe 0.35 m on either normal side of the wall midpoint; exterior walls have one side outside all interior slabs
      const probe = 0.35
      const sideAInside = slabPolys.some((p) => pointInPolygon2D(mx + nx * probe, mz + nz * probe, p))
      const sideBInside = slabPolys.some((p) => pointInPolygon2D(mx - nx * probe, mz - nz * probe, p))
      isExterior = sideAInside !== sideBInside || (!sideAInside && !sideBInside)
    } else if (Number.isFinite(minX)) {
      const tol = 0.35
      isExterior =
        Math.abs(mx - minX) <= tol ||
        Math.abs(mx - maxX) <= tol ||
        Math.abs(mz - minZ) <= tol ||
        Math.abs(mz - maxZ) <= tol
    }

    const explicitBearing = ov?.isLoadBearing === true || ov?.isShearWall === true || ov?.construction === 'cmu'
    const role: FoundationWallRole = isExterior
      ? 'exterior-perimeter'
      : explicitBearing
        ? 'interior-bearing'
        : 'interior-nonbearing'

    const baseElevationM = typeof w.elevation === 'number' && Number.isFinite(w.elevation) ? w.elevation : 0
    walls.push({
      wallId: w.id,
      start: [sx, sz],
      end: [ex, ez],
      lengthM: lenM,
      lengthFt: lenM * METERS_TO_FEET,
      baseElevationM,
      role,
      getsFooting: role !== 'interior-nonbearing',
    })
  }

  let areaSqM = 0
  for (const p of slabPolys) areaSqM += polygonAreaSqM(p)
  if (areaSqM <= 0 && Number.isFinite(minX) && maxX > minX && maxZ > minZ) {
    areaSqM = (maxX - minX) * (maxZ - minZ)
  }

  return {
    walls,
    interiorSlabAreaSqFt: round2(areaSqM * METERS_TO_FEET * METERS_TO_FEET),
  }
}

/**
 * Find the lowest walled level ID in the scene (or return the explicit levelId).
 */
function resolveFoundationLevelId(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  explicitLevelId?: string | null,
): string | null {
  if (explicitLevelId !== undefined) return explicitLevelId
  const levels = Object.values(nodes).filter((n) => n.type === 'level')
  for (const lvl of levels) {
    if (isLowestWalledLevelInBuilding(nodes, lvl.id)) return lvl.id
  }
  return levels[0]?.id ?? null
}

/**
 * Deterministically size a standard residential foundation per IRC 2021/2024 Chapters 4 & 5.
 */
export function sizeResidentialFoundation(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  options: SizeResidentialFoundationOptions = {},
): ResidentialFoundationDesign {
  const inferredLevelId =
    options.levelId !== undefined
      ? options.levelId
      : options.assembly
        ? resolveNodeLevelId(nodes, options.assembly)
        : undefined
  const levelId = resolveFoundationLevelId(nodes, inferredLevelId)
  const assemblies = sortAssembliesByLevel(
    nodes,
    Object.values(nodes).filter((n) => n.type === 'structural:assembly'),
  )
  const levelAsm =
    options.assembly ??
    (levelId ? assemblies.find((a) => resolveNodeLevelId(nodes, a) === levelId) : undefined) ??
    assemblies[0]

  const asmDesign = (levelAsm?.designParams as Partial<StructuralDesignParams> | undefined) ?? {}
  const design: StructuralDesignParams = {
    ...DEFAULT_DESIGN_PARAMS,
    ...asmDesign,
    ...(options.design ?? {}),
  }
  const asmCfg = (levelAsm?.foundationConfig as FoundationConfig | undefined) ?? {}
  const cfg: FoundationConfig = { ...asmCfg, ...(options.foundationConfig ?? {}) }

  const system = resolveFoundationSystem(nodes, levelId, levelAsm, options.foundationSystem)
  const wallMaterial: FoundationWallMaterial = cfg.wallMaterial === 'cmu' ? 'cmu' : 'poured-concrete'
  const storiesSupported = Math.min(
    3,
    Math.max(1, Math.round(nonNegFinite(design.storiesAbove, 0)) + 1),
  ) as 1 | 2 | 3
  const frostDepthIn = nonNegFinite(design.frostDepthIn, 36)
  const soilBearingPsf = posFinite(design.soilBearingPsf, 1500)
  const groundSnowPsf = nonNegFinite(design.groundSnowPsf, 30)
  const seismicCategory = (design.seismicCategory ?? 'C') as SeismicCategory
  const frostProtectedShallow = cfg.frostProtectedShallow === true
  const hasVaporRetarder = cfg.hasVaporRetarder !== false
  const crawlspaceConditioned = cfg.crawlspaceConditioned === true
  const defaultPsi = frostDepthIn >= 24 ? 3000 : 2500
  const concretePsi =
    cfg.concretePsi !== undefined ? nonNegFinite(cfg.concretePsi, defaultPsi) : defaultPsi

  const minIrcFootingWidthIn = lookupIrcMinStripFootingWidthIn(storiesSupported, groundSnowPsf, soilBearingPsf)

  const unbalancedBackfillFt =
    cfg.unbalancedBackfillFt !== undefined
      ? nonNegFinite(cfg.unbalancedBackfillFt, 0)
      : system === 'basement'
        ? 7
        : 0

  const defaultStemWallHeightIn =
    system === 'basement'
      ? 96
      : system === 'stem-wall-crawlspace'
        ? Math.max(24, frostDepthIn)
        : 0
  const stemWallHeightIn =
    cfg.stemWallHeightIn !== undefined
      ? nonNegFinite(cfg.stemWallHeightIn, defaultStemWallHeightIn)
      : defaultStemWallHeightIn

  const wallRebarCalc = sizeFoundationWallRebar(wallMaterial, unbalancedBackfillFt, stemWallHeightIn / 12)
  const defaultStemThicknessIn = system === 'monolithic-slab' || system === 'pier-and-beam' ? 0 : wallRebarCalc.minThicknessIn
  const stemWallThicknessIn =
    cfg.stemWallThicknessIn !== undefined
      ? nonNegFinite(cfg.stemWallThicknessIn, defaultStemThicknessIn)
      : defaultStemThicknessIn

  const footingWidthIn =
    cfg.footingWidthIn !== undefined
      ? nonNegFinite(cfg.footingWidthIn, minIrcFootingWidthIn)
      : Math.max(minIrcFootingWidthIn, stemWallThicknessIn > 0 ? stemWallThicknessIn + 8 : 16)

  const minFootingThicknessIn = Math.max(6, Math.ceil((footingWidthIn - Math.max(stemWallThicknessIn, 8)) / 2), 8)
  const footingThicknessIn =
    cfg.footingThicknessIn !== undefined
      ? nonNegFinite(cfg.footingThicknessIn, minFootingThicknessIn)
      : minFootingThicknessIn

  const slabThicknessIn =
    cfg.slabThicknessIn !== undefined
      ? nonNegFinite(cfg.slabThicknessIn, 4)
      : system === 'monolithic-slab' || system === 'basement'
        ? 4
        : 0

  const defaultThickenedDepthIn = frostProtectedShallow ? 12 : Math.max(12, Math.min(frostDepthIn, 48))
  const thickenedEdgeDepthIn =
    system === 'monolithic-slab'
      ? cfg.thickenedEdgeDepthIn !== undefined
        ? nonNegFinite(cfg.thickenedEdgeDepthIn, defaultThickenedDepthIn)
        : defaultThickenedDepthIn
      : 0

  const thickenedEdgeWidthIn =
    system === 'monolithic-slab'
      ? cfg.thickenedEdgeWidthIn !== undefined
        ? nonNegFinite(cfg.thickenedEdgeWidthIn, Math.max(12, minIrcFootingWidthIn))
        : Math.max(12, minIrcFootingWidthIn)
      : 0

  const footingBottomDepthIn =
    system === 'monolithic-slab'
      ? thickenedEdgeDepthIn
      : system === 'basement'
        ? stemWallHeightIn + footingThicknessIn
        : system === 'stem-wall-crawlspace'
          ? Math.max(0, stemWallHeightIn + footingThicknessIn - 6)
          : frostProtectedShallow
            ? 12
            : Math.max(12, frostDepthIn)

  const isHighSeismic = seismicCategory === 'D0' || seismicCategory === 'D1' || seismicCategory === 'D2'
  const anchorBoltSpacingFt = isHighSeismic || storiesSupported >= 3 ? 4 : 6
  const anchorBoltSpec = isHighSeismic
    ? `5/8" x 12" SSTB16 w/ 3"x3"x0.229" BP3x3 plate washers @ ${anchorBoltSpacingFt}'-0" OC (IRC R403.1.6 / R602.11.1)`
    : `1/2" x 10" anchor bolts (7" min embed) @ ${anchorBoltSpacingFt}'-0" OC (IRC R403.1.6)`

  const footingHorizontalRebar = isHighSeismic
    ? '(2) #5 continuous top & bottom (SDC D0-D2)'
    : '(2) #4 continuous @ 3" clear cover'

  const slabReinforcement =
    system === 'monolithic-slab'
      ? '#4 @ 18" OC EW (or 6x6-W2.9xW2.9 WWM) + (2) #4 cont. in thickened edge'
      : system === 'basement'
        ? '6x6-W1.4xW1.4 WWM (or #3 @ 18" OC EW)'
        : 'None (wood-framed crawlspace/pier floor)'

  const wallOverrides = (levelAsm?.wallOverrides as Readonly<Record<string, WallOverrideRule | string>> | undefined) ?? {}
  const { walls, interiorSlabAreaSqFt } = classifyFoundationWalls(nodes, levelId, wallOverrides)

  let perimeterWallLinearFt = 0
  let interiorBearingLinearFt = 0
  for (const w of walls) {
    if (w.role === 'exterior-perimeter') perimeterWallLinearFt += w.lengthFt
    else if (w.role === 'interior-bearing') interiorBearingLinearFt += w.lengthFt
  }
  perimeterWallLinearFt = round2(perimeterWallLinearFt)
  interiorBearingLinearFt = round2(interiorBearingLinearFt)
  const totalFootingLinearFt = round2(perimeterWallLinearFt + interiorBearingLinearFt)

  const crawlspaceClearanceIn =
    cfg.crawlspaceClearanceIn !== undefined
      ? nonNegFinite(cfg.crawlspaceClearanceIn, 24)
      : system === 'stem-wall-crawlspace'
        ? Math.max(18, stemWallHeightIn - 6)
        : 0

  const requiredCrawlVentSqFt =
    system === 'stem-wall-crawlspace' && !crawlspaceConditioned && interiorSlabAreaSqFt > 0
      ? round2(interiorSlabAreaSqFt / (hasVaporRetarder ? 1500 : 150))
      : 0

  const slabEdgeInsulationR =
    cfg.slabEdgeInsulationR !== undefined
      ? nonNegFinite(cfg.slabEdgeInsulationR, system === 'monolithic-slab' ? 10 : 0)
      : system === 'monolithic-slab'
        ? 10
        : 0

  // Estimate pier count for pier-and-beam (or interior crawlspace girder piers @ 8' OC)
  const pierCount =
    system === 'pier-and-beam'
      ? Math.max(4, Math.ceil(perimeterWallLinearFt / 8) + Math.ceil(interiorSlabAreaSqFt / 120))
      : system === 'stem-wall-crawlspace'
        ? Math.max(0, Math.ceil(interiorBearingLinearFt / 8))
        : 0

  const codeBasis =
    system === 'monolithic-slab'
      ? 'IRC R403.1.1 / R506 Monolithic Thickened-Edge Slab-on-Grade'
      : system === 'basement'
        ? `IRC R403.1 / R404.1 ${wallMaterial === 'cmu' ? 'CMU' : 'Poured Concrete'} Full Basement Foundation`
        : system === 'pier-and-beam'
          ? 'IRC R403.1 / R404.1.9 Concrete Pier-and-Beam Foundation'
          : system === 'deep-caisson'
            ? 'ACI 318-19 / CBC §1810.3 Deep Hillside Caisson & Grade-Beam Foundation'
            : `IRC R403.1 / R408 ${wallMaterial === 'cmu' ? 'CMU' : 'Poured Concrete'} Stem-Wall Crawlspace Foundation`

  return {
    levelId,
    system,
    wallMaterial,
    storiesSupported,
    soilBearingPsf,
    groundSnowPsf,
    frostDepthIn,
    seismicCategory,
    concretePsi,
    footingWidthIn,
    footingThicknessIn,
    footingBottomDepthIn,
    stemWallHeightIn,
    stemWallThicknessIn,
    slabThicknessIn,
    thickenedEdgeDepthIn,
    thickenedEdgeWidthIn,
    unbalancedBackfillFt,
    wallVerticalRebar: wallRebarCalc.verticalRebar,
    footingHorizontalRebar,
    slabReinforcement,
    anchorBoltSpec,
    anchorBoltSpacingFt,
    hasVaporRetarder,
    crawlspaceConditioned,
    crawlspaceClearanceIn,
    requiredCrawlVentSqFt,
    frostProtectedShallow,
    slabEdgeInsulationR,
    perimeterWallLinearFt,
    interiorBearingLinearFt,
    totalFootingLinearFt,
    interiorSlabAreaSqFt,
    pierCount,
    walls,
    codeBasis,
  }
}

/**
 * Audit a residential foundation against IRC 2021/2024 Chapters 4 & 5.
 * Returns zero false positives for auto-sized legacy scenes; flags explicit non-compliant `foundationConfig` overrides.
 */
export function auditResidentialFoundation(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  options: SizeResidentialFoundationOptions = {},
): ResidentialFoundationAuditFinding[] {
  const design = sizeResidentialFoundation(nodes, options)
  if (design.system === 'deep-caisson' || design.walls.length === 0) return []

  const findings: ResidentialFoundationAuditFinding[] = []
  let seq = 1
  const push = (f: Omit<ResidentialFoundationAuditFinding, 'id'>) => {
    findings.push({ id: `FDN-${String(seq++).padStart(3, '0')}`, ...f })
  }

  // 1. IRC R402.2 Concrete compressive strength
  const minPsi = design.frostDepthIn >= 24 ? 3000 : 2500
  if (design.concretePsi < minPsi) {
    push({
      severity: 'error',
      category: 'foundation',
      codeRef: 'IRC Table R402.2',
      message: `Foundation concrete strength (${design.concretePsi} psi) is below IRC R402.2 minimum (${minPsi} psi for ${design.frostDepthIn}" frost depth).`,
      remediation: `Specify >= ${minPsi} psi air-entrained concrete for footings, stem walls, and slabs.`,
    })
  }

  // 2. IRC R403.1.4.1 Frost protection depth
  if (!design.frostProtectedShallow && design.frostDepthIn > 0 && design.footingBottomDepthIn < design.frostDepthIn) {
    push({
      severity: 'error',
      category: 'foundation',
      codeRef: 'IRC R403.1.4.1',
      message: `Foundation footing bottom depth (${design.footingBottomDepthIn}") is shallower than local frost depth (${design.frostDepthIn}").`,
      remediation: `Extend footing/thickened-edge bottom to >= ${design.frostDepthIn}" below grade or enable frostProtectedShallow (IRC R403.3 / ASCE 32) wing insulation.`,
    })
  }

  // 3. IRC Table R403.1(1)-(3) Continuous strip / pier footing width & thickness + IRC R506 slab checks
  const minWidthIn = lookupIrcMinStripFootingWidthIn(
    design.storiesSupported,
    design.groundSnowPsf,
    design.soilBearingPsf,
  )
  if (design.system === 'monolithic-slab') {
    if (design.thickenedEdgeWidthIn < minWidthIn) {
      push({
        severity: 'error',
        category: 'foundation',
        codeRef: 'IRC Table R403.1(1)-(3)',
        message: `Monolithic slab thickened-edge width (${design.thickenedEdgeWidthIn}") is below IRC minimum (${minWidthIn}") for ${design.storiesSupported}-story load on ${design.soilBearingPsf} psf soil.`,
        remediation: `Increase thickenedEdgeWidthIn to >= ${minWidthIn}".`,
      })
    }
  } else if (
    design.system === 'stem-wall-crawlspace' ||
    design.system === 'basement' ||
    design.system === 'pier-and-beam'
  ) {
    if (design.footingWidthIn < minWidthIn) {
      push({
        severity: 'error',
        category: 'foundation',
        codeRef: 'IRC Table R403.1(1)-(3)',
        message: `${design.system === 'pier-and-beam' ? 'Pier pad' : 'Continuous strip'} footing width (${design.footingWidthIn}") is below IRC minimum (${minWidthIn}") for ${design.storiesSupported}-story load on ${design.soilBearingPsf} psf soil.`,
        remediation: `Increase footingWidthIn to >= ${minWidthIn}".`,
      })
    }
    if (design.footingThicknessIn < 6) {
      push({
        severity: 'error',
        category: 'foundation',
        codeRef: 'IRC R403.1.1',
        message: `${design.system === 'pier-and-beam' ? 'Pier pad' : 'Continuous strip'} footing thickness (${design.footingThicknessIn}") is below IRC R403.1.1 minimum (6").`,
        remediation: 'Increase footingThicknessIn to >= 8" (or at least footing projection beyond stem wall).',
      })
    }
    if (design.system === 'stem-wall-crawlspace' || design.system === 'basement') {
      const wallReq = sizeFoundationWallRebar(
        design.wallMaterial,
        design.unbalancedBackfillFt,
        design.stemWallHeightIn / 12,
      )
      if (design.stemWallThicknessIn < wallReq.minThicknessIn) {
        push({
          severity: 'error',
          category: 'foundation',
          codeRef: 'IRC Table R404.1.2',
          message: `${design.wallMaterial === 'cmu' ? 'CMU' : 'Concrete'} foundation wall thickness (${design.stemWallThicknessIn}") is below IRC R404.1 minimum (${wallReq.minThicknessIn}") for ${design.unbalancedBackfillFt} ft unbalanced backfill.`,
          remediation: `Increase stemWallThicknessIn to >= ${wallReq.minThicknessIn}" with ${wallReq.verticalRebar}.`,
        })
      }
    }
  }

  // 3b. IRC R506 Concrete Floor Slab thickness & vapor retarder (applies to monolithic-slab AND basement slabs)
  if (design.system === 'monolithic-slab' || design.system === 'basement') {
    if (design.slabThicknessIn < 3.5) {
      push({
        severity: 'error',
        category: 'foundation',
        codeRef: 'IRC R506.1',
        message: `Concrete floor slab thickness (${design.slabThicknessIn}") is below IRC R506.1 minimum (3.5").`,
        remediation: 'Increase slabThicknessIn to >= 4.0".',
      })
    }
    if (!design.hasVaporRetarder) {
      push({
        severity: 'warning',
        category: 'foundation',
        codeRef: 'IRC R506.2.3',
        message: `${design.system === 'basement' ? 'Basement floor slab' : 'Slab-on-grade'} lacks a 6-mil/10-mil polyethylene vapor retarder beneath the concrete slab.`,
        remediation: 'Enable hasVaporRetarder (10-mil Class I poly over 4" capillary gravel base).',
      })
    }
  }

  // 4. IRC R408 Crawlspace clearance & vapor retarder
  if (design.system === 'stem-wall-crawlspace') {
    if (design.crawlspaceClearanceIn < 18) {
      push({
        severity: 'error',
        category: 'foundation',
        codeRef: 'IRC R408.4',
        message: `Crawlspace under-floor clearance (${design.crawlspaceClearanceIn}") is below IRC R408.4 minimum (18" to bottom of floor joists).`,
        remediation: 'Increase stemWallHeightIn / crawlspaceClearanceIn to >= 18" clear to joists (12" clear to girders).',
      })
    }
    if (!design.hasVaporRetarder) {
      push({
        severity: 'warning',
        category: 'foundation',
        codeRef: 'IRC R408.2',
        message: 'Crawlspace ground surface lacks a Class I vapor retarder (requires 10x larger ventilation area per IRC R408.1).',
        remediation: 'Install continuous 6-mil/10-mil polyethylene vapor retarder lapped 6" and taped over crawlspace earth.',
      })
    }
  }

  return findings
}

/**
 * Compute concrete, rebar, gravel, vapor retarder, rigid XPS, and waterproofing BOM
 * for standard residential foundations (UniFormat A1010 Standard Foundations + A1030 Slab on Grade).
 */
export function computeResidentialFoundationBom(
  design: ResidentialFoundationDesign,
  unitPricing: ResidentialFoundationUnitPricing = {},
): ResidentialFoundationBomSummary {
  const p = { ...DEFAULT_FOUNDATION_PRICING, ...unitPricing }
  const wasteFactor = 1.08

  if (design.system === 'deep-caisson') {
    return {
      system: design.system,
      stripFootingConcreteCuYd: 0,
      stemOrBasementWallConcreteCuYd: 0,
      slabConcreteCuYd: 0,
      totalConcreteCuYd: 0,
      footingAndWallRebarLbs: 0,
      slabReinforcementLbs: 0,
      totalRebarLbs: 0,
      capillaryGravelCuYd: 0,
      vaporRetarderSqFt: 0,
      perimeterRigidXpsSqFt: 0,
      waterproofingAndDrainLf: 0,
      pierCount: 0,
      standardFoundationUsd: 0,
      slabOnGradeUsd: 0,
      totalFoundationUsd: 0,
    }
  }

  let stripFootingConcreteCuYd = 0
  let stemOrBasementWallConcreteCuYd = 0
  let slabConcreteCuYd = 0
  let footingAndWallRebarLbs = 0
  let slabReinforcementLbs = 0
  let capillaryGravelCuYd = 0
  let vaporRetarderSqFt = 0
  let perimeterRigidXpsSqFt = 0
  let waterproofingAndDrainLf = 0

  if (design.system === 'monolithic-slab') {
    // 4" slab area + thickened edge haunch extra concrete
    const slabVolCuFt = design.interiorSlabAreaSqFt * (design.slabThicknessIn / 12)
    const extraEdgeDepthFt = Math.max(0, (design.thickenedEdgeDepthIn - design.slabThicknessIn) / 12)
    const haunchVolCuFt = design.totalFootingLinearFt * (design.thickenedEdgeWidthIn / 12) * extraEdgeDepthFt
    slabConcreteCuYd = round2(((slabVolCuFt + haunchVolCuFt) / 27) * wasteFactor)
    // (2) #4 cont. haunch bars @ 0.668 lb/ft + slab mesh/grid (~0.45 lb/sqft)
    const haunchRebarLbs = design.totalFootingLinearFt * 2 * 0.668 * 1.12
    slabReinforcementLbs = round2(haunchRebarLbs + design.interiorSlabAreaSqFt * 0.45)
    capillaryGravelCuYd = round2(((design.interiorSlabAreaSqFt * (4 / 12)) / 27) * 1.1)
    vaporRetarderSqFt = design.hasVaporRetarder ? round2(design.interiorSlabAreaSqFt * 1.1) : 0
    perimeterRigidXpsSqFt =
      design.slabEdgeInsulationR > 0 ? round2(design.perimeterWallLinearFt * Math.max(2, design.thickenedEdgeDepthIn / 12)) : 0
  } else if (design.system === 'stem-wall-crawlspace' || design.system === 'basement') {
    const ftgCuFt = design.totalFootingLinearFt * (design.footingWidthIn / 12) * (design.footingThicknessIn / 12)
    stripFootingConcreteCuYd = round2((ftgCuFt / 27) * wasteFactor)

    const wallCuFt =
      design.perimeterWallLinearFt * (design.stemWallThicknessIn / 12) * (design.stemWallHeightIn / 12) +
      design.interiorBearingLinearFt * (design.stemWallThicknessIn / 12) * Math.min(2, design.stemWallHeightIn / 12)
    stemOrBasementWallConcreteCuYd = round2((wallCuFt / 27) * wasteFactor)

    // Footing continuous horizontal bars + stem/basement vertical & horizontal bars
    const isHighSeismic =
      design.seismicCategory === 'D0' || design.seismicCategory === 'D1' || design.seismicCategory === 'D2'
    const ftgBarsLbPerFt = isHighSeismic ? 4 * 1.043 : 2 * 0.668
    const wallBarsLbPerSqFt = design.system === 'basement' ? 1.1 : 0.45
    const wallAreaSqFt = design.perimeterWallLinearFt * (design.stemWallHeightIn / 12)
    footingAndWallRebarLbs = round2((design.totalFootingLinearFt * ftgBarsLbPerFt + wallAreaSqFt * wallBarsLbPerSqFt) * 1.12)

    if (design.system === 'basement') {
      slabConcreteCuYd = round2(((design.interiorSlabAreaSqFt * (design.slabThicknessIn / 12)) / 27) * wasteFactor)
      slabReinforcementLbs = round2(design.interiorSlabAreaSqFt * 0.32)
      capillaryGravelCuYd = round2(((design.interiorSlabAreaSqFt * (4 / 12)) / 27) * 1.1)
      vaporRetarderSqFt = design.hasVaporRetarder ? round2(design.interiorSlabAreaSqFt * 1.1) : 0
      waterproofingAndDrainLf = round2(design.perimeterWallLinearFt)
    } else {
      vaporRetarderSqFt = design.hasVaporRetarder ? round2(design.interiorSlabAreaSqFt * 1.12) : 0
    }
  } else if (design.system === 'pier-and-beam') {
    // 24"x24"x12" pier pad + 12" dia x 24" pier column ≈ 0.21 cy concrete per pier
    stripFootingConcreteCuYd = round2(design.pierCount * 0.21 * wasteFactor)
    footingAndWallRebarLbs = round2(design.pierCount * 14)
  }

  const totalConcreteCuYd = round2(stripFootingConcreteCuYd + stemOrBasementWallConcreteCuYd + slabConcreteCuYd)
  const totalRebarLbs = round2(footingAndWallRebarLbs + slabReinforcementLbs)

  const standardFoundationUsd = round2(
    (stripFootingConcreteCuYd + stemOrBasementWallConcreteCuYd) * p.concretePerCuYdUsd +
      footingAndWallRebarLbs * p.rebarPerLbUsd +
      waterproofingAndDrainLf * p.waterproofingDrainPerLfUsd +
      (design.system === 'pier-and-beam' ? design.pierCount * p.pierFootingEachUsd : 0) +
      (design.system === 'stem-wall-crawlspace' ? vaporRetarderSqFt * p.vaporRetarderPerSqFtUsd : 0),
  )

  const slabOnGradeUsd = round2(
    slabConcreteCuYd * p.concretePerCuYdUsd +
      slabReinforcementLbs * p.rebarPerLbUsd +
      capillaryGravelCuYd * p.gravelPerCuYdUsd +
      (design.system !== 'stem-wall-crawlspace' ? vaporRetarderSqFt * p.vaporRetarderPerSqFtUsd : 0) +
      perimeterRigidXpsSqFt * p.rigidXpsPerSqFtUsd,
  )

  return {
    system: design.system,
    stripFootingConcreteCuYd,
    stemOrBasementWallConcreteCuYd,
    slabConcreteCuYd,
    totalConcreteCuYd,
    footingAndWallRebarLbs,
    slabReinforcementLbs,
    totalRebarLbs,
    capillaryGravelCuYd,
    vaporRetarderSqFt,
    perimeterRigidXpsSqFt,
    waterproofingAndDrainLf,
    pierCount: design.pierCount,
    standardFoundationUsd,
    slabOnGradeUsd,
    totalFoundationUsd: round2(standardFoundationUsd + slabOnGradeUsd),
  }
}

export { FEET_TO_METERS, INCHES_TO_METERS }
