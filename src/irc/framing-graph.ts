/**
 * Framework-Free Parametric Structural Framing Graph Solver (`@kruschdev/pascal-plugin-structural/irc`)
 *
 * Compiles a deterministic, load-path-connected member & connector DAG directly from
 * any Pascal scene graph (`wall`, `door`, `window`, `slab`, `roof-segment`, `ceiling[vaulted]`):
 *
 *   Architectural Scene Nodes  ──▶  Structural Framing Graph (Members + Hardware + Typed Edges)
 *                                       ├──▶ Thin 3D Projection (`three-framing.ts`)
 *                                       ├──▶ Unified Atomic SKU Graph & Live Ripple Diffs
 *                                       ├──▶ 3D Vault-Clearance & Load-Path Audit (`0` clashes)
 *                                       └──▶ HydraDB OpenCypher Export
 *
 * ZERO imports from `three`, `react`, `@pascal-app/*`, `next`, `node:*`, or `bun:*`.
 */

export type FramingVec3 = [number, number, number]

export type FramingMemberRole =
  | 'wall-bottom-plate'
  | 'wall-top-plate'
  | 'wall-stud'
  | 'wall-king-stud'
  | 'wall-jack-stud'
  | 'wall-header'
  | 'wall-sill'
  | 'wall-cripple'
  | 'floor-joist'
  | 'rim-joist'
  | 'crawlspace-girder'
  | 'girder-blocking'
  | 'cmu-pier'
  | 'spread-footing'
  | 'ridge-board'
  | 'structural-ridge-beam'
  | 'valley-rafter'
  | 'common-rafter'
  | 'jack-rafter'
  | 'cathedral-rafter'
  | 'ceiling-joist'
  | 'collar-tie'
  | 'king-post'
  | 'truss-web'
  | 'purlin-beam'
  | 'lateral-strongback'
  | 'wind-brace'
  | 'sub-fascia'
  | 'barge-rafter'
  | 'gable-stud'
  | 'vault-spandrel-plate'
  | 'vault-spandrel-stud'
  | 'vault-arch-beam'
  | 'vault-gable-stud'
  | 'vault-clerestory-header'
  | 'vault-clerestory-sill'
  | 'vault-clerestory-king'
  | 'vault-clerestory-jack'
  | 'vault-ridge-post'

export type FramingVisualBucket = 'stud-rafter' | 'plate-joist-brace' | 'header-beam' | 'pier-footing'

export type FramingMaterialClass =
  | 'spf-2x4'
  | 'spf-2x6'
  | 'syp-2x8'
  | 'syp-2x10'
  | 'syp-2x12'
  | 'lvl'
  | 'cmu'
  | 'concrete'

export type FramingSystemGroup = 'walls' | 'floor' | 'standard-roof' | 'vault-framing'

export interface FramingMemberNode {
  readonly id: string
  readonly role: FramingMemberRole
  readonly system: FramingSystemGroup
  readonly visualBucket: FramingVisualBucket
  readonly materialClass: FramingMaterialClass
  readonly nominalSize: string
  readonly geomKind: 'segment' | 'box'
  /** Present when `geomKind === 'segment'` */
  readonly start?: FramingVec3
  readonly end?: FramingVec3
  readonly widthM?: number
  readonly depthM?: number
  /** Present when `geomKind === 'box'` */
  readonly center?: FramingVec3
  readonly size?: FramingVec3
  readonly rotY?: number
  readonly rotX?: number
  readonly rotZ?: number
  /** Solved physical member length in meters (used for exact BOM linear feet). */
  readonly lengthM: number
  /** Primary architectural scene node driving this member (`wall`, `slab`, `roof-segment`, `ceiling`). */
  readonly sourceNodeId: string
  /** Optional vaulted ceiling ID when this member is vault-driven or vault-adapted. */
  readonly vaultId?: string
  readonly codeRef?: string
}

export interface FramingHardwareNode {
  readonly id: string
  readonly sku: 'HDU5' | 'LSSU28' | 'H2.5A' | 'LUS210' | 'LPC6Z'
  readonly kind: 'hold-down' | 'sloped-hanger' | 'hurricane-tie' | 'joist-hanger' | 'post-cap'
  readonly position: FramingVec3
  readonly quantity: number
  readonly attachedMemberIds: readonly string[]
  readonly sourceNodeId: string
  readonly vaultId?: string
  readonly codeRef: string
}

export type FramingEdgeType = 'DRIVEN_BY' | 'BEARS_ON' | 'RESISTS_THRUST' | 'FASTENED_BY' | 'CLEARS_VOLUME'

export interface FramingGraphEdge {
  readonly id: string
  readonly type: FramingEdgeType
  readonly from: string
  readonly to: string
  readonly props?: Record<string, string | number | boolean>
}

export interface FramingVaultClerestoryWindow {
  readonly x: number
  readonly yMin: number
  readonly yMax: number
  readonly width: number
  readonly label?: string
}

export interface FramingVaultRoofClipPlane {
  readonly ridgeZ: number
  readonly ridgeY: number
  readonly slope: number
  readonly clearanceM: number
  readonly clipDirection: -1 | 1
}

export interface FramingVaultNorthArchBeam {
  readonly openMinX: number
  readonly openMaxX: number
  readonly bottomYM: number
  readonly topYM: number
  readonly thicknessM: number
}

export interface FramingVaultSpec {
  readonly nodeId: string
  readonly name: string
  readonly levelY: number
  readonly ridgeAxis: 'z'
  readonly ridgeCenterCoord: number
  readonly spanMin: number
  readonly spanMax: number
  readonly runMin: number
  readonly runMax: number
  readonly baseWallHeightM: number
  readonly plateHeightM: number
  readonly interiorSpringlineM: number
  readonly peakHeightM: number
  readonly flatStripWidthM: number
  readonly flatExtensionBounds?: {
    readonly xMin: number
    readonly xMax: number
    readonly zMin: number
    readonly zMax: number
    readonly heightM: number
  }
  readonly roofClipPlane?: FramingVaultRoofClipPlane
  readonly southClerestoryWindows?: readonly FramingVaultClerestoryWindow[]
  readonly northArchBeam?: FramingVaultNorthArchBeam
}

export interface AtticMechanicalChaseSpec {
  readonly halfWidthM: number
  readonly bottomYM: number
  readonly topYM: number
  readonly ridgeZ: number
  readonly codeRef: 'ANSI/TPI-1'
}

export interface FramingOpeningBox {
  readonly id: string
  readonly kind: 'hvac-duct' | 'hvac-plenum'
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
  readonly minZ: number
  readonly maxZ: number
}

export interface ExtractedHvacDuctSegment {
  readonly id: string
  readonly kind: 'duct-run' | 'plenum'
  readonly shape: 'round' | 'rectangular'
  readonly start: FramingVec3
  readonly end: FramingVec3
  readonly halfWidthM: number
  readonly halfHeightM: number
  readonly aabb: FramingOpeningBox
}

export interface ExtractedHvacSystemGeometry {
  readonly segments: readonly ExtractedHvacDuctSegment[]
  readonly plenums: readonly FramingOpeningBox[]
}

export interface FramingCrawlspaceGirderSpec {
  readonly axis: 'x' | 'z'
  readonly coord: number
  readonly start: number
  readonly end: number
  readonly girderY?: number
  readonly pierSpacingM?: number
  readonly footingY?: number
}

export interface FramingSpatialGraphValley {
  readonly start: FramingVec3
  readonly end: FramingVec3
  readonly facetIdA?: string
  readonly facetIdB?: string
}

export interface FramingSpatialGraphFootprintLevel {
  readonly polyXZ: readonly (readonly [number, number])[]
  readonly eaveY: number
}

export interface FramingSpatialGraphInput {
  readonly footprintLevels?: readonly FramingSpatialGraphFootprintLevel[]
  readonly valleySegments?: readonly FramingSpatialGraphValley[]
  readonly autoHoldDownCorners?: boolean
}

export interface CompileFramingGraphOptions {
  readonly getLevelY?: (node: Record<string, any>) => number
  readonly crawlspaceGirders?: readonly FramingCrawlspaceGirderSpec[]
  readonly holdDownCorners?: readonly [number, number][]
  readonly isFramedFloorSlab?: (slab: Record<string, any>) => boolean
  readonly ocSpacingM?: number
  readonly spatialGraph?: FramingSpatialGraphInput
}

export interface VaultClearanceIntrusion {
  readonly memberId: string
  readonly role: FramingMemberRole
  readonly sourceNodeId: string
  readonly vaultId: string
  readonly intrusionDepthM: number
  readonly samplePoint: FramingVec3
}

export interface VaultFramingAudit {
  readonly vaultId: string
  readonly vaultName: string
  readonly collarTieCount: number
  readonly cathedralRafterCount: number
  readonly spandrelStudCount: number
  readonly gableStudCount: number
  readonly clerestoryWindowCount: number
  readonly structuralRidgeBeamCount: number
  readonly archBeamCount: number
  readonly slopedHangerCount: number
  readonly intrusionCount: number
  readonly intrusions: readonly VaultClearanceIntrusion[]
}

export interface FramingMaterialTally {
  readonly count: number
  readonly linearFt: number
}

export interface FramingQuantitySummary {
  readonly totalMembers: number
  readonly totalHardwareCount: number
  readonly byBucket: {
    readonly studsAndRafters: number
    readonly platesJoistsAndBracing: number
    readonly headersAndBeams: number
    readonly piersAndFootings: number
    readonly holdDowns: number
  }
  readonly byMaterial: Record<FramingMaterialClass, FramingMaterialTally>
  readonly bySystemAndMaterial: Record<FramingSystemGroup, Record<FramingMaterialClass, FramingMaterialTally>>
  readonly byRole: Record<string, FramingMaterialTally>
  readonly hardwareBySku: Record<string, number>
}

export interface StructuralFramingGraph {
  readonly schemaVersion: 'structural-framing-graph/1.0'
  readonly vaults: readonly FramingVaultSpec[]
  readonly members: readonly FramingMemberNode[]
  readonly hardware: readonly FramingHardwareNode[]
  readonly edges: readonly FramingGraphEdge[]
  readonly vaultAudits: readonly VaultFramingAudit[]
  readonly summary: FramingQuantitySummary
}

export interface FramingGraphDiff {
  readonly beforeMemberCount: number
  readonly afterMemberCount: number
  readonly deltaMemberCount: number
  readonly beforeVaultCount: number
  readonly afterVaultCount: number
  readonly roleDeltas: ReadonlyArray<{
    readonly role: string
    readonly beforeCount: number
    readonly afterCount: number
    readonly deltaCount: number
    readonly beforeLf: number
    readonly afterLf: number
    readonly deltaLf: number
  }>
  readonly materialDeltas: ReadonlyArray<{
    readonly materialClass: FramingMaterialClass
    readonly beforeCount: number
    readonly afterCount: number
    readonly deltaCount: number
    readonly beforeLf: number
    readonly afterLf: number
    readonly deltaLf: number
  }>
  readonly hardwareDeltas: ReadonlyArray<{
    readonly sku: string
    readonly beforeQty: number
    readonly afterQty: number
    readonly deltaQty: number
  }>
}

const M_TO_FT = 3.280839895
const IN_TO_M = 0.0254

function r3(n: number): number {
  const v = Math.round(n * 1000) / 1000
  return Object.is(v, -0) ? 0 : v
}

function r2(n: number): number {
  const v = Math.round(n * 100) / 100
  return Object.is(v, -0) ? 0 : v
}

function finiteOr(val: unknown, fallback: number): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val)
    return Number.isFinite(n) ? n : fallback
  }
  return fallback
}

function insulationPadM(insulationR: unknown, material: unknown): number {
  const r = finiteOr(insulationR, 0)
  const mat = typeof material === 'string' ? material.toLowerCase() : ''
  if (mat.includes('copper') || mat.includes('lineset')) return 0.012
  if (r <= 0 && !mat.startsWith('flex')) return 0
  return r >= 8 ? 0.025 : 0.016
}

/**
 * Extracts world-space HVAC duct segments (`hvac:duct-run`) and plenum boxes (`hvac:plenum`)
 * directly from raw Pascal scene nodes without external dependencies.
 */
export function extractHvacDuctSegments(
  nodes: Record<string, Record<string, any>>,
  getLevelY?: (node: Record<string, any>) => number,
): ExtractedHvacSystemGeometry {
  const segments: ExtractedHvacDuctSegment[] = []
  const plenums: FramingOpeningBox[] = []
  const effGetLevelY = getLevelY ?? defaultGetLevelY(nodes)

  const resolveBaseY = (node: Record<string, any>): number => {
    const pNode = typeof node.parentId === 'string' ? nodes[node.parentId] : undefined
    if (pNode) return effGetLevelY(pNode)
    const lNode = typeof node.levelId === 'string' ? nodes[node.levelId] : undefined
    if (lNode) return effGetLevelY(lNode)
    return effGetLevelY(node)
  }

  for (const raw of Object.values(nodes)) {
    if (!raw || typeof raw !== 'object' || raw.visible === false) continue
    const nType = String(raw.type ?? '')
    const meta = (raw.metadata ?? {}) as Record<string, any>

    if (nType === 'hvac:duct-run') {
      const rawPath = Array.isArray(raw.path) ? raw.path : Array.isArray(meta.path) ? meta.path : []
      if (rawPath.length < 2) continue

      const shape: 'round' | 'rectangular' =
        (raw.shape ?? meta.shape) === 'rectangular' ? 'rectangular' : 'round'
      const insulM = insulationPadM(raw.insulationR ?? meta.insulationR, raw.material ?? meta.material)

      let halfW: number
      let halfH: number
      if (shape === 'rectangular') {
        const wIn = Math.max(2, finiteOr(raw.width ?? raw.widthIn ?? meta.width, 12))
        const hIn = Math.max(2, finiteOr(raw.height ?? raw.heightIn ?? meta.height, 8))
        halfW = (wIn * IN_TO_M) / 2 + insulM
        halfH = (hIn * IN_TO_M) / 2 + insulM
      } else {
        const dIn = Math.max(2, finiteOr(raw.diameter ?? raw.diameterIn ?? meta.diameter ?? raw.width, 8))
        const rM = (dIn * IN_TO_M) / 2 + insulM
        halfW = rM
        halfH = rM
      }

      const baseY = resolveBaseY(raw)
      const pts: FramingVec3[] = []
      for (const p of rawPath) {
        if (Array.isArray(p) && p.length >= 3) {
          pts.push([finiteOr(p[0], 0), baseY + finiteOr(p[1], 0), finiteOr(p[2], 0)])
        } else if (p && typeof p === 'object') {
          pts.push([finiteOr(p.x, 0), baseY + finiteOr(p.y, 0), finiteOr(p.z, 0)])
        }
      }

      const findAdjacentHorizUnit = (segIdx: number): [number, number] => {
        for (let step = 1; step < pts.length; step++) {
          for (const cand of [segIdx - step, segIdx + step]) {
            if (cand < 0 || cand >= pts.length - 1) continue
            const pa = pts[cand]!
            const pb = pts[cand + 1]!
            const dh = Math.hypot(pb[0] - pa[0], pb[2] - pa[2])
            if (dh >= 1e-3) return [(pb[0] - pa[0]) / dh, (pb[2] - pa[2]) / dh]
          }
        }
        return [0, 1]
      }

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i]!
        const b = pts[i + 1]!
        const segLenSq = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2
        if (segLenSq < 1e-6) continue
        const id = `${String(raw.id)}#${i}`
        let padX = halfW
        let padZ = halfW
        if (shape === 'rectangular') {
          const dHoriz = Math.hypot(b[0] - a[0], b[2] - a[2])
          if (dHoriz < 1e-3) {
            const [tx, tz] = findAdjacentHorizUnit(i)
            padX = Math.abs(tz) * halfW + Math.abs(tx) * halfH
            padZ = Math.abs(tx) * halfW + Math.abs(tz) * halfH
          } else {
            const tx = (b[0] - a[0]) / dHoriz
            const tz = (b[2] - a[2]) / dHoriz
            const slopeSin = Math.abs(b[1] - a[1]) / Math.sqrt(segLenSq)
            padX = Math.abs(tz) * halfW + Math.abs(tx) * Math.max(0.01, slopeSin * halfH)
            padZ = Math.abs(tx) * halfW + Math.abs(tz) * Math.max(0.01, slopeSin * halfH)
          }
        }
        const aabb: FramingOpeningBox = {
          id,
          kind: 'hvac-duct',
          minX: Math.min(a[0], b[0]) - padX,
          maxX: Math.max(a[0], b[0]) + padX,
          minY: Math.min(a[1], b[1]) - halfH,
          maxY: Math.max(a[1], b[1]) + halfH,
          minZ: Math.min(a[2], b[2]) - padZ,
          maxZ: Math.max(a[2], b[2]) + padZ,
        }
        segments.push({
          id,
          kind: 'duct-run',
          shape,
          start: a,
          end: b,
          halfWidthM: halfW,
          halfHeightM: halfH,
          aabb,
        })
      }
    } else if (nType === 'hvac:plenum') {
      const pos = Array.isArray(raw.position) ? raw.position : [0, 0, 0]
      const baseY = resolveBaseY(raw)
      const cx = finiteOr(pos[0], 0)
      const cy = baseY + finiteOr(pos[1], 0)
      const cz = finiteOr(pos[2], 0)

      const rawW = Math.max(0.1, finiteOr(raw.width ?? meta.width, 0.508))
      const rawD = Math.max(0.1, finiteOr(raw.depth ?? meta.depth, 0.508))
      const wM = rawW > 4.5 ? rawW * IN_TO_M : rawW
      const dM = rawD > 4.5 ? rawD * IN_TO_M : rawD
      const hM = Math.max(0.15, finiteOr(raw.heightM ?? meta.heightM ?? raw.height ?? meta.height, 0.914))
      const insulM = insulationPadM(raw.insulationR ?? meta.insulationR, raw.material ?? meta.material)

      const minY = cy - insulM
      const maxY = cy + hM + insulM
      const halfW = wM / 2 + insulM
      const halfD = dM / 2 + insulM
      const id = String(raw.id)
      const box: FramingOpeningBox = {
        id,
        kind: 'hvac-plenum',
        minX: cx - halfW,
        maxX: cx + halfW,
        minY,
        maxY,
        minZ: cz - halfD,
        maxZ: cz + halfD,
      }
      plenums.push(box)
      segments.push({
        id,
        kind: 'plenum',
        shape: 'rectangular',
        start: [cx, minY, cz],
        end: [cx, maxY, cz],
        halfWidthM: Math.max(halfW, halfD),
        halfHeightM: (maxY - minY) / 2,
        aabb: box,
      })
    }
  }

  return { segments, plenums }
}

function clipSegmentOutsideExpandedAABB(
  a: FramingVec3,
  b: FramingVec3,
  box: FramingOpeningBox,
  marginM: number,
): Array<[FramingVec3, FramingVec3]> {
  const minB: FramingVec3 = [box.minX - marginM, box.minY - marginM, box.minZ - marginM]
  const maxB: FramingVec3 = [box.maxX + marginM, box.maxY + marginM, box.maxZ + marginM]
  const d: FramingVec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  let tEnter = 0
  let tExit = 1
  for (let axis = 0; axis < 3; axis++) {
    if (Math.abs(d[axis]!) < 1e-9) {
      if (a[axis]! < minB[axis]! || a[axis]! > maxB[axis]!) return [[a, b]]
    } else {
      const inv = 1 / d[axis]!
      let t1 = (minB[axis]! - a[axis]!) * inv
      let t2 = (maxB[axis]! - a[axis]!) * inv
      if (t1 > t2) {
        const tmp = t1
        t1 = t2
        t2 = tmp
      }
      if (t1 > tEnter) tEnter = t1
      if (t2 < tExit) tExit = t2
      if (tEnter > tExit) return [[a, b]]
    }
  }
  if (tEnter >= tExit) return [[a, b]]
  const out: Array<[FramingVec3, FramingVec3]> = []
  const lerpPt = (t: number): FramingVec3 => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]
  if (tEnter > 1e-4) out.push([a, lerpPt(tEnter)])
  if (tExit < 1 - 1e-4) out.push([lerpPt(tExit), b])
  return out
}

function clipSegmentOutsideHvac(
  a: FramingVec3,
  b: FramingVec3,
  hvac: ExtractedHvacSystemGeometry,
  memberHalfRadiusM: number,
  marginM = 0.035,
  memberHalfRadiusYM = memberHalfRadiusM,
  minPieceLenM = 0.14,
): Array<[FramingVec3, FramingVec3]> {
  if (hvac.segments.length === 0) return [[a, b]]
  let pieces: Array<[FramingVec3, FramingVec3]> = [[a, b]]

  for (const seg of hvac.segments) {
    const next: Array<[FramingVec3, FramingVec3]> = []
    const padXZ = marginM + memberHalfRadiusM
    const padY = marginM + memberHalfRadiusYM
    for (const [pa, pb] of pieces) {
      if (
        Math.max(pa[0], pb[0]) < seg.aabb.minX - padXZ ||
        Math.min(pa[0], pb[0]) > seg.aabb.maxX + padXZ ||
        Math.max(pa[1], pb[1]) < seg.aabb.minY - padY ||
        Math.min(pa[1], pb[1]) > seg.aabb.maxY + padY ||
        Math.max(pa[2], pb[2]) < seg.aabb.minZ - padXZ ||
        Math.min(pa[2], pb[2]) > seg.aabb.maxZ + padXZ
      ) {
        next.push([pa, pb])
        continue
      }
      if (seg.kind === 'plenum') {
        for (const [ca, cb] of clipSegmentOutsideExpandedAABB(pa, pb, seg.aabb, Math.max(padXZ, padY))) {
          if (Math.hypot(cb[0] - ca[0], cb[1] - ca[1], cb[2] - ca[2]) >= minPieceLenM) next.push([ca, cb])
        }
        continue
      }
      const dx = pb[0] - pa[0]
      const dy = pb[1] - pa[1]
      const dz = pb[2] - pa[2]
      const len = Math.hypot(dx, dy, dz)
      if (len < 1e-4) continue
      // Pre-clip [pa, pb] to the expanded AABB slab [tSlab0, tSlab1] so even very long members (>15m)
      // sample at <= 12mm resolution right across narrow linesets and ducts.
      let tSlab0 = 0
      let tSlab1 = 1
      const boundsMin: FramingVec3 = [seg.aabb.minX - padXZ, seg.aabb.minY - padY, seg.aabb.minZ - padXZ]
      const boundsMax: FramingVec3 = [seg.aabb.maxX + padXZ, seg.aabb.maxY + padY, seg.aabb.maxZ + padXZ]
      const dVec: FramingVec3 = [dx, dy, dz]
      let slabMiss = false
      for (let axis = 0; axis < 3; axis++) {
        const p0 = pa[axis]!
        const dv = dVec[axis]!
        const bMin = boundsMin[axis]!
        const bMax = boundsMax[axis]!
        if (Math.abs(dv) < 1e-9) {
          if (p0 < bMin || p0 > bMax) {
            slabMiss = true
            break
          }
        } else {
          let tNear = (bMin - p0) / dv
          let tFar = (bMax - p0) / dv
          if (tNear > tFar) {
            const tmp = tNear
            tNear = tFar
            tFar = tmp
          }
          if (tNear > tSlab0) tSlab0 = tNear
          if (tFar < tSlab1) tSlab1 = tFar
          if (tSlab0 > tSlab1) {
            slabMiss = true
            break
          }
        }
      }
      if (slabMiss) {
        next.push([pa, pb])
        continue
      }
      const ux = seg.end[0] - seg.start[0]
      const uy = seg.end[1] - seg.start[1]
      const uz = seg.end[2] - seg.start[2]
      const uLenSq = ux * ux + uy * uy + uz * uz
      const uHoriz = Math.hypot(ux, uz)
      const clearXZ = seg.halfWidthM + padXZ
      const clearY = seg.halfHeightM + padY
      const windowSpanT = Math.max(1e-6, tSlab1 - tSlab0)
      const windowLen = windowSpanT * len
      const steps = Math.max(12, Math.min(512, Math.ceil(windowLen / 0.012)))
      let hitMinT = Infinity
      let hitMaxT = -Infinity
      for (let s = 0; s <= steps; s++) {
        const t = tSlab0 + windowSpanT * (s / steps)
        const px = pa[0] + dx * t
        const py = pa[1] + dy * t
        const pz = pa[2] + dz * t
        let collides = false
        if (seg.shape === 'rectangular' && uHoriz < 1e-3) {
          collides =
            px > seg.aabb.minX - padXZ &&
            px < seg.aabb.maxX + padXZ &&
            py > seg.aabb.minY - padY &&
            py < seg.aabb.maxY + padY &&
            pz > seg.aabb.minZ - padXZ &&
            pz < seg.aabb.maxZ + padXZ
        } else {
          const sParam =
            uLenSq > 1e-8
              ? Math.max(
                  0,
                  Math.min(1, ((px - seg.start[0]) * ux + (py - seg.start[1]) * uy + (pz - seg.start[2]) * uz) / uLenSq),
                )
              : 0
          const qx = seg.start[0] + ux * sParam
          const qy = seg.start[1] + uy * sParam
          const qz = seg.start[2] + uz * sParam
          if (seg.shape === 'rectangular' && uHoriz >= 1e-3) {
            const tx = ux / uHoriz
            const tz = uz / uHoriz
            const dPerp = Math.abs(-(px - qx) * tz + (pz - qz) * tx)
            const dAlong = Math.max(0, Math.abs((px - qx) * tx + (pz - qz) * tz) - 0.005)
            const dVert = Math.abs(py - qy)
            const uLen = Math.sqrt(uLenSq)
            const capAlong = uLen > 1e-6 ? (Math.abs(uy) / uLen) * seg.halfHeightM : 0
            collides = dPerp < clearXZ && dVert < clearY && (sParam > 0 && sParam < 1 ? true : dAlong < padXZ + capAlong)
          } else {
            const dHoriz = Math.hypot(px - qx, pz - qz)
            const dVert = Math.abs(py - qy)
            collides = (dHoriz / clearXZ) ** 2 + (dVert / clearY) ** 2 < 1
          }
        }
        if (collides) {
          if (t < hitMinT) hitMinT = t
          if (t > hitMaxT) hitMaxT = t
        }
      }
      if (hitMinT > hitMaxT) {
        next.push([pa, pb])
      } else {
        const dt = windowSpanT / steps
        const t0 = Math.max(0, hitMinT - dt)
        const t1 = Math.min(1, hitMaxT + dt)
        if (t0 * len >= minPieceLenM) {
          next.push([pa, [pa[0] + dx * t0, pa[1] + dy * t0, pa[2] + dz * t0]])
        }
        if ((1 - t1) * len >= minPieceLenM) {
          next.push([[pa[0] + dx * t1, pa[1] + dy * t1, pa[2] + dz * t1], pb])
        }
      }
    }
    pieces = next
    if (pieces.length === 0) break
  }
  return pieces
}

function defaultGetLevelY(nodes: Record<string, any>): (node: Record<string, any>) => number {
  const levelWorldY = new Map<string, number>()
  const allNodes = Object.values(nodes)
  const insertionIdx = new Map<string, number>()
  allNodes.forEach((n, i) => {
    if (n && typeof n.id === 'string') insertionIdx.set(n.id, i)
  })
  const explicitLevelNum = (lvl: Record<string, any>): number =>
    typeof lvl.level === 'number' && Number.isFinite(lvl.level) ? lvl.level : Infinity

  for (const b of allNodes) {
    if (!b || b.type !== 'building') continue
    const bId = String(b.id)
    const baseY = Array.isArray(b.position) ? finiteOr(b.position[1], 0) : 0
    const seen = new Set<string>()
    const siblings: Record<string, any>[] = []
    const childIds: string[] = Array.isArray(b.children) ? b.children : []
    for (const cid of childIds) {
      const c = nodes[cid]
      if (c && c.type === 'level' && !seen.has(String(c.id))) {
        seen.add(String(c.id))
        siblings.push(c)
      }
    }
    for (const n of allNodes) {
      if (n && n.type === 'level' && n.parentId === bId && !seen.has(String(n.id))) {
        seen.add(String(n.id))
        siblings.push(n)
      }
    }
    siblings.sort((a, c) => {
      const la = explicitLevelNum(a)
      const lc = explicitLevelNum(c)
      if (la !== lc) return la - lc
      return (insertionIdx.get(String(a.id)) ?? 0) - (insertionIdx.get(String(c.id)) ?? 0)
    })
    let y = baseY
    for (const lvl of siblings) {
      const resolvedElev =
        typeof lvl.elevation === 'number' && Number.isFinite(lvl.elevation)
          ? lvl.elevation
          : typeof lvl.elevationM === 'number' && Number.isFinite(lvl.elevationM)
            ? lvl.elevationM
            : y
      levelWorldY.set(String(lvl.id), resolvedElev)
      y = resolvedElev + finiteOr(lvl.height, 2.7432)
    }
  }
  for (const n of allNodes) {
    if (!n || n.type !== 'level' || levelWorldY.has(String(n.id))) continue
    if (typeof n.elevation === 'number' && Number.isFinite(n.elevation)) {
      levelWorldY.set(String(n.id), n.elevation)
    } else if (typeof n.elevationM === 'number' && Number.isFinite(n.elevationM)) {
      levelWorldY.set(String(n.id), n.elevationM)
    } else {
      levelWorldY.set(String(n.id), finiteOr(n.level, 0) * finiteOr(n.height, 2.7432))
    }
  }

  return (node: Record<string, any>) => {
    let cur: any = node
    let guard = 0
    while (cur && guard++ < 8) {
      if (cur.type === 'level') return levelWorldY.get(String(cur.id)) ?? finiteOr(cur.elevation, 0)
      if (typeof cur.levelId === 'string' && levelWorldY.has(cur.levelId)) {
        return levelWorldY.get(cur.levelId)!
      }
      if (typeof cur.hostWallId === 'string' && nodes[cur.hostWallId]?.parentId) {
        const hp = String(nodes[cur.hostWallId]!.parentId)
        if (levelWorldY.has(hp)) return levelWorldY.get(hp)!
      }
      cur = typeof cur.parentId === 'string' ? nodes[cur.parentId] : null
    }
    return 0
  }
}

/** Resolve all vaulted `ceiling` nodes (`metadata.vaulted === true`) in a Pascal scene. */
export function resolveVaultedCeilingSpecsFromScene(
  nodes: Record<string, any>,
  getLevelY?: (node: Record<string, any>) => number,
): FramingVaultSpec[] {
  const lvlFn = getLevelY ?? defaultGetLevelY(nodes)
  const out: FramingVaultSpec[] = []
  for (const n of Object.values(nodes)) {
    if (!n || n.type !== 'ceiling') continue
    const meta = (n.metadata ?? {}) as Record<string, any>
    if (!meta.vaulted) continue

    const pts = Array.isArray(n.polygon) ? (n.polygon as [number, number][]) : []
    let polyMinX = Infinity
    let polyMaxX = -Infinity
    let polyMinZ = Infinity
    let polyMaxZ = -Infinity
    for (const pt of pts) {
      if (!Array.isArray(pt) || pt.length < 2 || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue
      if (pt[0] < polyMinX) polyMinX = pt[0]
      if (pt[0] > polyMaxX) polyMaxX = pt[0]
      if (pt[1] < polyMinZ) polyMinZ = pt[1]
      if (pt[1] > polyMaxZ) polyMaxZ = pt[1]
    }
    if (!Number.isFinite(polyMinX)) continue

    const spanMin = finiteOr(meta.spanMin, polyMinX)
    const spanMax = finiteOr(meta.spanMax, polyMaxX)
    const runMin = finiteOr(meta.runMin, polyMinZ)
    const runMax = finiteOr(meta.runMax, polyMaxZ)
    const nodeH = finiteOr(n.height, 2.743)
    const baseWallHeightM = finiteOr(meta.baseWallHeightM, nodeH > 0 ? nodeH : 2.743)
    const plateHeightM = finiteOr(meta.plateHeightM, baseWallHeightM)
    const interiorSpringlineM = finiteOr(meta.interiorSpringlineM, plateHeightM)
    const peakHeightM = finiteOr(meta.peakHeightM, interiorSpringlineM + 1.5)
    const flatStripWidthM = Math.max(0, finiteOr(meta.flatStripWidthM, 0))
    const ridgeCenterCoord = finiteOr(meta.ridgeCenterCoord, (spanMin + spanMax) / 2)

    let flatExtensionBounds: FramingVaultSpec['flatExtensionBounds']
    if (meta.flatExtensionBounds && typeof meta.flatExtensionBounds === 'object') {
      const ext = meta.flatExtensionBounds as Record<string, unknown>
      const xMin = finiteOr(ext.xMin, Number.NaN)
      const xMax = finiteOr(ext.xMax, Number.NaN)
      const zMin = finiteOr(ext.zMin, Number.NaN)
      const zMax = finiteOr(ext.zMax, Number.NaN)
      const heightM = finiteOr(ext.heightM, baseWallHeightM)
      if (Number.isFinite(xMin) && Number.isFinite(xMax) && Number.isFinite(zMin) && Number.isFinite(zMax) && xMax > xMin + 0.05 && zMax > zMin + 0.05) {
        flatExtensionBounds = { xMin, xMax, zMin, zMax, heightM }
      }
    }

    let roofClipPlane: FramingVaultRoofClipPlane | undefined
    if (meta.roofClipPlane && typeof meta.roofClipPlane === 'object') {
      const rc = meta.roofClipPlane as Record<string, unknown>
      const ridgeZ = finiteOr(rc.ridgeZ, Number.NaN)
      const ridgeY = finiteOr(rc.ridgeY, Number.NaN)
      const rcSlope = finiteOr(rc.slope, Number.NaN)
      const clearanceM = Math.max(0, finiteOr(rc.clearanceM, 0.22))
      const clipDirection: -1 | 1 = rc.clipDirection === -1 ? -1 : 1
      if (Number.isFinite(ridgeZ) && Number.isFinite(ridgeY) && Number.isFinite(rcSlope) && rcSlope > 0) {
        roofClipPlane = { ridgeZ, ridgeY, slope: rcSlope, clearanceM, clipDirection }
      }
    }

    let southClerestoryWindows: FramingVaultClerestoryWindow[] | undefined
    if (Array.isArray(meta.southClerestoryWindows)) {
      const cleaned: FramingVaultClerestoryWindow[] = []
      for (const cw of meta.southClerestoryWindows) {
        if (!cw || typeof cw !== 'object') continue
        const wRec = cw as Record<string, unknown>
        const x = finiteOr(wRec.x, Number.NaN)
        const yMin = finiteOr(wRec.yMin, Number.NaN)
        const yMax = finiteOr(wRec.yMax, Number.NaN)
        const width = finiteOr(wRec.width, Number.NaN)
        if (Number.isFinite(x) && Number.isFinite(yMin) && Number.isFinite(yMax) && Number.isFinite(width) && width > 0.1 && yMax > yMin + 0.1) {
          cleaned.push({ x, yMin, yMax, width, ...(typeof wRec.label === 'string' ? { label: wRec.label } : {}) })
        }
      }
      if (cleaned.length > 0) southClerestoryWindows = cleaned
    }

    let northArchBeam: FramingVaultNorthArchBeam | undefined
    if (meta.northArchBeam && typeof meta.northArchBeam === 'object') {
      const ab = meta.northArchBeam as Record<string, unknown>
      const openMinX = finiteOr(ab.openMinX, Number.NaN)
      const openMaxX = finiteOr(ab.openMaxX, Number.NaN)
      const bottomYM = finiteOr(ab.bottomYM, Number.NaN)
      if (Number.isFinite(openMinX) && Number.isFinite(openMaxX) && Number.isFinite(bottomYM) && openMaxX > openMinX + 0.1) {
        const topYM = finiteOr(ab.topYM, Math.max(bottomYM + 0.24, baseWallHeightM))
        const thicknessM = Math.max(0.089, finiteOr(ab.thicknessM, 0.203))
        northArchBeam = { openMinX, openMaxX, bottomYM, topYM, thicknessM }
      }
    }

    out.push({
      nodeId: String(n.id),
      name: String(n.name || 'Vaulted Ceiling'),
      levelY: lvlFn(n),
      ridgeAxis: 'z',
      ridgeCenterCoord,
      spanMin,
      spanMax,
      runMin,
      runMax,
      baseWallHeightM,
      plateHeightM,
      interiorSpringlineM,
      peakHeightM,
      flatStripWidthM,
      flatExtensionBounds,
      roofClipPlane,
      southClerestoryWindows,
      northArchBeam,
    })
  }
  return out
}

export function getVaultFlatBoundsX(spec: FramingVaultSpec): { flatMin: number; flatMax: number } {
  const halfFlat = spec.flatStripWidthM / 2
  const flatMin = Math.max(spec.spanMin + 0.05, spec.ridgeCenterCoord - halfFlat)
  const flatMax = Math.min(spec.spanMax - 0.05, spec.ridgeCenterCoord + halfFlat)
  return { flatMin, flatMax }
}

/** Sample the local vaulted ceiling interior drywall elevation (relative to levelY) at `(x, z)`. */
export function sampleVaultCeilingSurface(
  x: number,
  z: number,
  spec: FramingVaultSpec,
): { heightM: number; inVault: boolean; side: 'west' | 'east' | 'flat' | 'north-clip' | 'outside' } {
  if (x < spec.spanMin - 0.05 || x > spec.spanMax + 0.05 || z < spec.runMin - 0.05 || z > spec.runMax + 0.05) {
    return { heightM: spec.baseWallHeightM, inVault: false, side: 'outside' }
  }
  const { flatMin, flatMax } = getVaultFlatBoundsX(spec)
  let yTrap = spec.peakHeightM
  let side: 'west' | 'east' | 'flat' | 'north-clip' = 'flat'
  if (x < flatMin) {
    const run = Math.max(0.05, flatMin - spec.spanMin)
    const t = Math.max(0, Math.min(1, (x - spec.spanMin) / run))
    yTrap = spec.interiorSpringlineM + t * (spec.peakHeightM - spec.interiorSpringlineM)
    side = 'west'
  } else if (x > flatMax) {
    const run = Math.max(0.05, spec.spanMax - flatMax)
    const t = Math.max(0, Math.min(1, (spec.spanMax - x) / run))
    yTrap = spec.interiorSpringlineM + t * (spec.peakHeightM - spec.interiorSpringlineM)
    side = 'east'
  }
  let finalY = yTrap
  const clip = spec.roofClipPlane
  if (clip && clip.slope > 0) {
    const dz = (z - clip.ridgeZ) * clip.clipDirection
    if (dz > 0) {
      const yClip = clip.ridgeY - dz * clip.slope - clip.clearanceM
      if (yClip < finalY) {
        finalY = Math.max(spec.interiorSpringlineM, yClip)
        side = 'north-clip'
      }
    }
  }
  return { heightM: finalY, inVault: true, side }
}

/** Compute exact flat-strip `[xLeft, xRight]` at a given `z` accounting for perpendicular roof clip plane. */
function getVaultFlatBandAtZ(
  z: number,
  spec: FramingVaultSpec,
): { yPeakAtZ: number; xLeft: number; xRight: number } {
  const { flatMin, flatMax } = getVaultFlatBoundsX(spec)
  const yPeakAtZ = sampleVaultCeilingSurface(spec.ridgeCenterCoord, z, spec).heightM
  const riseTotal = Math.max(0.05, spec.peakHeightM - spec.interiorSpringlineM)
  const westRun = Math.max(0.05, flatMin - spec.spanMin)
  const eastRun = Math.max(0.05, spec.spanMax - flatMax)
  const tClip = Math.max(0, Math.min(1, (yPeakAtZ - spec.interiorSpringlineM) / riseTotal))
  const xLeft = Math.max(spec.spanMin + 0.05, Math.min(flatMin, spec.spanMin + tClip * westRun))
  const xRight = Math.min(spec.spanMax - 0.05, Math.max(flatMax, spec.spanMax - tClip * eastRun))
  return { yPeakAtZ, xLeft, xRight }
}

/** Clip an East-West line `z = const` against a 2D polygon and return sorted `[xMin, xMax]` intervals. */
function clipHorizLineToPoly(z: number, poly: [number, number][]): Array<[number, number]> {
  const xs: number[] = []
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, z1] = poly[j]!
    const [x2, z2] = poly[i]!
    if ((z1 <= z && z2 > z) || (z2 <= z && z1 > z)) {
      const t = (z - z1) / (z2 - z1)
      xs.push(x1 + t * (x2 - x1))
    }
  }
  xs.sort((a, b) => a - b)
  const out: Array<[number, number]> = []
  for (let i = 0; i + 1 < xs.length; i += 2) {
    if (xs[i + 1]! - xs[i]! > 0.25) out.push([xs[i]!, xs[i + 1]!])
  }
  return out
}

/** Subtract a set of 1D excluded `[min, max]` intervals from `[a, b]`, returning remaining intervals `> minLen`. */
function subtractIntervals1D(
  a: number,
  b: number,
  excludes: ReadonlyArray<[number, number]>,
  minLen = 0.20,
): Array<[number, number]> {
  if (b - a < minLen) return []
  let segs: Array<[number, number]> = [[a, b]]
  for (const [exA, exB] of excludes) {
    if (exB <= exA) continue
    const next: Array<[number, number]> = []
    for (const [sA, sB] of segs) {
      if (exB <= sA || exA >= sB) {
        next.push([sA, sB])
      } else {
        if (exA - sA >= minLen) next.push([sA, exA])
        if (sB - exB >= minLen) next.push([exB, sB])
      }
    }
    segs = next
  }
  return segs
}

function segLength3D(a: FramingVec3, b: FramingVec3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
}

/** Clip a 2D XZ segment `[a, b]` against an AABB `[minX, maxX] x [minZ, maxZ]`, returning `[t0, t1]` or `null`. */
function clipSegXZToBox(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): [number, number] | null {
  if (minX >= maxX || minZ >= maxZ) return null
  const dx = bx - ax
  const dz = bz - az
  let t0 = 0
  let t1 = 1
  const clip1D = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-9) return q > 0
    const r = q / p
    if (p < 0) {
      if (r > t1) return false
      if (r > t0) t0 = r
    } else {
      if (r < t0) return false
      if (r < t1) t1 = r
    }
    return true
  }
  if (
    !clip1D(-dx, ax - minX) ||
    !clip1D(dx, maxX - ax) ||
    !clip1D(-dz, az - minZ) ||
    !clip1D(dz, maxZ - az)
  ) {
    return null
  }
  return [t0, t1]
}

/** Clip a 3D world-space segment `[a, b]` outside all vault XZ footprints, returning remaining sub-segments `>= minLen`. */
function clipWorldSegOutsideVaults(
  a: FramingVec3,
  b: FramingVec3,
  vaultList: readonly FramingVaultSpec[],
  minLen = 0.25,
): Array<[FramingVec3, FramingVec3]> {
  const totalLen = segLength3D(a, b)
  if (!Number.isFinite(totalLen) || totalLen < minLen) return []
  if (vaultList.length === 0) return [[a, b]]
  const excludes: Array<[number, number]> = []
  for (const v of vaultList) {
    const hit = clipSegXZToBox(a[0], a[2], b[0], b[2], v.spanMin - 0.06, v.spanMax + 0.06, v.runMin - 0.02, v.runMax + 0.02)
    if (hit && hit[1] > hit[0] + 1e-6) {
      excludes.push([hit[0] * totalLen, hit[1] * totalLen])
    }
  }
  const keep = subtractIntervals1D(0, totalLen, excludes, minLen)
  return keep.map(([d0, d1]) => {
    const t0 = d0 / totalLen
    const t1 = d1 / totalLen
    return [
      [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0, a[2] + (b[2] - a[2]) * t0],
      [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1, a[2] + (b[2] - a[2]) * t1],
    ]
  })
}

/** True if a 3D segment dips inside the open interior volume of `vault` (Liang-Barsky XZ clip + <=0.25m sampling). */
function measureSegmentVaultIntrusion(
  a: FramingVec3,
  b: FramingVec3,
  vault: FramingVaultSpec,
  memberDepthM: number,
): { intrudes: boolean; depthM: number; samplePoint: FramingVec3 } {
  const marginXZ = 0.14
  const minX = vault.spanMin + marginXZ
  const maxX = vault.spanMax - marginXZ
  const minZ = vault.runMin + marginXZ
  const maxZ = vault.runMax - marginXZ
  const hit = clipSegXZToBox(a[0], a[2], b[0], b[2], minX, maxX, minZ, maxZ)
  if (!hit) return { intrudes: false, depthM: 0, samplePoint: a }
  const [t0, t1] = hit
  const dx = b[0] - a[0]
  const dz = b[2] - a[2]

  // Set floorCutY strictly below baseWallHeightM / springline so horizontal ceiling joists at yBase+0.06..0.08
  // inside standard-height vaults (plateHeightM === baseWallHeightM) are ALWAYS detected!
  const floorCutY = vault.levelY + Math.min(vault.baseWallHeightM, vault.interiorSpringlineM) - 0.04
  const halfDepth = memberDepthM * 0.45
  const totalLen = segLength3D(a, b)
  if (!Number.isFinite(totalLen) || totalLen <= 1e-6) return { intrudes: false, depthM: 0, samplePoint: a }
  const clippedLen = totalLen * Math.max(0, t1 - t0)
  const steps = Math.max(8, Math.ceil(clippedLen / 0.25))

  let worstDepth = 0
  let worstPt: FramingVec3 = a
  for (let i = 0; i <= steps; i++) {
    const frac = i === 0 ? 1e-3 : i === steps ? 1 - 1e-3 : i / steps
    const t = t0 + (t1 - t0) * frac
    const px = a[0] + dx * t
    const py = a[1] + (b[1] - a[1]) * t
    const pz = a[2] + dz * t
    if (py <= floorCutY) continue
    const ceilWorldY = vault.levelY + sampleVaultCeilingSurface(px, pz, vault).heightM
    const memberBottomY = py - halfDepth
    const intrusion = ceilWorldY - 0.03 - memberBottomY
    if (intrusion > worstDepth) {
      worstDepth = intrusion
      worstPt = [r3(px), r3(py), r3(pz)]
    }
  }
  return { intrudes: worstDepth > 0.02, depthM: r3(worstDepth), samplePoint: worstPt }
}

function emptyMaterialMap(): Record<FramingMaterialClass, FramingMaterialTally> {
  return {
    'spf-2x4': { count: 0, linearFt: 0 },
    'spf-2x6': { count: 0, linearFt: 0 },
    'syp-2x8': { count: 0, linearFt: 0 },
    'syp-2x10': { count: 0, linearFt: 0 },
    'syp-2x12': { count: 0, linearFt: 0 },
    lvl: { count: 0, linearFt: 0 },
    cmu: { count: 0, linearFt: 0 },
    concrete: { count: 0, linearFt: 0 },
  }
}

/**
 * Compile the complete, vault-aware Structural Framing Graph from a Pascal scene.
 */
export function compileStructuralFramingGraph(
  nodes: Record<string, any>,
  opts: CompileFramingGraphOptions = {},
): StructuralFramingGraph {
  const getLevelY = opts.getLevelY ?? defaultGetLevelY(nodes)
  const OC = Math.max(0.1, finiteOr(opts.ocSpacingM, 0.4064)) // 16" OC (clamped >= 0.1m against non-positive loop DoS)
  const vaults = resolveVaultedCeilingSpecsFromScene(nodes, getLevelY)

  const members: FramingMemberNode[] = []
  const hardware: FramingHardwareNode[] = []
  const edges: FramingGraphEdge[] = []

  let mSeq = 0
  let hSeq = 0
  let eSeq = 0

  const hvacGeometry = extractHvacDuctSegments(nodes, getLevelY)

  const addEdge = (
    type: FramingEdgeType,
    from: string,
    to: string,
    props?: Record<string, string | number | boolean>,
  ) => {
    if (!from || !to) return
    edges.push({ id: `fedge_${++eSeq}`, type, from, to, ...(props ? { props } : {}) })
  }

  const pushRawBoxMember = (params: {
    role: FramingMemberRole
    system: FramingSystemGroup
    visualBucket: FramingVisualBucket
    materialClass: FramingMaterialClass
    nominalSize: string
    center: FramingVec3
    size: FramingVec3
    lengthM: number
    rotY?: number
    rotX?: number
    rotZ?: number
    sourceNodeId: string
    vaultId?: string
    codeRef?: string
  }): string => {
    const id = `fmem_${++mSeq}`
    members.push({
      id,
      role: params.role,
      system: params.system,
      visualBucket: params.visualBucket,
      materialClass: params.materialClass,
      nominalSize: params.nominalSize,
      geomKind: 'box',
      center: [r3(params.center[0]), r3(params.center[1]), r3(params.center[2])],
      size: [r3(params.size[0]), r3(params.size[1]), r3(params.size[2])],
      rotY: params.rotY ?? 0,
      ...(params.rotX ? { rotX: params.rotX } : {}),
      ...(params.rotZ ? { rotZ: params.rotZ } : {}),
      lengthM: r3(params.lengthM),
      sourceNodeId: params.sourceNodeId,
      ...(params.vaultId ? { vaultId: params.vaultId } : {}),
      ...(params.codeRef ? { codeRef: params.codeRef } : {}),
    })
    addEdge('DRIVEN_BY', id, params.sourceNodeId)
    if (params.vaultId && params.vaultId !== params.sourceNodeId) {
      addEdge('DRIVEN_BY', id, params.vaultId, { via: 'vault-cascade' })
    }
    return id
  }

  const addBoxMember = (params: {
    role: FramingMemberRole
    system: FramingSystemGroup
    visualBucket: FramingVisualBucket
    materialClass: FramingMaterialClass
    nominalSize: string
    center: FramingVec3
    size: FramingVec3
    lengthM: number
    rotY?: number
    rotX?: number
    rotZ?: number
    sourceNodeId: string
    vaultId?: string
    codeRef?: string
  }): string => {
    if (
      hvacGeometry.segments.length === 0 ||
      params.rotX ||
      params.rotZ ||
      (params.system !== 'walls' && params.role !== 'floor-joist' && params.role !== 'rim-joist')
    ) {
      return pushRawBoxMember(params)
    }

    const [cx, cy, cz] = params.center
    const [sx, sy, sz] = params.size
    const isVertical = sy > sx && sy > sz
    if (isVertical) {
      const a: FramingVec3 = [cx, cy - sy * 0.5, cz]
      const b: FramingVec3 = [cx, cy + sy * 0.5, cz]
      const halfXZ = Math.hypot(sx * 0.5, sz * 0.5)
      const pieces = clipSegmentOutsideHvac(a, b, hvacGeometry, halfXZ, 0.02, 0.015, 0.06)
      if (pieces.length === 1 && Math.abs(pieces[0]![1][1] - pieces[0]![0][1] - sy) < 1e-3) {
        return pushRawBoxMember(params)
      }
      const mult = params.lengthM / Math.max(0.01, sy)
      let firstId = ''
      for (const [pa, pb] of pieces) {
        const pLen = pb[1] - pa[1]
        if (pLen < 0.06) continue
        const id = pushRawBoxMember({
          ...params,
          center: [cx, (pa[1] + pb[1]) * 0.5, cz],
          size: [sx, pLen, sz],
          lengthM: pLen * mult,
        })
        if (!firstId) firstId = id
      }
      return firstId
    }

    const ang = params.rotY ?? 0
    const dirX = Math.cos(ang)
    const dirZ = -Math.sin(ang)
    const a: FramingVec3 = [cx - dirX * (sx * 0.5), cy, cz - dirZ * (sx * 0.5)]
    const b: FramingVec3 = [cx + dirX * (sx * 0.5), cy, cz + dirZ * (sx * 0.5)]
    const pieces = clipSegmentOutsideHvac(a, b, hvacGeometry, sz * 0.5, 0.02, sy * 0.5, 0.08)
    if (
      pieces.length === 1 &&
      Math.abs(Math.hypot(pieces[0]![1][0] - pieces[0]![0][0], pieces[0]![1][2] - pieces[0]![0][2]) - sx) < 1e-3
    ) {
      return pushRawBoxMember(params)
    }
    const mult = params.lengthM / Math.max(0.01, sx)
    let firstId = ''
    for (const [pa, pb] of pieces) {
      const pLen = Math.hypot(pb[0] - pa[0], pb[2] - pa[2])
      if (pLen < 0.08) continue
      const id = pushRawBoxMember({
        ...params,
        center: [(pa[0] + pb[0]) * 0.5, cy, (pa[2] + pb[2]) * 0.5],
        size: [pLen, sy, sz],
        lengthM: pLen * mult,
      })
      if (!firstId) firstId = id
    }
    return firstId
  }

  const addSegMember = (params: {
    role: FramingMemberRole
    system: FramingSystemGroup
    visualBucket: FramingVisualBucket
    materialClass: FramingMaterialClass
    nominalSize: string
    start: FramingVec3
    end: FramingVec3
    widthM: number
    depthM: number
    sourceNodeId: string
    vaultId?: string
    codeRef?: string
  }): string | null => {
    const len = segLength3D(params.start, params.end)
    if (!Number.isFinite(len) || len < 0.04) return null
    const id = `fmem_${++mSeq}`
    members.push({
      id,
      role: params.role,
      system: params.system,
      visualBucket: params.visualBucket,
      materialClass: params.materialClass,
      nominalSize: params.nominalSize,
      geomKind: 'segment',
      start: [r3(params.start[0]), r3(params.start[1]), r3(params.start[2])],
      end: [r3(params.end[0]), r3(params.end[1]), r3(params.end[2])],
      widthM: r3(params.widthM),
      depthM: r3(params.depthM),
      lengthM: r3(len),
      sourceNodeId: params.sourceNodeId,
      ...(params.vaultId ? { vaultId: params.vaultId } : {}),
      ...(params.codeRef ? { codeRef: params.codeRef } : {}),
    })
    addEdge('DRIVEN_BY', id, params.sourceNodeId)
    if (params.vaultId && params.vaultId !== params.sourceNodeId) {
      addEdge('DRIVEN_BY', id, params.vaultId, { via: 'vault-cascade' })
    }
    return id
  }

  const addHardware = (params: {
    sku: FramingHardwareNode['sku']
    kind: FramingHardwareNode['kind']
    position: FramingVec3
    quantity?: number
    attachedMemberIds: readonly string[]
    sourceNodeId: string
    vaultId?: string
    codeRef: string
  }): string => {
    const validIds = params.attachedMemberIds.filter(Boolean)
    if (params.attachedMemberIds.length > 0 && validIds.length === 0) return ''
    const id = `fhw_${++hSeq}`
    hardware.push({
      id,
      sku: params.sku,
      kind: params.kind,
      position: [r3(params.position[0]), r3(params.position[1]), r3(params.position[2])],
      quantity: params.quantity ?? 1,
      attachedMemberIds: validIds,
      sourceNodeId: params.sourceNodeId,
      ...(params.vaultId ? { vaultId: params.vaultId } : {}),
      codeRef: params.codeRef,
    })
    for (const mid of validIds) {
      addEdge('FASTENED_BY', mid, id, { sku: params.sku })
    }
    return id
  }

  // Track which Z coordinates already received cross-gable cathedral collar ties per vault
  const coveredVaultCollarZs = new Map<string, number[]>()
  const coveredVaultRafterRanges = new Map<string, Array<{ zMin: number; zMax: number }>>()
  const vaultStructuralRidgeIds = new Map<string, string[]>()

  // =========================================================================
  // 1. COMPLETE WALL FRAMING (Plates, 16" OC Studs, Headers, King/Jack, Sills)
  // =========================================================================
  const wallNodes = Object.values(nodes).filter(
    (n) => n && n.type === 'wall' && Array.isArray(n.start) && Array.isArray(n.end),
  )
  for (const w of wallNodes) {
    const [x1, z1] = w.start as [number, number]
    const [x2, z2] = w.end as [number, number]
    if (!Number.isFinite(x1) || !Number.isFinite(z1) || !Number.isFinite(x2) || !Number.isFinite(z2)) continue
    const len = Math.hypot(x2 - x1, z2 - z1)
    if (!Number.isFinite(len) || len < 0.1) continue
    const h = Math.max(0.1, finiteOr(w.height, 2.743))
    const fullStudH = h - 0.114
    const rawThick = finiteOr(w.thickness, 0.14)
    const thick = Math.max(0.045, Math.min(rawThick - 0.02, Math.max(0.089, rawThick - 0.025)))
    const is2x6 = rawThick >= 0.16 || (/\bexterior\b/i.test(String(w.name ?? '')) && !/\bgarage\b/i.test(String(w.name ?? '')))
    const studMatClass: FramingMaterialClass = is2x6 ? 'spf-2x6' : 'spf-2x4'
    const studNom = is2x6 ? '2x6' : '2x4'
    const angle = -Math.atan2(z2 - z1, x2 - x1)
    const cos = (x2 - x1) / len
    const sin = (z2 - z1) / len
    const y0 = getLevelY(w)
    const wallId = String(w.id)

    const openings: Array<{ minX: number; maxX: number; botY: number; topY: number; isWindow: boolean }> = []
    for (const cid of (w.children ?? []) as string[]) {
      const ch = nodes[cid]
      if (!ch || (ch.type !== 'door' && ch.type !== 'window')) continue
      const ox = finiteOr(ch.position?.[0], 0)
      const oy = finiteOr(ch.position?.[1], 1)
      const ow = Math.max(0.1, finiteOr(ch.width, 0.9))
      const oh = Math.max(0.1, finiteOr(ch.height, 2.0))
      const isWindow = ch.type === 'window'
      const minX = Math.max(0.04, ox - ow / 2 - 0.025)
      const maxX = Math.min(len - 0.04, ox + ow / 2 + 0.025)
      if (maxX - minX < 0.1) continue
      const botY = isWindow ? Math.max(0.08, oy - oh / 2) : 0
      const topY = Math.min(h - 0.12, oy + oh / 2)
      if (topY <= botY + 0.05) continue
      openings.push({ minX, maxX, botY, topY, isWindow })
    }

    const mx = (x1 + x2) / 2
    const mz = (z1 + z2) / 2
    addBoxMember({
      role: 'wall-bottom-plate',
      system: 'walls',
      visualBucket: 'plate-joist-brace',
      materialClass: studMatClass,
      nominalSize: studNom,
      center: [mx, y0 + 0.019, mz],
      size: [len, 0.038, thick],
      lengthM: len,
      rotY: angle,
      sourceNodeId: wallId,
      codeRef: 'IRC R602.3.2',
    })
    addBoxMember({
      role: 'wall-top-plate',
      system: 'walls',
      visualBucket: 'plate-joist-brace',
      materialClass: studMatClass,
      nominalSize: `(2) ${studNom}`,
      center: [mx, y0 + h - 0.038, mz],
      size: [len, 0.076, thick],
      lengthM: len * 2,
      rotY: angle,
      sourceNodeId: wallId,
      codeRef: 'IRC R602.3.2',
    })

    const studXs = new Set<number>([0.02, len - 0.02])
    for (let d = OC; d < len - 0.04; d += OC) studXs.add(Number(d.toFixed(3)))

    for (const op of openings) {
      const span = op.maxX - op.minX
      const isWide = span > 1.8
      const headerDepth = isWide ? 0.286 : 0.235
      const headerBotY = op.topY
      const headerTopY = Math.min(h - 0.076, headerBotY + headerDepth)
      const actualHeaderH = Math.max(0.14, headerTopY - headerBotY)
      const hMid = (op.minX + op.maxX) / 2
      const hdrId = addBoxMember({
        role: 'wall-header',
        system: 'walls',
        visualBucket: 'header-beam',
        materialClass: isWide ? 'syp-2x12' : 'syp-2x10',
        nominalSize: isWide ? '(2) 2x12' : '(2) 2x10',
        center: [x1 + cos * hMid, y0 + headerBotY + actualHeaderH / 2, z1 + sin * hMid],
        size: [span + 0.076, actualHeaderH, thick],
        lengthM: (span + 0.076) * 2,
        rotY: angle,
        sourceNodeId: wallId,
        codeRef: 'IRC R602.7',
      })
      for (const edgeX of [op.minX, op.maxX]) {
        const jackSign = edgeX === op.minX ? -1 : 1
        const jx = Math.max(0.02, Math.min(len - 0.02, edgeX + jackSign * 0.019))
        const kx = Math.max(0.02, Math.min(len - 0.02, edgeX + jackSign * 0.057))
        const jackH = Math.max(0.2, headerBotY - 0.038)
        const jackId = addBoxMember({
          role: 'wall-jack-stud',
          system: 'walls',
          visualBucket: 'stud-rafter',
          materialClass: studMatClass,
          nominalSize: studNom,
          center: [x1 + cos * jx, y0 + 0.038 + jackH / 2, z1 + sin * jx],
          size: [0.038, jackH, thick],
          lengthM: jackH,
          rotY: angle,
          sourceNodeId: wallId,
          codeRef: 'IRC R602.7',
        })
        addEdge('BEARS_ON', hdrId, jackId)
        if (fullStudH >= 0.04) {
          addBoxMember({
            role: 'wall-king-stud',
            system: 'walls',
            visualBucket: 'stud-rafter',
            materialClass: studMatClass,
            nominalSize: studNom,
            center: [x1 + cos * kx, y0 + 0.038 + fullStudH / 2, z1 + sin * kx],
            size: [0.038, fullStudH, thick],
            lengthM: fullStudH,
            rotY: angle,
            sourceNodeId: wallId,
            codeRef: 'IRC R602.7',
          })
        }
      }
      if (op.isWindow && op.botY > 0.12) {
        addBoxMember({
          role: 'wall-sill',
          system: 'walls',
          visualBucket: 'header-beam',
          materialClass: studMatClass,
          nominalSize: `(2) ${studNom}`,
          center: [x1 + cos * hMid, y0 + op.botY - 0.038, z1 + sin * hMid],
          size: [span, 0.076, thick],
          lengthM: span * 2,
          rotY: angle,
          sourceNodeId: wallId,
          codeRef: 'IRC R602.3',
        })
      }
    }

    for (const sx of studXs) {
      const px = x1 + cos * sx
      const pz = z1 + sin * sx
      const hitOp = openings.find((op) => sx >= op.minX - 0.06 && sx <= op.maxX + 0.06)
      if (!hitOp) {
        if (fullStudH >= 0.04) {
          addBoxMember({
            role: 'wall-stud',
            system: 'walls',
            visualBucket: 'stud-rafter',
            materialClass: studMatClass,
            nominalSize: studNom,
            center: [px, y0 + 0.038 + fullStudH / 2, pz],
            size: [0.038, fullStudH, thick],
            lengthM: fullStudH,
            rotY: angle,
            sourceNodeId: wallId,
            codeRef: 'IRC R602.3',
          })
        }
      } else if (sx > hitOp.minX + 0.04 && sx < hitOp.maxX - 0.04) {
        if (hitOp.isWindow && hitOp.botY > 0.16) {
          const cH = hitOp.botY - 0.076 - 0.038
          if (cH > 0.06) {
            addBoxMember({
              role: 'wall-cripple',
              system: 'walls',
              visualBucket: 'stud-rafter',
              materialClass: studMatClass,
              nominalSize: studNom,
              center: [px, y0 + 0.038 + cH / 2, pz],
              size: [0.038, cH, thick],
              lengthM: cH,
              rotY: angle,
              sourceNodeId: wallId,
            })
          }
        }
        const headerSpan = hitOp.maxX - hitOp.minX
        const headerDepth = headerSpan > 1.8 ? 0.286 : 0.235
        const topStart = hitOp.topY + headerDepth
        const topCrippleH = h - 0.076 - topStart
        if (topCrippleH > 0.06) {
          addBoxMember({
            role: 'wall-cripple',
            system: 'walls',
            visualBucket: 'stud-rafter',
            materialClass: studMatClass,
            nominalSize: studNom,
            center: [px, y0 + topStart + topCrippleH / 2, pz],
            size: [0.038, topCrippleH, thick],
            lengthM: topCrippleH,
            rotY: angle,
            sourceNodeId: wallId,
          })
        }
      }
    }
  }

  // =========================================================================
  // 2. COMPLETE CRAWLSPACE / SUBFLOOR FRAMING (2×10 Joists, Rims, Girders, Piers)
  // =========================================================================
  const defaultFloorFilter = (s: Record<string, any>) => {
    const nm = String(s.name ?? '')
    if (/patio|driveway|walkway|sidewalk|garage|step|stoop/i.test(nm)) return false
    const elev = finiteOr(s.elevation, 0)
    return elev >= -0.06
  }
  const floorSlabs = Object.values(nodes).filter(
    (n) => n && n.type === 'slab' && Array.isArray(n.polygon) && (opts.isFramedFloorSlab ?? defaultFloorFilter)(n),
  )

  for (const slab of floorSlabs) {
    const rawPoly = slab.polygon as [number, number][]
    const poly = rawPoly.filter((pt) => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]))
    if (poly.length < 3) continue
    const slabId = String(slab.id)
    const y0 = getLevelY(slab) + finiteOr(slab.elevation, 0)
    const joistY = y0 - 0.13
    let minZ = Infinity
    let maxZ = -Infinity
    for (const [, z] of poly) {
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
    }
    if (!Number.isFinite(minZ) || !Number.isFinite(maxZ) || maxZ - minZ > 500) continue
    // Compute signed area in XZ and exact inward-offset miter vertices so perimeter rim joists
    // stay strictly behind exterior siding/foundation at convex, concave, and collinear corners
    let signedArea2 = 0
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i]!
      const [bx, bz] = poly[(i + 1) % poly.length]!
      signedArea2 += ax * bz - bx * az
    }
    const inwardSign = signedArea2 >= 0 ? 1 : -1
    const rimInsetM = 0.065
    const nPoly = poly.length
    const offsetPoly: Array<[number, number]> = []
    for (let i = 0; i < nPoly; i++) {
      const prev = poly[(i - 1 + nPoly) % nPoly]!
      const curr = poly[i]!
      const next = poly[(i + 1) % nPoly]!
      const e1x = curr[0] - prev[0]
      const e1z = curr[1] - prev[1]
      const e2x = next[0] - curr[0]
      const e2z = next[1] - curr[1]
      const l1 = Math.hypot(e1x, e1z)
      const l2 = Math.hypot(e2x, e2z)
      if (l1 < 1e-6 || l2 < 1e-6) {
        offsetPoly.push([curr[0], curr[1]])
        continue
      }
      const u1x = e1x / l1
      const u1z = e1z / l1
      const u2x = e2x / l2
      const u2z = e2z / l2
      const n1x = -u1z * inwardSign
      const n1z = u1x * inwardSign
      const n2x = -u2z * inwardSign
      const n2z = u2x * inwardSign
      // Intersect offset edge 1 (p1 + t*u1) with offset edge 2 (p2 + s*u2)
      const p1x = curr[0] + n1x * rimInsetM
      const p1z = curr[1] + n1z * rimInsetM
      const p2x = curr[0] + n2x * rimInsetM
      const p2z = curr[1] + n2z * rimInsetM
      const denom = u1x * u2z - u1z * u2x
      if (Math.abs(denom) < 1e-4) {
        if (u1x * u2x + u1z * u2z >= 0) {
          // True 0° collinear vertex: shift straight inward along edge normal
          offsetPoly.push([p2x, p2z])
        } else {
          // 180° hairpin reversal: step inward along -u1 rather than perpendicular outside the spike
          offsetPoly.push([curr[0] - u1x * rimInsetM, curr[1] - u1z * rimInsetM])
        }
      } else {
        const dx = p2x - p1x
        const dz = p2z - p1z
        const t = (dx * u2z - dz * u2x) / denom
        const mx = p1x + t * u1x
        const mz = p1z + t * u1z
        const miterDist = Math.hypot(mx - curr[0], mz - curr[1])
        const maxMiter = rimInsetM * 3.0
        if (miterDist > maxMiter && miterDist > 1e-6) {
          const s = maxMiter / miterDist
          offsetPoly.push([curr[0] + (mx - curr[0]) * s, curr[1] + (mz - curr[1]) * s])
        } else {
          offsetPoly.push([mx, mz])
        }
      }
    }
    for (let i = 0; i < nPoly; i++) {
      const [ax, az] = offsetPoly[i]!
      const [bx, bz] = offsetPoly[(i + 1) % nPoly]!
      const edgeLen = Math.hypot(bx - ax, bz - az)
      if (!Number.isFinite(edgeLen) || edgeLen < 0.15) continue
      const ang = -Math.atan2(bz - az, bx - ax)
      addBoxMember({
        role: 'rim-joist',
        system: 'floor',
        visualBucket: 'header-beam',
        materialClass: 'syp-2x10',
        nominalSize: '2x10',
        center: [(ax + bx) / 2, joistY, (az + bz) / 2],
        size: [edgeLen, 0.235, 0.044],
        lengthM: edgeLen,
        rotY: ang,
        sourceNodeId: slabId,
        codeRef: 'IRC R502.7',
      })
    }
    for (let jz = minZ + 0.15; jz <= maxZ - 0.12; jz += OC) {
      const spans = clipHorizLineToPoly(jz, poly)
      for (const [xa, xb] of spans) {
        const spanLen = xb - xa - 0.05
        if (spanLen < 0.2) continue
        addBoxMember({
          role: 'floor-joist',
          system: 'floor',
          visualBucket: 'plate-joist-brace',
          materialClass: 'syp-2x10',
          nominalSize: '2x10',
          center: [(xa + xb) / 2, joistY, jz],
          size: [spanLen, 0.235, 0.038],
          lengthM: spanLen,
          rotY: 0,
          sourceNodeId: slabId,
          codeRef: 'IRC R502.3',
        })
      }
    }
  }

  for (const [gi, g] of (opts.crawlspaceGirders ?? []).entries()) {
    const gy = finiteOr(g.girderY, -0.36)
    const fy = finiteOr(g.footingY, -0.60)
    const gStart = finiteOr(g.start, Number.NaN)
    const gEnd = finiteOr(g.end, Number.NaN)
    const gCoord = finiteOr(g.coord, Number.NaN)
    if (!Number.isFinite(gStart) || !Number.isFinite(gEnd) || !Number.isFinite(gCoord)) continue
    const gMin = Math.min(gStart, gEnd)
    const gMax = Math.max(gStart, gEnd)
    const len = gMax - gMin
    if (len < 0.1) continue
    const mid = (gMin + gMax) / 2
    const pierStep = Math.max(0.25, finiteOr(g.pierSpacingM, 2.45))
    const girderSrc = floorSlabs[0]?.id ? String(floorSlabs[0].id) : `crawlspace_girder_${gi + 1}`
    if (g.axis === 'x') {
      const girderId = addBoxMember({
        role: 'crawlspace-girder',
        system: 'floor',
        visualBucket: 'header-beam',
        materialClass: 'syp-2x10',
        nominalSize: '(4) 2x10',
        center: [gCoord, gy, mid],
        size: [0.152, 0.235, len],
        lengthM: len * 4,
        rotY: 0,
        sourceNodeId: girderSrc,
        codeRef: 'IRC R502.5',
      })
      addBoxMember({
        role: 'girder-blocking',
        system: 'floor',
        visualBucket: 'plate-joist-brace',
        materialClass: 'syp-2x10',
        nominalSize: '2x10',
        center: [gCoord, gy + 0.235, mid],
        size: [0.038, 0.22, len],
        lengthM: len,
        rotY: 0,
        sourceNodeId: girderSrc,
      })
      for (let p = gMin + 0.85; p <= gMax - 0.65; p += pierStep) {
        const pierH = Math.max(0.16, gy - 0.118 - (fy + 0.08))
        const pierId = addBoxMember({
          role: 'cmu-pier',
          system: 'floor',
          visualBucket: 'pier-footing',
          materialClass: 'cmu',
          nominalSize: '16"x16" CMU',
          center: [gCoord, fy + 0.08 + pierH / 2, p],
          size: [0.406, pierH, 0.406],
          lengthM: pierH,
          sourceNodeId: girderSrc,
          codeRef: 'IRC R404.1',
        })
        const ftgId = addBoxMember({
          role: 'spread-footing',
          system: 'floor',
          visualBucket: 'pier-footing',
          materialClass: 'concrete',
          nominalSize: '36"x36"x10" Footing',
          center: [gCoord, fy + 0.04, p],
          size: [0.914, 0.10, 0.914],
          lengthM: 0.914,
          sourceNodeId: girderSrc,
          codeRef: 'IRC R403.1',
        })
        addEdge('BEARS_ON', girderId, pierId)
        addEdge('BEARS_ON', pierId, ftgId)
      }
    } else {
      const girderId = addBoxMember({
        role: 'crawlspace-girder',
        system: 'floor',
        visualBucket: 'header-beam',
        materialClass: 'syp-2x10',
        nominalSize: '(4) 2x10',
        center: [mid, gy, gCoord],
        size: [len, 0.235, 0.152],
        lengthM: len * 4,
        rotY: 0,
        sourceNodeId: girderSrc,
        codeRef: 'IRC R502.5',
      })
      addBoxMember({
        role: 'girder-blocking',
        system: 'floor',
        visualBucket: 'plate-joist-brace',
        materialClass: 'syp-2x10',
        nominalSize: '2x10',
        center: [mid, gy + 0.235, gCoord],
        size: [len, 0.22, 0.038],
        lengthM: len,
        rotY: 0,
        sourceNodeId: girderSrc,
      })
      for (let p = gMin + 0.85; p <= gMax - 0.65; p += pierStep) {
        const pierH = Math.max(0.16, gy - 0.118 - (fy + 0.08))
        const pierId = addBoxMember({
          role: 'cmu-pier',
          system: 'floor',
          visualBucket: 'pier-footing',
          materialClass: 'cmu',
          nominalSize: '16"x16" CMU',
          center: [p, fy + 0.08 + pierH / 2, gCoord],
          size: [0.406, pierH, 0.406],
          lengthM: pierH,
          sourceNodeId: girderSrc,
          codeRef: 'IRC R404.1',
        })
        const ftgId = addBoxMember({
          role: 'spread-footing',
          system: 'floor',
          visualBucket: 'pier-footing',
          materialClass: 'concrete',
          nominalSize: '36"x36"x10" Footing',
          center: [p, fy + 0.04, gCoord],
          size: [0.914, 0.10, 0.914],
          lengthM: 0.914,
          sourceNodeId: girderSrc,
          codeRef: 'IRC R403.1',
        })
        addEdge('BEARS_ON', girderId, pierId)
        addEdge('BEARS_ON', pierId, ftgId)
      }
    }
  }

  // =========================================================================
  // 3. VAULT-AWARE & VALLEY-CLIPPED BRACED ROOF FRAMING (`roof-segment`)
  // =========================================================================
  const roofSegs = Object.values(nodes).filter((n) => n && n.type === 'roof-segment')

  // Precompute conditioned roof footprints & attic Y envelopes so interior gable-end studs
  // inside intersecting pitched roofs are cleanly omitted (> 0.12m interior margin).
  interface PitchedRoofEnvelope {
    readonly segId: string
    readonly kind: 'gable' | 'gable-valley-clip' | 'shed' | 'x-shed'
    readonly px: number
    readonly pz: number
    readonly cosR: number
    readonly sinR: number
    readonly localMinX: number
    readonly localMaxX: number
    readonly localMinZ: number
    readonly localMaxZ: number
    readonly yAtticMin: number
    readonly yAtticMax: number
    readonly rPeakY: number
    readonly rSlope: number
    readonly halfWidthM: number
    readonly halfDepthM: number
    readonly reverseX?: boolean
  }
  const resolveRoofSegWorldPose = (
    rs: Record<string, any>,
  ): { px: number; pz: number; yBase: number; rot: number } => {
    const pRoof = rs.parentId ? nodes[rs.parentId] : null
    const levelBaseY = pRoof ? getLevelY(pRoof) : getLevelY(rs)
    const sPos = Array.isArray(rs.position) ? rs.position : null
    const sx = sPos ? finiteOr(sPos[0], 0) : 0
    const sy = sPos ? finiteOr(sPos[1], pRoof?.type === 'roof' && Array.isArray(pRoof.position) ? 0 : 2.743) : 2.743
    const sz = sPos ? finiteOr(sPos[2], 0) : 0
    const sRot = finiteOr(rs.rotation, 0)
    if (pRoof && pRoof.type === 'roof') {
      const pPos = Array.isArray(pRoof.position) ? pRoof.position : [0, 0, 0]
      const rx = finiteOr(pPos[0], 0)
      const ry = finiteOr(pPos[1], 0)
      const rz = finiteOr(pPos[2], 0)
      const rRot = finiteOr(pRoof.rotation, 0)
      const cR = Math.cos(rRot)
      const sR = Math.sin(rRot)
      return {
        px: rx + sx * cR + sz * sR,
        pz: rz - sx * sR + sz * cR,
        yBase: levelBaseY + ry + sy,
        rot: rRot + sRot,
      }
    }
    return {
      px: sx,
      pz: sz,
      yBase: levelBaseY + sy,
      rot: sRot,
    }
  }

  const pitchedRoofEnvelopes: PitchedRoofEnvelope[] = []
  for (const rs of roofSegs) {
    const rMeta = (rs.metadata ?? {}) as Record<string, any>
    const rsIsXShed = (rs.actualRoofStyle === 'shed' || rMeta.actualRoofStyle === 'shed') && rs.roofType !== 'shed'
    if (rs.roofType !== 'gable' && rs.roofType !== 'shed' && !rsIsXShed) continue
    if (rMeta.openSides) continue
    const { px: rpx, pz: rpz, yBase: rYBase, rot: rRot } = resolveRoofSegWorldPose(rs)
    const rw = Math.max(0.2, finiteOr(rs.width, 4))
    const rd = Math.max(0.2, finiteOr(rs.depth, 8))
    const rPitchDeg = Math.max(0.5, Math.min(80, finiteOr(rs.pitch, 28.4)))
    let rSlope = Math.max(0.01, Math.tan((rPitchDeg * Math.PI) / 180))
    const rWallH = Math.max(0, finiteOr(rs.wallHeight, 0.14))

    let envCosR = Math.cos(rRot)
    let envSinR = Math.sin(rRot)
    let lMinX = -rw / 2
    let lMaxX = rw / 2
    let lMinZ = -rd / 2
    let lMaxZ = rd / 2
    let rPeakY = rYBase + rWallH + (rd / 2) * rSlope
    let envKind: 'gable' | 'gable-valley-clip' | 'shed' | 'x-shed' = rsIsXShed
      ? 'x-shed'
      : rs.roofType === 'shed'
        ? 'shed'
        : 'gable'
    let reverseX = false

    if (rsIsXShed) {
      const riseX = Math.max(0.05, finiteOr(rs.roofHeight, rw * rSlope))
      rSlope = riseX / rw
      rPeakY = rYBase + rWallH + riseX
      reverseX = Boolean(rMeta.reverseSlopeX)
    } else if (rs.roofType === 'gable' && rMeta.valleyClip && typeof rMeta.valleyClip === 'object') {
      // valleyClip cross-gables operate directly in world XZ around (rpx, rpz) with halfSpan = rd / 2
      envKind = 'gable-valley-clip'
      const vc = rMeta.valleyClip as Record<string, unknown>
      const pSign: 1 | -1 = vc.projectSign === -1 ? -1 : 1
      const hSlope = Math.max(0.05, finiteOr(vc.hostSlope, rSlope))
      rPeakY = rYBase + rWallH + (rd / 2) * rSlope
      const hRidgeZ = finiteOr(vc.hostRidgeZ, rpz - pSign * (rw / 2))
      const hRidgeY = finiteOr(vc.hostRidgeY, rPeakY + 0.3)
      const fWallZ = finiteOr(rMeta.frontFaceWorldZ, rpz + pSign * (rw / 2))
      const zPeak = hRidgeZ + pSign * Math.min(250, Math.max(0.02, (hRidgeY - rPeakY) / hSlope))
      envCosR = 1
      envSinR = 0
      lMinX = -rd / 2
      lMaxX = rd / 2
      lMinZ = Math.min(zPeak, fWallZ) - rpz
      lMaxZ = Math.max(zPeak, fWallZ) - rpz
    } else if (rs.roofType === 'gable') {
      const sH = finiteOr(rMeta.southRun, rd / 2)
      const nH = finiteOr(rMeta.northRun, rd / 2)
      const actN = typeof rMeta.northClipRun === 'number' ? Number(rMeta.northClipRun) : nH
      const actS = typeof rMeta.southClipRun === 'number' ? Number(rMeta.southClipRun) : sH
      lMinZ = -actN
      lMaxZ = actS
      rPeakY = rYBase + rWallH + Math.max(sH, nH) * rSlope
    } else if (rs.roofType === 'shed') {
      rPeakY = rYBase + rWallH + rd * rSlope
    }

    pitchedRoofEnvelopes.push({
      segId: String(rs.id),
      kind: envKind,
      px: rpx,
      pz: rpz,
      cosR: envCosR,
      sinR: envSinR,
      localMinX: lMinX,
      localMaxX: lMaxX,
      localMinZ: lMinZ,
      localMaxZ: lMaxZ,
      yAtticMin: rYBase - 0.05,
      yAtticMax: rPeakY + 0.05,
      rPeakY,
      rSlope,
      halfWidthM: rw / 2,
      halfDepthM: rd / 2,
      reverseX,
    })
  }

  const evalEnvelopeRoofY = (env: PitchedRoofEnvelope, lx: number, lz: number): number => {
    if (env.kind === 'gable-valley-clip') return env.rPeakY - Math.abs(lx) * env.rSlope
    if (env.kind === 'shed') return env.rPeakY - (lz + env.halfDepthM) * env.rSlope
    if (env.kind === 'x-shed') {
      return env.reverseX
        ? env.rPeakY - (env.halfWidthM - lx) * env.rSlope
        : env.rPeakY - (lx + env.halfWidthM) * env.rSlope
    }
    return env.rPeakY - Math.abs(lz) * env.rSlope
  }

  const clipWorldSegOutsideEnclosingRoofs = (
    ownerSegId: string,
    wa: FramingVec3,
    wb: FramingVec3,
    minLen = 0.18,
    clearanceM = 0.12,
  ): Array<[FramingVec3, FramingVec3]> => {
    const totalLen = segLength3D(wa, wb)
    if (!Number.isFinite(totalLen) || totalLen < minLen) return []
    if (pitchedRoofEnvelopes.length <= 1) return [[wa, wb]]

    const excludes: Array<[number, number]> = []
    const wy0 = wa[1]
    const wy1 = wb[1]
    const dwy = wy1 - wy0

    for (const env of pitchedRoofEnvelopes) {
      if (env.segId === ownerSegId) continue
      const yEnvFloor = env.yAtticMin - 0.40
      if (Math.min(wy0, wy1) > env.rPeakY || Math.max(wy0, wy1) < yEnvFloor) continue

      const dx0 = wa[0] - env.px
      const dz0 = wa[2] - env.pz
      const lx0 = dx0 * env.cosR - dz0 * env.sinR
      const lz0 = dx0 * env.sinR + dz0 * env.cosR

      const dx1 = wb[0] - env.px
      const dz1 = wb[2] - env.pz
      const lx1 = dx1 * env.cosR - dz1 * env.sinR
      const lz1 = dx1 * env.sinR + dz1 * env.cosR

      const hit = clipSegXZToBox(
        lx0,
        lz0,
        lx1,
        lz1,
        env.localMinX + 0.10,
        env.localMaxX - 0.10,
        env.localMinZ + 0.10,
        env.localMaxZ - 0.10,
      )
      if (!hit || hit[1] <= hit[0] + 1e-5) continue

      let t0 = hit[0]
      let t1 = hit[1]
      const yAtT0 = wy0 + dwy * t0
      const yAtT1 = wy0 + dwy * t1
      if (yAtT0 < yEnvFloor && yAtT1 < yEnvFloor) continue
      if (Math.abs(dwy) > 1e-6) {
        if (yAtT0 < yEnvFloor) t0 = Math.max(t0, (yEnvFloor - wy0) / dwy)
        if (yAtT1 < yEnvFloor) t1 = Math.min(t1, (yEnvFloor - wy0) / dwy)
      }
      if (t1 <= t0 + 1e-5) continue

      const dlx = lx1 - lx0
      const dlz = lz1 - lz0
      const splits = [t0, t1]
      if (env.kind === 'gable-valley-clip' && Math.abs(dlx) > 1e-6) {
        const tZero = -lx0 / dlx
        if (tZero > t0 + 1e-5 && tZero < t1 - 1e-5) splits.push(tZero)
      } else if (env.kind === 'gable' && Math.abs(dlz) > 1e-6) {
        const tZero = -lz0 / dlz
        if (tZero > t0 + 1e-5 && tZero < t1 - 1e-5) splits.push(tZero)
      }
      splits.sort((p, q) => p - q)

      for (let k = 0; k < splits.length - 1; k++) {
        const ta = splits[k]!
        const tb = splits[k + 1]!
        if (tb - ta <= 1e-5) continue
        const dA = evalEnvelopeRoofY(env, lx0 + dlx * ta, lz0 + dlz * ta) - (wy0 + dwy * ta + clearanceM)
        const dB = evalEnvelopeRoofY(env, lx0 + dlx * tb, lz0 + dlz * tb) - (wy0 + dwy * tb + clearanceM)
        if (dA > 0 && dB > 0) {
          excludes.push([ta * totalLen, tb * totalLen])
        } else if (dA > 0 && dB <= 0) {
          const tc = ta + (tb - ta) * (dA / (dA - dB))
          if (tc > ta + 1e-5) excludes.push([ta * totalLen, tc * totalLen])
        } else if (dA <= 0 && dB > 0) {
          const tc = ta + (tb - ta) * (-dA / (dB - dA))
          if (tb > tc + 1e-5) excludes.push([tc * totalLen, tb * totalLen])
        }
      }
    }

    if (excludes.length === 0) return [[wa, wb]]
    const keep = subtractIntervals1D(0, totalLen, excludes, minLen)
    return keep.map(([d0, d1]) => {
      const u0 = d0 / totalLen
      const u1 = d1 / totalLen
      return [
        [wa[0] + (wb[0] - wa[0]) * u0, wa[1] + (wb[1] - wa[1]) * u0, wa[2] + (wb[2] - wa[2]) * u0],
        [wa[0] + (wb[0] - wa[0]) * u1, wa[1] + (wb[1] - wa[1]) * u1, wa[2] + (wb[2] - wa[2]) * u1],
      ]
    })
  }

  const isInteriorToOtherPitchedRoof = (
    ownerSegId: string,
    wx: number,
    wz: number,
    yBot: number,
    yTop: number,
  ): boolean => {
    for (const env of pitchedRoofEnvelopes) {
      if (env.segId === ownerSegId) continue
      if (Math.min(yTop, env.yAtticMax) - Math.max(yBot, env.yAtticMin) <= 0.10) continue
      const dx = wx - env.px
      const dz = wz - env.pz
      const lx = dx * env.cosR - dz * env.sinR
      const lz = dx * env.sinR + dz * env.cosR
      if (
        lx > env.localMinX + 0.12 &&
        lx < env.localMaxX - 0.12 &&
        lz > env.localMinZ + 0.12 &&
        lz < env.localMaxZ - 0.12
      ) {
        return true
      }
    }
    return false
  }

  const emitVerticalGableStudWithDuctCripples = (
    ownerSegId: string,
    worldX: number,
    worldZ: number,
    yBot: number,
    yTop: number,
    system: FramingSystemGroup,
    materialClass: FramingMaterialClass,
    nominalSize: string,
    widthM: number,
    depthM: number,
    vaultId?: string,
  ): void => {
    if (yTop - yBot <= 0.10) return
    if (isInteriorToOtherPitchedRoof(ownerSegId, worldX, worldZ, yBot, yTop)) return
    const halfRad = Math.max(widthM, depthM) * 0.5
    let intervals: Array<[number, number]> = [[yBot, yTop]]
    for (const dSeg of hvacGeometry.segments) {
      const padXZ = halfRad + 0.035
      if (
        worldX < dSeg.aabb.minX - padXZ ||
        worldX > dSeg.aabb.maxX + padXZ ||
        worldZ < dSeg.aabb.minZ - padXZ ||
        worldZ > dSeg.aabb.maxZ + padXZ
      ) {
        continue
      }
      if (dSeg.kind === 'plenum') {
        const cutBot = dSeg.aabb.minY - 0.04
        const cutTop = dSeg.aabb.maxY + 0.04
        const nextIntervals: Array<[number, number]> = []
        for (const [ia, ib] of intervals) {
          if (cutTop <= ia || cutBot >= ib) {
            nextIntervals.push([ia, ib])
          } else {
            if (cutBot - ia >= 0.08) nextIntervals.push([ia, cutBot])
            if (ib - cutTop >= 0.08) nextIntervals.push([cutTop, ib])
          }
        }
        intervals = nextIntervals
        if (intervals.length === 0) return
        continue
      }
      const ux = dSeg.end[0] - dSeg.start[0]
      const uy = dSeg.end[1] - dSeg.start[1]
      const uz = dSeg.end[2] - dSeg.start[2]
      const uHorizSq = ux * ux + uz * uz
      let hitsXZ = false
      let ductCenterYMin = Math.min(dSeg.start[1], dSeg.end[1])
      let ductCenterYMax = Math.max(dSeg.start[1], dSeg.end[1])
      if (uHorizSq < 1e-6) {
        if (dSeg.shape === 'rectangular') {
          hitsXZ =
            worldX > dSeg.aabb.minX - padXZ &&
            worldX < dSeg.aabb.maxX + padXZ &&
            worldZ > dSeg.aabb.minZ - padXZ &&
            worldZ < dSeg.aabb.maxZ + padXZ
        } else {
          hitsXZ = Math.hypot(worldX - dSeg.start[0], worldZ - dSeg.start[2]) < dSeg.halfWidthM + padXZ
        }
      } else {
        const sParam = Math.max(
          0,
          Math.min(1, ((worldX - dSeg.start[0]) * ux + (worldZ - dSeg.start[2]) * uz) / uHorizSq),
        )
        const qx = dSeg.start[0] + ux * sParam
        const qz = dSeg.start[2] + uz * sParam
        const uHoriz = Math.sqrt(uHorizSq)
        if (dSeg.shape === 'rectangular') {
          const tx = ux / uHoriz
          const tz = uz / uHoriz
          const dPerp = Math.abs(-(worldX - qx) * tz + (worldZ - qz) * tx)
          const dAlong = Math.max(0, Math.abs((worldX - qx) * tx + (worldZ - qz) * tz) - 0.005)
          const uLen = Math.hypot(uHoriz, uy)
          const capAlong = uLen > 1e-6 ? (Math.abs(uy) / uLen) * dSeg.halfHeightM : 0
          hitsXZ =
            dPerp < dSeg.halfWidthM + padXZ &&
            (sParam > 0 && sParam < 1 ? true : dAlong < capAlong + padXZ)
        } else {
          hitsXZ = Math.hypot(worldX - qx, worldZ - qz) < dSeg.halfWidthM + padXZ
        }
        if (hitsXZ) {
          const qy = dSeg.start[1] + uy * sParam
          const slopeSpanY = (Math.abs(uy) / uHoriz) * (dSeg.halfWidthM + padXZ)
          ductCenterYMin = qy - slopeSpanY
          ductCenterYMax = qy + slopeSpanY
        }
      }
      if (!hitsXZ) continue
      const cutBot = ductCenterYMin - dSeg.halfHeightM - 0.04
      const cutTop = ductCenterYMax + dSeg.halfHeightM + 0.04
      const nextIntervals: Array<[number, number]> = []
      for (const [ia, ib] of intervals) {
        if (cutTop <= ia || cutBot >= ib) {
          nextIntervals.push([ia, ib])
        } else {
          if (cutBot - ia >= 0.08) nextIntervals.push([ia, cutBot])
          if (ib - cutTop >= 0.08) nextIntervals.push([cutTop, ib])
        }
      }
      intervals = nextIntervals
      if (intervals.length === 0) return
    }

    for (const [ya, yb] of intervals) {
      const isCripple = ya > yBot + 1e-4 || yb < yTop - 1e-4
      addSegMember({
        role: isCripple ? 'wall-cripple' : 'gable-stud',
        system,
        visualBucket: 'stud-rafter',
        materialClass,
        nominalSize,
        start: [worldX, ya, worldZ],
        end: [worldX, yb, worldZ],
        widthM,
        depthM,
        sourceNodeId: ownerSegId,
        vaultId,
      })
    }
  }

  type GableWallStudCandidate = {
    readonly u: number
    readonly baseY: number
    readonly topY: number
  }

  type FramedGableWallSpec = {
    readonly sourceNodeId: string
    readonly system: FramingSystemGroup
    readonly materialClass: FramingMaterialClass
    readonly nominalSize: string
    readonly studWidthM: number
    readonly studDepthM: number
    readonly wallPtToWorld: (u: number, y: number) => FramingVec3
    readonly uMinBound: number
    readonly uMaxBound: number
    readonly baseYAtU: (u: number) => number
    readonly topYAtU: (u: number) => number
    readonly studs: ReadonlyArray<GableWallStudCandidate>
    readonly codeRef?: string
    readonly vaultId?: string
  }

  type GableWallDuctRect = {
    uMin: number
    uMax: number
    yMin: number
    yMax: number
  }

  // Wall-level framed HVAC duct chase openings for any gable wall plane (IRC R602.7):
  // merges duct/plenum penetrations, ensures uncut flanking king studs, emits horizontal
  // 2x4 headers & sills, trims interior studs into squarely seated cripples, and wires BEARS_ON edges.
  const emitFramedGableWallStuds = (spec: FramedGableWallSpec): void => {
    const {
      sourceNodeId,
      system,
      materialClass,
      nominalSize,
      studWidthM: studWidth,
      studDepthM: studDepth,
      wallPtToWorld,
      uMinBound,
      uMaxBound,
      baseYAtU,
      topYAtU,
      studs,
      codeRef,
      vaultId,
    } = spec
    if (studs.length === 0) return

    const pZero = wallPtToWorld(0, 0)
    const pOne = wallPtToWorld(1, 0)
    const originX = pZero[0]
    const originZ = pZero[2]
    const rawAx = pOne[0] - pZero[0]
    const rawAz = pOne[2] - pZero[2]
    const axisLen = Math.hypot(rawAx, rawAz)
    if (axisLen < 1e-6) return
    const axisUnitX = rawAx / axisLen
    const axisUnitZ = rawAz / axisLen

    const sortedStuds = studs
      .filter((s) => s.topY - s.baseY >= 0.08)
      .map((s) => {
        const wPt = wallPtToWorld(s.u, s.baseY)
        return { u: s.u, x: wPt[0], z: wPt[2], baseY: s.baseY, topY: s.topY }
      })
      .filter((s) => !isInteriorToOtherPitchedRoof(sourceNodeId, s.x, s.z, s.baseY, s.topY))
      .sort((a, b) => a.u - b.u)
    if (sortedStuds.length === 0) return

    const uWallMin = Math.min(uMinBound, sortedStuds[0]!.u)
    const uWallMax = Math.max(uMaxBound, sortedStuds[sortedStuds.length - 1]!.u)
    const wallYMin = Math.min(...sortedStuds.map((s) => s.baseY))
    const wallYMax = Math.max(...sortedStuds.map((s) => s.topY))

    const normX = -axisUnitZ
    const normZ = axisUnitX
    const padPerp = studDepth / 2 + 0.035
    const padU = studWidth / 2 + 0.035
    const padY = 0.04
    const rawRects: GableWallDuctRect[] = []

    const hvacSegs = (hvacGeometry as any)?.segments as Array<any> | undefined
    if (hvacSegs && hvacSegs.length > 0) {
      for (const dSeg of hvacSegs) {
        const sx = dSeg.start[0] as number
        const sy = dSeg.start[1] as number
        const sz = dSeg.start[2] as number
        const ex = dSeg.end[0] as number
        const ey = dSeg.end[1] as number
        const ez = dSeg.end[2] as number
        const hw = Math.max(0.02, finiteOr(dSeg.halfWidthM, 0.1))
        const hh = Math.max(0.02, finiteOr(dSeg.halfHeightM, 0.1))

        const p0 = (sx - originX) * normX + (sz - originZ) * normZ
        const p1 = (ex - originX) * normX + (ez - originZ) * normZ
        const u0 = (sx - originX) * axisUnitX + (sz - originZ) * axisUnitZ
        const u1 = (ex - originX) * axisUnitX + (ez - originZ) * axisUnitZ
        const reachPerp = hw + padPerp

        let tMin = 0
        let tMax = 1
        const dp = p1 - p0
        if (Math.abs(dp) < 1e-6) {
          if (Math.abs(p0) > reachPerp) continue
        } else {
          const ta = (-reachPerp - p0) / dp
          const tb = (reachPerp - p0) / dp
          tMin = Math.max(0, Math.min(ta, tb))
          tMax = Math.min(1, Math.max(ta, tb))
          if (tMin > tMax) continue
        }

        const ua = u0 + (u1 - u0) * tMin
        const ub = u0 + (u1 - u0) * tMax
        const ya = sy + (ey - sy) * tMin
        const yb = sy + (ey - sy) * tMax
        const uMin = Math.min(ua, ub) - hw - padU
        const uMax = Math.max(ua, ub) + hw + padU
        const yMin = Math.min(ya, yb) - hh - padY
        const yMax = Math.max(ya, yb) + hh + padY
        if (uMax < uWallMin - 0.02 || uMin > uWallMax + 0.02) continue
        if (yMax <= wallYMin + 0.02 || yMin >= wallYMax - 0.02) continue
        rawRects.push({ uMin, uMax, yMin, yMax })
      }
    }

    const hvacPlenums = ((hvacGeometry as any)?.plenums ?? (hvacGeometry as any)?.boxes) as Array<any> | undefined
    if (hvacPlenums && hvacPlenums.length > 0) {
      for (const box of hvacPlenums) {
        const aabb = box.aabb ?? box
        if (
          typeof aabb?.minX !== 'number' ||
          typeof aabb?.maxX !== 'number' ||
          typeof aabb?.minY !== 'number' ||
          typeof aabb?.maxY !== 'number' ||
          typeof aabb?.minZ !== 'number' ||
          typeof aabb?.maxZ !== 'number'
        ) {
          continue
        }
        const corners: Array<[number, number]> = [
          [aabb.minX, aabb.minZ],
          [aabb.minX, aabb.maxZ],
          [aabb.maxX, aabb.minZ],
          [aabb.maxX, aabb.maxZ],
        ]
        let pMin = Infinity
        let pMax = -Infinity
        let uMin = Infinity
        let uMax = -Infinity
        for (const [cx, cz] of corners) {
          const p = (cx - originX) * normX + (cz - originZ) * normZ
          const u = (cx - originX) * axisUnitX + (cz - originZ) * axisUnitZ
          if (p < pMin) pMin = p
          if (p > pMax) pMax = p
          if (u < uMin) uMin = u
          if (u > uMax) uMax = u
        }
        if (pMax < -padPerp || pMin > padPerp) continue
        uMin -= padU
        uMax += padU
        const yMin = aabb.minY - padY
        const yMax = aabb.maxY + padY
        if (uMax < uWallMin - 0.02 || uMin > uWallMax + 0.02) continue
        if (yMax <= wallYMin + 0.02 || yMin >= wallYMax - 0.02) continue
        rawRects.push({ uMin, uMax, yMin, yMax })
      }
    }

    const mergedOps: GableWallDuctRect[] = rawRects.map((r) => ({ ...r }))
    let didMerge = true
    while (didMerge) {
      didMerge = false
      for (let i = 0; i < mergedOps.length; i++) {
        for (let j = i + 1; j < mergedOps.length; j++) {
          const a = mergedOps[i]!
          const b = mergedOps[j]!
          const uGap = Math.max(a.uMin, b.uMin) - Math.min(a.uMax, b.uMax)
          const yGap = Math.max(a.yMin, b.yMin) - Math.min(a.yMax, b.yMax)
          if (uGap <= OC + 0.08 && yGap <= 0.12) {
            a.uMin = Math.min(a.uMin, b.uMin)
            a.uMax = Math.max(a.uMax, b.uMax)
            a.yMin = Math.min(a.yMin, b.yMin)
            a.yMax = Math.max(a.yMax, b.yMax)
            mergedOps.splice(j, 1)
            didMerge = true
            break
          }
        }
        if (didMerge) break
      }
    }

    const activeOps = mergedOps.filter((op) =>
      sortedStuds.some(
        (s) => s.u > op.uMin && s.u < op.uMax && op.yMax > s.baseY + 0.01 && op.yMin < s.topY - 0.01,
      ),
    )

    if (activeOps.length === 0) {
      for (const s of sortedStuds) {
        addSegMember({
          role: 'gable-stud',
          system,
          visualBucket: 'stud-rafter',
          materialClass,
          nominalSize,
          start: [s.x, s.baseY, s.z],
          end: [s.x, s.topY, s.z],
          widthM: studWidth,
          depthM: studDepth,
          sourceNodeId,
          vaultId,
          codeRef,
        })
      }
      return
    }

    const isUncutU = (u: number): boolean => !activeOps.some((o) => u > o.uMin && u < o.uMax)

    type OpKingPlan = {
      op: GableWallDuctRect
      leftU: number | null
      rightU: number | null
      leftSillU: number | null
      rightSillU: number | null
    }
    const opPlans: OpKingPlan[] = []

    const ensureKingAt = (targetU: number, dir: -1 | 1, minTopY: number): number | null => {
      let bestExisting: { u: number; x: number; z: number; baseY: number; topY: number } | null = null
      for (const s of sortedStuds) {
        if (dir < 0 && s.u > targetU + 1e-4) continue
        if (dir > 0 && s.u < targetU - 1e-4) continue
        if (!isUncutU(s.u) || s.topY <= minTopY) continue
        if (!bestExisting || Math.abs(s.u - targetU) < Math.abs(bestExisting.u - targetU)) {
          bestExisting = s
        }
      }
      if (bestExisting && Math.abs(bestExisting.u - targetU) <= OC + 0.12) {
        return bestExisting.u
      }
      const clampedU = Math.max(uWallMin, Math.min(uWallMax, targetU))
      if (!isUncutU(clampedU)) return bestExisting ? bestExisting.u : null
      const bY = baseYAtU(clampedU)
      const tY = topYAtU(clampedU)
      if (tY <= minTopY || tY - bY < 0.08) {
        return bestExisting ? bestExisting.u : null
      }
      const wPt = wallPtToWorld(clampedU, bY)
      if (isInteriorToOtherPitchedRoof(sourceNodeId, wPt[0], wPt[2], bY, tY)) {
        return bestExisting ? bestExisting.u : null
      }
      sortedStuds.push({ u: clampedU, x: wPt[0], z: wPt[2], baseY: bY, topY: tY })
      sortedStuds.sort((a, b) => a.u - b.u)
      return clampedU
    }

    for (const op of activeOps) {
      const reqTopY = op.yMax + 0.06
      const leftU = ensureKingAt(op.uMin - 0.02, -1, reqTopY)
      const rightU = ensureKingAt(op.uMax + 0.02, 1, reqTopY)
      const leftSillU = leftU ?? ensureKingAt(op.uMin - 0.02, -1, op.yMin + 0.02)
      const rightSillU = rightU ?? ensureKingAt(op.uMax + 0.02, 1, op.yMin + 0.02)
      opPlans.push({ op, leftU, rightU, leftSillU, rightSillU })
    }

    const uncutStudIdByU = new Map<number, string>()
    const findKingIdNear = (u: number | null): string | null => {
      if (u === null) return null
      for (const [ku, kid] of uncutStudIdByU.entries()) {
        if (Math.abs(ku - u) < 1e-3) return kid
      }
      return null
    }

    for (const s of sortedStuds) {
      if (!isUncutU(s.u)) continue
      const sid = addSegMember({
        role: 'gable-stud',
        system,
        visualBucket: 'stud-rafter',
        materialClass,
        nominalSize,
        start: [s.x, s.baseY, s.z],
        end: [s.x, s.topY, s.z],
        widthM: studWidth,
        depthM: studDepth,
        sourceNodeId,
        vaultId,
        codeRef,
      })
      if (sid) uncutStudIdByU.set(s.u, sid)
    }

    const plateThickness = 0.038
    for (const plan of opPlans) {
      const { op, leftU, rightU, leftSillU, rightSillU } = plan
      const cutStuds = sortedStuds.filter((s) => s.u > op.uMin && s.u < op.uMax)
      if (cutStuds.length === 0) continue

      const hdrTopY = op.yMax + plateThickness
      const sillBotY = op.yMin - plateThickness

      const spanLeftU =
        leftU ?? Math.max(uWallMin, cutStuds[0]!.u - studWidth / 2)
      const spanRightU =
        rightU ?? Math.min(uWallMax, cutStuds[cutStuds.length - 1]!.u + studWidth / 2)
      const sillSpanLeftU =
        leftSillU ?? Math.max(uWallMin, cutStuds[0]!.u - studWidth / 2)
      const sillSpanRightU =
        rightSillU ?? Math.min(uWallMax, cutStuds[cutStuds.length - 1]!.u + studWidth / 2)

      const upperCripples = cutStuds.filter((s) => s.topY - hdrTopY >= 0.06)
      const lowerCripples = cutStuds.filter(
        (s) => op.yMin > s.baseY + 0.08 && sillBotY - s.baseY >= 0.04,
      )

      const leftKingId = findKingIdNear(leftU)
      const rightKingId = findKingIdNear(rightU)
      const leftSillKingId = findKingIdNear(leftSillU)
      const rightSillKingId = findKingIdNear(rightSillU)

      let hdrId: string | null = null
      if (upperCripples.length > 0 && spanRightU - spanLeftU > 0.04 && (leftKingId || rightKingId)) {
        const hdrCenterY = op.yMax + 0.019
        const hA = wallPtToWorld(spanLeftU, hdrCenterY)
        const hB = wallPtToWorld(spanRightU, hdrCenterY)
        hdrId = addSegMember({
          role: 'wall-header',
          system,
          visualBucket: 'header-beam',
          materialClass: 'spf-2x4',
          nominalSize: '2x4',
          start: hA,
          end: hB,
          widthM: studDepth,
          depthM: plateThickness,
          sourceNodeId,
          vaultId,
          codeRef: 'IRC R602.7',
        })
        if (hdrId) {
          if (leftKingId) addEdge('BEARS_ON', hdrId, leftKingId)
          if (rightKingId) addEdge('BEARS_ON', hdrId, rightKingId)
        }
      }

      let sillId: string | null = null
      if (lowerCripples.length > 0 && sillSpanRightU - sillSpanLeftU > 0.04) {
        const sillCenterY = op.yMin - 0.019
        const sA = wallPtToWorld(sillSpanLeftU, sillCenterY)
        const sB = wallPtToWorld(sillSpanRightU, sillCenterY)
        sillId = addSegMember({
          role: 'wall-sill',
          system,
          visualBucket: 'plate-joist-brace',
          materialClass: 'spf-2x4',
          nominalSize: '2x4',
          start: sA,
          end: sB,
          widthM: studDepth,
          depthM: plateThickness,
          sourceNodeId,
          vaultId,
          codeRef: 'IRC R602.7.5',
        })
        if (sillId) {
          if (leftSillKingId) addEdge('BEARS_ON', sillId, leftSillKingId)
          if (rightSillKingId) addEdge('BEARS_ON', sillId, rightSillKingId)
        }
      }

      if (hdrId) {
        for (const s of upperCripples) {
          const cid = addSegMember({
            role: 'wall-cripple',
            system,
            visualBucket: 'stud-rafter',
            materialClass,
            nominalSize,
            start: [s.x, hdrTopY, s.z],
            end: [s.x, s.topY, s.z],
            widthM: studWidth,
            depthM: studDepth,
            sourceNodeId,
            vaultId,
            codeRef: 'IRC R602.7.5',
          })
          if (cid) addEdge('BEARS_ON', cid, hdrId)
        }
      }

      if (sillId) {
        for (const s of lowerCripples) {
          const cid = addSegMember({
            role: 'wall-cripple',
            system,
            visualBucket: 'stud-rafter',
            materialClass,
            nominalSize,
            start: [s.x, s.baseY, s.z],
            end: [s.x, sillBotY, s.z],
            widthM: studWidth,
            depthM: studDepth,
            sourceNodeId,
            vaultId,
            codeRef: 'IRC R602.7.5',
          })
          if (cid) addEdge('BEARS_ON', sillId, cid)
        }
      }
    }
  }

  // Helper: find all vaults overlapping a world-space XZ box
  const findOverlappingVaults = (minX: number, maxX: number, minZ: number, maxZ: number): FramingVaultSpec[] =>
    vaults.filter(
      (v) =>
        Math.min(maxX, v.spanMax) - Math.max(minX, v.spanMin) > 0.25 &&
        Math.min(maxZ, v.runMax) - Math.max(minZ, v.runMin) > 0.25,
    )

  interface ValleyRaySpec {
    segId: string
    px: number
    crossRidgeWorldX: number
    zPeakHit: number
    effPeakY: number
    slope: number
    crossSlope: number
    hostRidgeZ: number
    hostRidgeY: number
    hostSlope: number
    projSign: 1 | -1
    valleyDropY: number
    valleyWidthM: number
    halfSpan: number
    crossHalfSpan: number
    westValleyId: string | null
    eastValleyId: string | null
  }
  const crossGableValleyRays: ValleyRaySpec[] = []
  // Process valleyClip cross-gables BEFORE host gables so crossGableValleyRays is populated for southValleyCutout!
  const orderedRoofSegs = [...roofSegs].sort(
    (a, b) => (a?.metadata?.valleyClip ? 0 : 1) - (b?.metadata?.valleyClip ? 0 : 1),
  )

  for (const seg of orderedRoofSegs) {
    const segId = String(seg.id)
    const { px, pz, yBase, rot: segRot } = resolveRoofSegWorldPose(seg)
    const w = Math.max(0.2, finiteOr(seg.width, 4))
    const d = Math.max(0.2, finiteOr(seg.depth, 8))
    const pitchDeg = Math.max(0.5, Math.min(80, finiteOr(seg.pitch, 28.4)))
    const pitchRad = (pitchDeg * Math.PI) / 180
    const slope = Math.max(0.01, Math.tan(pitchRad))
    const wallH = Math.max(0, finiteOr(seg.wallHeight, 0.14))
    const ov = Math.max(0, finiteOr(seg.overhang, 0.30))
    const meta = (seg.metadata ?? {}) as Record<string, any>
    const cosR = Math.cos(segRot)
    const sinR = Math.sin(segRot)

    const rotPt = (v: FramingVec3): FramingVec3 => {
      if (Math.abs(segRot) < 1e-6) return v
      const dx = v[0] - px
      const dz = v[2] - pz
      return [px + dx * cosR + dz * sinR, v[1], pz - dx * sinR + dz * cosR]
    }

    const pushRoofSeg = (
      role: FramingMemberRole,
      system: FramingSystemGroup,
      visualBucket: FramingVisualBucket,
      materialClass: FramingMaterialClass,
      nominalSize: string,
      a: FramingVec3,
      b: FramingVec3,
      widthM: number,
      depthM: number,
      vaultId?: string,
      codeRef?: string,
    ): string | null => {
      const wa = rotPt(a)
      const wb = rotPt(b)
      if (!meta.openSides && (role === 'common-rafter' || role === 'jack-rafter' || role === 'sub-fascia')) {
        let firstId: string | null = null
        for (const [ca, cb] of clipWorldSegOutsideEnclosingRoofs(segId, wa, wb, 0.18, 0.12)) {
          const id = addSegMember({
            role,
            system,
            visualBucket,
            materialClass,
            nominalSize,
            start: ca,
            end: cb,
            widthM,
            depthM,
            sourceNodeId: segId,
            vaultId,
            codeRef,
          })
          if (!firstId && id) firstId = id
        }
        return firstId
      }
      return addSegMember({
        role,
        system,
        visualBucket,
        materialClass,
        nominalSize,
        start: wa,
        end: wb,
        widthM,
        depthM,
        sourceNodeId: segId,
        vaultId,
        codeRef,
      })
    }

    const pushSecondaryBraceHvacClear = (
      role: 'truss-web' | 'king-post' | 'lateral-strongback' | 'wind-brace' | 'collar-tie',
      system: FramingSystemGroup,
      visualBucket: FramingVisualBucket,
      materialClass: FramingMaterialClass,
      nominalSize: string,
      localA: FramingVec3,
      localB: FramingVec3,
      widthM: number,
      depthM: number,
      vaultCheck?: (a: FramingVec3, b: FramingVec3, d: number) => boolean,
      vaultId?: string,
      codeRef?: string,
    ): void => {
      if (vaultCheck && !vaultCheck(localA, localB, depthM)) return
      const wa = rotPt(localA)
      const wb = rotPt(localB)
      const halfRad = Math.max(widthM, depthM) * 0.5
      for (const [ca, cb] of clipSegmentOutsideHvac(wa, wb, hvacGeometry, halfRad, 0.035)) {
        addSegMember({
          role,
          system,
          visualBucket,
          materialClass,
          nominalSize,
          start: ca,
          end: cb,
          widthM,
          depthM,
          sourceNodeId: segId,
          vaultId,
          codeRef,
        })
      }
    }

    if ((seg.actualRoofStyle === 'shed' || meta.actualRoofStyle === 'shed') && seg.roofType !== 'shed') {
      // --- UNVENTED SINGLE-SLOPE X-SHED ROOF (Cathedral sloped ceiling underside, zero flat attic joists!) ---
      const riseX = Math.max(0.05, finiteOr(seg.roofHeight, w * slope))
      const slopeX = riseX / Math.max(0.2, w)
      const reverseX = Boolean(meta.reverseSlopeX)
      const xWest = px - w / 2
      const xEast = px + w / 2
      const zStart = pz - d / 2 + 0.08
      const zEnd = pz + d / 2 - 0.08
      const yWestCeil = yBase + wallH + (reverseX ? 0 : riseX)
      const yEastCeil = yBase + wallH + (reverseX ? riseX : 0)
      const rafterDepth = 0.14
      const halfRafter = rafterDepth * 0.5

      pushRoofSeg(
        'purlin-beam',
        'standard-roof',
        'header-beam',
        'syp-2x10',
        '(2) 2x8',
        [xWest + 0.06, yWestCeil + halfRafter, zStart],
        [xWest + 0.06, yWestCeil + halfRafter, zEnd],
        0.076,
        0.184,
      )
      pushRoofSeg(
        'purlin-beam',
        'standard-roof',
        'header-beam',
        'syp-2x10',
        '(2) 2x8',
        [xEast - 0.06, yEastCeil + halfRafter, zStart],
        [xEast - 0.06, yEastCeil + halfRafter, zEnd],
        0.076,
        0.184,
      )

      const xWestOut = xWest - ov
      const xEastOut = xEast + ov
      const yWestOut = yWestCeil + (reverseX ? -ov * slopeX : ov * slopeX)
      const yEastOut = yEastCeil + (reverseX ? ov * slopeX : -ov * slopeX)

      pushRoofSeg(
        'sub-fascia',
        'standard-roof',
        'plate-joist-brace',
        'syp-2x8',
        '2x6',
        [xEastOut, yEastOut + halfRafter, pz - d / 2 - ov],
        [xEastOut, yEastOut + halfRafter, pz + d / 2 + ov],
        0.038,
        rafterDepth,
      )
      pushRoofSeg(
        'sub-fascia',
        'standard-roof',
        'plate-joist-brace',
        'syp-2x8',
        '2x6',
        [xWestOut, yWestOut + halfRafter, pz - d / 2 - ov],
        [xWestOut, yWestOut + halfRafter, pz + d / 2 + ov],
        0.038,
        rafterDepth,
      )

      for (let rz = zStart; rz <= zEnd + 0.05; rz += OC) {
        const cz = Math.min(rz, zEnd)
        pushRoofSeg(
          'common-rafter',
          'standard-roof',
          'stud-rafter',
          'syp-2x8',
          '2x6',
          [xWestOut, yWestOut + halfRafter, cz],
          [xEastOut, yEastOut + halfRafter, cz],
          0.038,
          rafterDepth,
        )
      }
      continue
    }

    if (seg.roofType === 'gable' && meta.valleyClip && typeof meta.valleyClip === 'object') {
      // --- VALLEY-CLIPPED CROSS-GABLE (e.g., Steep 12:12 Front Cross-Gable over Vaulted Great Room) ---
      const rawVc = meta.valleyClip as Record<string, unknown>
      const projSign: 1 | -1 = rawVc.projectSign === -1 ? -1 : 1
      const hostSlope = Math.max(0.05, finiteOr(rawVc.hostSlope, slope))
      const halfSpan = d / 2
      const rise = halfSpan * slope
      const peakY = yBase + wallH + rise
      const hostRidgeZ = finiteOr(rawVc.hostRidgeZ, pz - projSign * (w / 2))
      const hostRidgeY = finiteOr(rawVc.hostRidgeY, peakY + 0.3)
      const frontWallZ = finiteOr(meta.frontFaceWorldZ, pz + projSign * (w / 2))
      const frontTipZ = frontWallZ + projSign * ov
      const sideOv = Math.max(0, finiteOr(meta.sideOverhang, ov))
      const rawPeakRunToHost = Math.min(250, Math.max(0.02, (hostRidgeY - peakY) / hostSlope))
      const rawZPeakHit = hostRidgeZ + projSign * rawPeakRunToHost
      const zMinCrossRaw = Math.min(rawZPeakHit, frontWallZ)
      const zMaxCrossRaw = Math.max(rawZPeakHit, frontWallZ)

      // Check if a vaulted ceiling lies directly beneath this cross-gable
      const matchedVault =
        findOverlappingVaults(px - halfSpan, px + halfSpan, zMinCrossRaw, zMaxCrossRaw).find(
          (v) => Math.abs(v.ridgeCenterCoord - px) <= 0.60,
        ) ?? null

      // Seat cathedral & valley rafters strictly BELOW the exterior roof sheathing plane
      // using exact vertical plumb half-depth ((d/2) * sqrt(1 + slope^2) + sheathing clearance),
      // while clearing any vaulted drywall knee without ever poking through the outer roof slab!
      const slopeHyp = Math.hypot(1, slope)
      let crossRafterDepthM = 0.184
      let crossRafterHalfVertM = (crossRafterDepthM / 2) * slopeHyp
      let crossRafterDropY = crossRafterHalfVertM + 0.01
      let vaultRafterLiftM = 0
      if (matchedVault) {
        const halfFlat = matchedVault.flatStripWidthM / 2
        const yDrywallClearAtKnee = matchedVault.levelY + matchedVault.peakHeightM + 0.025
        const roofOuterTopAtKnee = peakY - halfFlat * slope + 0.105 * slopeHyp
        const availVertM = Math.max(0.08, roofOuterTopAtKnee - yDrywallClearAtKnee)
        if (availVertM < crossRafterDepthM * slopeHyp + 0.01) {
          // Thin roof heel: fit rafter cleanly inside the available drywall-to-shingle cavity (0 intrusions & 0 protrusions)
          crossRafterDepthM = Math.max(0.06, (availVertM - 0.01) / slopeHyp)
          crossRafterHalfVertM = (crossRafterDepthM / 2) * slopeHyp
          crossRafterDropY = crossRafterHalfVertM + 0.01
        }
        const yRequiredCenterAtKnee = yDrywallClearAtKnee + crossRafterHalfVertM + 0.005
        const yCurrentCenterAtKnee = peakY - halfFlat * slope - crossRafterDropY
        const maxRoofSafeLiftM = Math.max(0, roofOuterTopAtKnee - (yCurrentCenterAtKnee + crossRafterHalfVertM) - 0.005)
        vaultRafterLiftM = Math.min(maxRoofSafeLiftM, Math.max(0, yRequiredCenterAtKnee - yCurrentCenterAtKnee))
      }
      const effPeakY = peakY + vaultRafterLiftM
      const valleyZ = (absDx: number) => {
        const yC = effPeakY - absDx * slope
        const runToHost = Math.min(250, Math.max(0.02, (hostRidgeY - yC) / hostSlope))
        return hostRidgeZ + projSign * runToHost
      }
      const zPeakHit = valleyZ(0)
      const bargeZ = frontTipZ - projSign * 0.055
      const frontRidgeEndZ = bargeZ

      // Ridge Member: Structural LVL Ridge Beam when vaulted (IRC R802.3.1), else 2×10 Ridge Board
      // Extended as a cantilevered ridge out to bargeZ (staying strictly below the exterior roof sheathing peak!)
      const baseRidgeDepthM = matchedVault ? 0.302 : 0.24
      const ridgeDepthM = Math.min(baseRidgeDepthM, Math.max(0.11, crossRafterDepthM * 1.35))
      const ridgeWidthM = matchedVault ? 0.089 : 0.045
      const maxSheathingSafeRidgeTopY = peakY + 0.105 * slopeHyp - (ridgeWidthM / 2) * slope - 0.015
      const desiredRidgeCenterY =
        effPeakY - crossRafterDropY - Math.max(0.01, (ridgeDepthM - crossRafterDepthM) * 0.35)
      const ridgeCenterY = Math.min(desiredRidgeCenterY, maxSheathingSafeRidgeTopY - ridgeDepthM / 2)
      const ridgeCenterDropY = effPeakY - ridgeCenterY
      const ridgeId = addSegMember({
        role: matchedVault ? 'structural-ridge-beam' : 'ridge-board',
        system: matchedVault ? 'vault-framing' : 'standard-roof',
        visualBucket: 'header-beam',
        materialClass: matchedVault ? 'lvl' : 'syp-2x10',
        nominalSize: matchedVault ? '(2) 1-3/4"x11-7/8" LVL' : '2x10',
        start: [px, effPeakY - ridgeCenterDropY, zPeakHit],
        end: [px, effPeakY - ridgeCenterDropY, frontRidgeEndZ],
        widthM: ridgeWidthM,
        depthM: ridgeDepthM,
        sourceNodeId: segId,
        vaultId: matchedVault?.nodeId,
        codeRef: matchedVault ? 'IRC R802.3.1' : 'IRC R802.3',
      })
      if (matchedVault && ridgeId) {
        const list = vaultStructuralRidgeIds.get(matchedVault.nodeId) ?? []
        list.push(ridgeId)
        vaultStructuralRidgeIds.set(matchedVault.nodeId, list)
      }

      // Twin 2×10 Valley Rafters (depth & plumb drop coupled to crossRafterDepthM so upper corners never pierce the roof slab)
      const valleyWidthM = 0.076
      const valleyDepthM = Math.min(0.24, Math.max(0.10, crossRafterDepthM * 1.12))
      const valleyDropY = Math.max(
        crossRafterDropY + 0.015,
        (valleyDepthM / 2) * slopeHyp + (valleyWidthM / 2) * slope + 0.01,
      )
      let westValleyId: string | null = null
      let eastValleyId: string | null = null
      for (const side of [-1, 1] as const) {
        const vEaveZ = valleyZ(halfSpan)
        const vId = addSegMember({
          role: 'valley-rafter',
          system: matchedVault ? 'vault-framing' : 'standard-roof',
          visualBucket: 'header-beam',
          materialClass: 'syp-2x10',
          nominalSize: '(2) 2x10',
          start: [px, effPeakY - valleyDropY, zPeakHit],
          end: [px + side * halfSpan, effPeakY - halfSpan * slope - valleyDropY, vEaveZ],
          widthM: valleyWidthM,
          depthM: valleyDepthM,
          sourceNodeId: segId,
          vaultId: matchedVault?.nodeId,
          codeRef: 'IRC R802.3',
        })
        if (side === -1) westValleyId = vId ?? null
        else eastValleyId = vId ?? null
        if (vId && ridgeId) addEdge('BEARS_ON', vId, ridgeId)
      }

      // Record exact shared valley plane so host-gable southValleyCutout couples directly to this ray
      crossGableValleyRays.push({
        segId,
        px,
        crossRidgeWorldX: px,
        zPeakHit,
        effPeakY,
        slope,
        crossSlope: slope,
        crossHalfSpan: halfSpan,
        hostRidgeZ,
        hostRidgeY,
        hostSlope,
        projSign,
        valleyDropY,
        valleyWidthM,
        halfSpan,
        westValleyId,
        eastValleyId,
      })

      const stepSign: 1 | -1 = projSign >= 0 ? 1 : -1
      const frontStudZ = frontWallZ - projSign * 0.075
      const spanZ = Math.min(250, Math.abs(frontWallZ - zPeakHit))
      const studWallDist = Math.abs(frontStudZ - zPeakHit)
      let coveredZMin = Infinity
      let coveredZMax = -Infinity
      let lastInteriorRafterZ = frontStudZ

      let idx = 0
      for (let dist = 0.35; dist <= studWallDist - 0.08; dist += OC) {
        const rz = zPeakHit + stepSign * dist
        const maxDxAtZ = Math.min(halfSpan + sideOv, dist * (hostSlope / slope))
        if (maxDxAtZ < 0.30) continue
        const endY = effPeakY - maxDxAtZ * slope
        const pairIds: string[] = []

        for (const side of [-1, 1] as const) {
          const rId = addSegMember({
            role: matchedVault ? 'cathedral-rafter' : 'common-rafter',
            system: matchedVault ? 'vault-framing' : 'standard-roof',
            visualBucket: 'stud-rafter',
            materialClass: 'syp-2x8',
            nominalSize: '2x8',
            start: [px, effPeakY - crossRafterDropY, rz],
            end: [px + side * maxDxAtZ, endY - crossRafterDropY, rz],
            widthM: 0.038,
            depthM: crossRafterDepthM,
            sourceNodeId: segId,
            vaultId: matchedVault?.nodeId,
            codeRef: 'IRC R802.4',
          })
          if (rId) {
            pairIds.push(rId)
            if (ridgeId) addEdge('BEARS_ON', rId, ridgeId)
          }
        }
        if (pairIds.length === 2) {
          lastInteriorRafterZ = rz
        }

        if (matchedVault) {
          // Vaulted mode: Continuous 2×8 Collar Ties @ 16" OC locked strictly to exact vault peakHeightM + flatStripWidthM!
          const band = getVaultFlatBandAtZ(rz, matchedVault)
          const ctDepthM = 0.184
          const ctY = matchedVault.levelY + band.yPeakAtZ + 0.115
          const rafterMinCenterY = endY - crossRafterDropY
          // Only claim vault rafter coverage where cross-gable cathedral rafters actually descend to ctY!
          if (pairIds.length === 2 && rafterMinCenterY <= ctY + 0.05) {
            if (rz < coveredZMin) coveredZMin = rz
            if (rz > coveredZMax) coveredZMax = rz
          }
          const ctTopRefY = Math.min(effPeakY, peakY + 0.105 * slopeHyp - 0.02)
          const ctTopEdgeY = ctY + (ctDepthM / 2) * slopeHyp + 0.02
          const maxCtHalfSpan = Math.max(
            0,
            Math.min(maxDxAtZ - 0.04, (ctTopRefY - ctTopEdgeY) / Math.max(0.1, slope)),
          )
          const ctLeftX = px - maxCtHalfSpan
          const ctRightX = px + maxCtHalfSpan
          const rafterCenterYAtCtEnd = effPeakY - crossRafterDropY - maxCtHalfSpan * slope
          const verticalTouchTol = (crossRafterDepthM + ctDepthM) * 0.45
          if (
            pairIds.length === 2 &&
            ctRightX - ctLeftX > 0.35 &&
            ctTopEdgeY < ctTopRefY - 0.02 &&
            ctY >= rafterMinCenterY - 0.05 &&
            Math.abs(rafterCenterYAtCtEnd - ctY) <= verticalTouchTol
          ) {
            const ctId = addSegMember({
              role: 'collar-tie',
              system: 'vault-framing',
              visualBucket: 'plate-joist-brace',
              materialClass: 'syp-2x8',
              nominalSize: '2x8',
              start: [ctLeftX, ctY, rz],
              end: [ctRightX, ctY, rz],
              widthM: 0.038,
              depthM: ctDepthM,
              sourceNodeId: segId,
              vaultId: matchedVault.nodeId,
              codeRef: 'IRC R802.4.6',
            })
            if (ctId) {
              const zs = coveredVaultCollarZs.get(matchedVault.nodeId) ?? []
              zs.push(rz)
              coveredVaultCollarZs.set(matchedVault.nodeId, zs)
              for (const rId of pairIds) {
                addEdge('RESISTS_THRUST', ctId, rId)
              }
              addHardware({
                sku: 'LSSU28',
                kind: 'sloped-hanger',
                position: [ctLeftX, ctY, rz],
                attachedMemberIds: [ctId, pairIds[0]!],
                sourceNodeId: segId,
                vaultId: matchedVault.nodeId,
                codeRef: 'IRC R802.3.1 / ESR-1545',
              })
              addHardware({
                sku: 'LSSU28',
                kind: 'sloped-hanger',
                position: [ctRightX, ctY, rz],
                attachedMemberIds: [ctId, pairIds[1]!],
                sourceNodeId: segId,
                vaultId: matchedVault.nodeId,
                codeRef: 'IRC R802.3.1 / ESR-1545',
              })
            }
            // Short upper attic king post STRICTLY above collar tie (and clipped clear of any above-collar HVAC chase!)
            if (idx % 2 === 0 && effPeakY - 0.26 > ctY + 0.10) {
              for (const [ka, kb] of clipSegmentOutsideHvac(
                [px, effPeakY - 0.26, rz],
                [px, ctY + 0.09, rz],
                hvacGeometry,
                0.045,
                0.035,
              )) {
                addSegMember({
                  role: 'king-post',
                  system: 'vault-framing',
                  visualBucket: 'plate-joist-brace',
                  materialClass: 'spf-2x4',
                  nominalSize: '2x4',
                  start: ka,
                  end: kb,
                  widthM: 0.038,
                  depthM: 0.089,
                  sourceNodeId: segId,
                  vaultId: matchedVault.nodeId,
                })
              }
            }
          }
        } else if (idx % 2 === 0 && maxDxAtZ > 1.2) {
          // Non-vaulted standard cross-gable collar tie & king post (span bounded by top-edge roof clearance)
          const ctDepthM = 0.14
          const ctPeakRefY = Math.min(peakY, effPeakY)
          const ctDx = Math.min(maxDxAtZ * 0.52, halfSpan * 0.45)
          const ctY = ctPeakRefY - ctDx * slope - (ctDepthM / 2) * slopeHyp - 0.04
          const rafterMinCenterY = endY - crossRafterDropY
          const rafterCenterYAtCtEnd = effPeakY - crossRafterDropY - ctDx * slope
          const verticalTouchTol = (crossRafterDepthM + ctDepthM) * 0.45
          if (
            pairIds.length === 2 &&
            ctDx >= 0.22 &&
            ctY > yBase + 0.12 &&
            ctY >= rafterMinCenterY - 0.05 &&
            Math.abs(rafterCenterYAtCtEnd - ctY) <= verticalTouchTol
          ) {
            for (const [ca, cb] of clipSegmentOutsideHvac(
              [px - ctDx, ctY, rz],
              [px + ctDx, ctY, rz],
              hvacGeometry,
              0.07,
              0.035,
            )) {
              addSegMember({
                role: 'collar-tie',
                system: 'standard-roof',
                visualBucket: 'plate-joist-brace',
                materialClass: 'syp-2x8',
                nominalSize: '2x6',
                start: ca,
                end: cb,
                widthM: 0.038,
                depthM: ctDepthM,
                sourceNodeId: segId,
                codeRef: 'IRC R802.4.6',
              })
            }
            if (ctPeakRefY - 0.14 > ctY + 0.08) {
              for (const [ka, kb] of clipSegmentOutsideHvac(
                [px, ctPeakRefY - 0.14, rz],
                [px, ctY, rz],
                hvacGeometry,
                0.045,
                0.035,
              )) {
                addSegMember({
                  role: 'king-post',
                  system: 'standard-roof',
                  visualBucket: 'plate-joist-brace',
                  materialClass: 'spf-2x4',
                  nominalSize: '2x4',
                  start: ka,
                  end: kb,
                  widthM: 0.038,
                  depthM: 0.089,
                  sourceNodeId: segId,
                })
              }
            }
          }
        }
        idx++
      }

      // Front Cross-Gable End Wall Framing — WITH TRUE CLERESTORY WINDOW ROUGH OPENINGS when vaulted!
      // frontWallZ is the exterior siding plane (three-roof extrudes inward 0.14m along -projSign),
      // so center all gable-wall framing strictly inside the wall cavity at frontStudZ!
      const frontStudDepthM = matchedVault ? 0.115 : 0.089
      const clerestoryWins = matchedVault?.southClerestoryWindows ?? []
      const wallBotY = matchedVault ? matchedVault.levelY + matchedVault.baseWallHeightM + 0.04 : yBase + 0.04

      // Continuous Gable-End Bottom Plate at frontStudZ (2x6, y = wallBotY - 0.019) so every stud bears cleanly
      const frontBottomPlateHalfSpan = Math.max(0.2, halfSpan - 0.04)
      const frontBotPlateId = addSegMember({
        role: 'wall-bottom-plate',
        system: matchedVault ? 'vault-framing' : 'standard-roof',
        visualBucket: 'plate-joist-brace',
        materialClass: 'spf-2x6',
        nominalSize: '2x6',
        start: [px - frontBottomPlateHalfSpan, wallBotY - 0.019, frontStudZ],
        end: [px + frontBottomPlateHalfSpan, wallBotY - 0.019, frontStudZ],
        widthM: frontStudDepthM,
        depthM: 0.038,
        sourceNodeId: segId,
        vaultId: matchedVault?.nodeId,
        codeRef: 'IRC R602.3',
      })

      // Full-Span Pair of Sloped Gable-End Rafters directly at z = frontStudZ (caps all front gable & king studs!)
      const frontEndMaxDx = Math.min(halfSpan + sideOv - 0.03, Math.max(0.30, studWallDist * (hostSlope / slope)))
      const frontEndY = effPeakY - frontEndMaxDx * slope
      const frontGableRafterBySide = new Map<-1 | 1, string>()
      for (const side of [-1, 1] as const) {
        const endRId = addSegMember({
          role: matchedVault ? 'cathedral-rafter' : 'common-rafter',
          system: matchedVault ? 'vault-framing' : 'standard-roof',
          visualBucket: 'stud-rafter',
          materialClass: 'syp-2x8',
          nominalSize: '2x8',
          start: [px, effPeakY - crossRafterDropY, frontStudZ],
          end: [px + side * frontEndMaxDx, frontEndY - crossRafterDropY, frontStudZ],
          widthM: 0.038,
          depthM: crossRafterDepthM,
          sourceNodeId: segId,
          vaultId: matchedVault?.nodeId,
          codeRef: 'IRC R802.4',
        })
        if (endRId) {
          frontGableRafterBySide.set(side, endRId)
          if (ridgeId) addEdge('BEARS_ON', endRId, ridgeId)
        }
      }

      if (matchedVault) {
        const bandAtFront = getVaultFlatBandAtZ(frontStudZ, matchedVault)
        const ctYAtFront = matchedVault.levelY + bandAtFront.yPeakAtZ + 0.115
        if (frontGableRafterBySide.size === 2 && frontEndY - crossRafterDropY <= ctYAtFront + 0.05) {
          if (frontStudZ < coveredZMin) coveredZMin = frontStudZ
          if (frontStudZ > coveredZMax) coveredZMax = frontStudZ
        }
        if (coveredZMin <= coveredZMax) {
          const ranges = coveredVaultRafterRanges.get(matchedVault.nodeId) ?? []
          ranges.push({ zMin: coveredZMin, zMax: coveredZMax })
          coveredVaultRafterRanges.set(matchedVault.nodeId, ranges)
        }
      }

      // Frame each clerestory window rough opening (double header, double sill, jack studs, full king studs)
      for (const cw of clerestoryWins) {
        const wMinX = cw.x - cw.width / 2 - 0.02
        const wMaxX = cw.x + cw.width / 2 + 0.02
        const wBotY = matchedVault!.levelY + cw.yMin
        const wTopY = matchedVault!.levelY + cw.yMax
        const hdrDepth = 0.184 // (2) 2x8
        const hdrId = addSegMember({
          role: 'vault-clerestory-header',
          system: 'vault-framing',
          visualBucket: 'header-beam',
          materialClass: 'syp-2x8',
          nominalSize: '(2) 2x8',
          start: [wMinX - 0.038, wTopY + hdrDepth / 2, frontStudZ],
          end: [wMaxX + 0.038, wTopY + hdrDepth / 2, frontStudZ],
          widthM: 0.089,
          depthM: hdrDepth,
          sourceNodeId: segId,
          vaultId: matchedVault!.nodeId,
          codeRef: 'IRC R602.7',
        })
        addSegMember({
          role: 'vault-clerestory-sill',
          system: 'vault-framing',
          visualBucket: 'header-beam',
          materialClass: 'spf-2x6',
          nominalSize: '(2) 2x6',
          start: [wMinX, wBotY - 0.038, frontStudZ],
          end: [wMaxX, wBotY - 0.038, frontStudZ],
          widthM: 0.089,
          depthM: 0.076,
          sourceNodeId: segId,
          vaultId: matchedVault!.nodeId,
          codeRef: 'IRC R602.3',
        })
        for (const [edgeX, sign] of [
          [wMinX, -1],
          [wMaxX, 1],
        ] as const) {
          const jx = edgeX + sign * 0.019
          const kx = edgeX + sign * 0.057
          const jackId = addSegMember({
            role: 'vault-clerestory-jack',
            system: 'vault-framing',
            visualBucket: 'stud-rafter',
            materialClass: 'spf-2x6',
            nominalSize: '2x6',
            start: [jx, wallBotY, frontStudZ],
            end: [jx, wTopY, frontStudZ],
            widthM: 0.038,
            depthM: frontStudDepthM,
            sourceNodeId: segId,
            vaultId: matchedVault!.nodeId,
          })
          if (hdrId && jackId) addEdge('BEARS_ON', hdrId, jackId)
          if (jackId && frontBotPlateId) addEdge('BEARS_ON', jackId, frontBotPlateId)
          const kTopY = effPeakY - Math.abs(kx - px) * slope - crossRafterDropY
          if (kTopY > wallBotY + 0.15) {
            const kingId = addSegMember({
              role: 'vault-clerestory-king',
              system: 'vault-framing',
              visualBucket: 'stud-rafter',
              materialClass: 'spf-2x6',
              nominalSize: '2x6',
              start: [kx, wallBotY, frontStudZ],
              end: [kx, kTopY, frontStudZ],
              widthM: 0.038,
              depthM: frontStudDepthM,
              sourceNodeId: segId,
              vaultId: matchedVault!.nodeId,
            })
            const kingSide: -1 | 1 = kx < px ? -1 : 1
            const capRafId = frontGableRafterBySide.get(kingSide)
            if (capRafId && kingId) addEdge('BEARS_ON', capRafId, kingId)
            if (kingId && frontBotPlateId) addEdge('BEARS_ON', kingId, frontBotPlateId)
          }
        }
      }

      // Center Structural Ridge Bearing Post at front gable peak (between twin clerestory windows -> down to wall/transfer header!)
      if (matchedVault && ridgeId) {
        const postTopY = effPeakY - ridgeCenterDropY - ridgeDepthM / 2
        if (postTopY > wallBotY + 0.2) {
          const ridgePostId = addSegMember({
            role: 'vault-ridge-post',
            system: 'vault-framing',
            visualBucket: 'header-beam',
            materialClass: 'spf-2x6',
            nominalSize: '(3) 2x6 King Post',
            start: [px, wallBotY, frontStudZ],
            end: [px, postTopY, frontStudZ],
            widthM: 0.114,
            depthM: frontStudDepthM,
            sourceNodeId: segId,
            vaultId: matchedVault.nodeId,
            codeRef: 'IRC R802.3.1 / R502.6',
          })
          if (ridgePostId) {
            addEdge('BEARS_ON', ridgeId, ridgePostId)
            if (frontBotPlateId) addEdge('BEARS_ON', ridgePostId, frontBotPlateId)
          }
        }
      }

      // 16" OC Front Cross-Gable End Studs (automatically split into top/bottom cripples around clerestory windows!)
      for (let dx = -halfSpan + 0.25; dx <= halfSpan - 0.25; dx += OC) {
        const wx = px + dx
        const topY = effPeakY - Math.abs(dx) * slope - crossRafterDropY
        if (topY <= wallBotY + 0.14) continue

        // Skip center ridge post footprint if vaulted
        if (matchedVault && Math.abs(dx) < 0.07) continue

        const hitWin = clerestoryWins.find(
          (cw) => wx >= cw.x - cw.width / 2 - 0.075 && wx <= cw.x + cw.width / 2 + 0.075,
        )
        if (!hitWin) {
          emitVerticalGableStudWithDuctCripples(
            segId,
            wx,
            frontStudZ,
            wallBotY,
            topY,
            matchedVault ? 'vault-framing' : 'standard-roof',
            matchedVault ? 'spf-2x6' : 'spf-2x4',
            matchedVault ? '2x6' : '2x4',
            0.038,
            frontStudDepthM,
            matchedVault?.nodeId,
          )
        } else if (wx > hitWin.x - hitWin.width / 2 + 0.03 && wx < hitWin.x + hitWin.width / 2 - 0.03) {
          // Bottom cripple below sill + top cripple above header
          const sillBotY = matchedVault!.levelY + hitWin.yMin - 0.076
          if (sillBotY > wallBotY + 0.08) {
            emitVerticalGableStudWithDuctCripples(
              segId,
              wx,
              frontStudZ,
              wallBotY,
              sillBotY,
              'vault-framing',
              'spf-2x6',
              '2x6',
              0.038,
              frontStudDepthM,
              matchedVault!.nodeId,
            )
          }
          const hdrTopY = matchedVault!.levelY + hitWin.yMax + 0.184
          if (topY > hdrTopY + 0.08) {
            emitVerticalGableStudWithDuctCripples(
              segId,
              wx,
              frontStudZ,
              hdrTopY,
              topY,
              'vault-framing',
              'spf-2x6',
              '2x6',
              0.038,
              frontStudDepthM,
              matchedVault!.nodeId,
            )
          }
        }
      }

      // Front Cross-Gable Barge / Fly Rafters + 24" OC Cantilevered Outlookers (IRC R802.4)
      const bargeRun = Math.max(0.2, halfSpan + sideOv - 0.03)
      const outlookerSpacingM = 0.6096 // 24" OC
      const lastRafterDist = Math.abs(lastInteriorRafterZ - zPeakHit)
      const maxDxAtLastRafter = Math.min(halfSpan + sideOv, lastRafterDist * (hostSlope / slope))
      for (const side of [-1, 1] as const) {
        const bargeId = addSegMember({
          role: 'barge-rafter',
          system: matchedVault ? 'vault-framing' : 'standard-roof',
          visualBucket: 'plate-joist-brace',
          materialClass: 'syp-2x8',
          nominalSize: '2x8',
          start: [px, effPeakY - crossRafterDropY, bargeZ],
          end: [px + side * bargeRun, effPeakY - bargeRun * slope - crossRafterDropY, bargeZ],
          widthM: 0.038,
          depthM: crossRafterDepthM,
          sourceNodeId: segId,
          vaultId: matchedVault?.nodeId,
          codeRef: 'IRC R802.4',
        })
        if (bargeId && ridgeId) {
          addEdge('BEARS_ON', bargeId, ridgeId)
        }
        const gableEndRafId = frontGableRafterBySide.get(side)
        const outlookerDxs: number[] = []
        for (let odx = 0.45; odx <= bargeRun - 0.15; odx += outlookerSpacingM) {
          outlookerDxs.push(odx)
        }
        if (bargeRun > 0.30 && (outlookerDxs.length === 0 || bargeRun - outlookerDxs[outlookerDxs.length - 1]! > 0.18)) {
          outlookerDxs.push(Math.max(0.25, bargeRun - 0.04))
        }
        for (const odx of outlookerDxs) {
          const anchorZ = odx <= maxDxAtLastRafter - 0.02 ? lastInteriorRafterZ : frontStudZ
          if (Math.abs(bargeZ - anchorZ) < 0.06) continue
          const outY = effPeakY - odx * slope - crossRafterDropY
          const outId = addSegMember({
            role: 'lateral-strongback',
            system: matchedVault ? 'vault-framing' : 'standard-roof',
            visualBucket: 'plate-joist-brace',
            materialClass: 'spf-2x4',
            nominalSize: '2x4',
            start: [px + side * odx, outY, anchorZ],
            end: [px + side * odx, outY, bargeZ],
            widthM: 0.089,
            depthM: 0.038,
            sourceNodeId: segId,
            vaultId: matchedVault?.nodeId,
            codeRef: 'IRC R802.4',
          })
          if (outId) {
            if (bargeId) addEdge('BEARS_ON', bargeId, outId)
            if (gableEndRafId) addEdge('BEARS_ON', outId, gableEndRafId)
          }
        }
      }
      continue
    }

    if (seg.roofType === 'gable') {
      // --- STANDARD OR COMPOUND-CLIPPED GABLE (NOW WITH southValleyCutout & VAULT-CLEARANCE CASCADING!) ---
      const southHalf = finiteOr(meta.southRun, d / 2)
      const northHalf = finiteOr(meta.northRun, d / 2)
      const northClipped = typeof meta.northClipRun === 'number'
      const southClipped = typeof meta.southClipRun === 'number'
      const actualNorth = northClipped ? Number(meta.northClipRun) : northHalf
      const actualSouth = southClipped ? Number(meta.southClipRun) : southHalf
      const southOv = southClipped ? 0 : ov
      const northOv = northClipped ? 0 : ov
      const westOv = meta.westFlushToWall ? 0 : ov
      const eastOv = meta.eastFlushToWall ? 0 : ov

      const rise = Math.max(southHalf, northHalf) * slope
      const peakY = yBase + wallH + rise
      const xStart = px - w / 2 + 0.08
      const xEnd = px + w / 2 - 0.08
      const xMinOut = px - w / 2 - westOv
      const xMaxOut = px + w / 2 + eastOv

      const southCut =
        Math.abs(segRot) < 1e-6 && meta.southValleyCutout && typeof meta.southValleyCutout === 'object'
          ? (meta.southValleyCutout as {
              crossRidgeWorldX: number
              crossPeakWorldY: number
              crossSlope: number
            })
          : null

      // Compute overlapping vaults using world-space AABB of all 4 rotated corners (works for ANY segRot!)
      const worldCorners = [
        rotPt([xStart, yBase, pz - actualNorth]),
        rotPt([xEnd, yBase, pz - actualNorth]),
        rotPt([xStart, yBase, pz + actualSouth]),
        rotPt([xEnd, yBase, pz + actualSouth]),
      ]
      let gMinX = Infinity
      let gMaxX = -Infinity
      let gMinZ = Infinity
      let gMaxZ = -Infinity
      for (const wc of worldCorners) {
        if (wc[0] < gMinX) gMinX = wc[0]
        if (wc[0] > gMaxX) gMaxX = wc[0]
        if (wc[2] < gMinZ) gMinZ = wc[2]
        if (wc[2] > gMaxZ) gMaxZ = wc[2]
      }
      const overlappingVaults = findOverlappingVaults(gMinX, gMaxX, gMinZ, gMaxZ)

      // Resolve actual supporting wall top-plate elevation below stepped-up gable segments using
      // exact local-frame Liang-Barsky segment-vs-AABB intersection (safe for diagonal walls & rotated roofs).
      const invRotXZ = (wx: number, wz: number): [number, number] => {
        if (Math.abs(segRot) < 1e-6) return [wx, wz]
        const dx = wx - px
        const dz = wz - pz
        return [px + dx * cosR - dz * sinR, pz + dx * sinR + dz * cosR]
      }
      const segmentHitsLocalAabb2D = (
        ax: number,
        az: number,
        bx: number,
        bz: number,
        minX: number,
        maxX: number,
        minZ: number,
        maxZ: number,
      ): boolean => {
        let t0 = 0
        let t1 = 1
        const dx = bx - ax
        const dz = bz - az
        for (const [p, q] of [
          [-dx, ax - minX],
          [dx, maxX - ax],
          [-dz, az - minZ],
          [dz, maxZ - az],
        ] as const) {
          if (p === 0) {
            if (q < 0) return false
          } else {
            const t = q / p
            if (p < 0) {
              if (t > t1) return false
              if (t > t0) t0 = t
            } else {
              if (t < t0) return false
              if (t < t1) t1 = t
            }
          }
        }
        return t0 <= t1
      }
      let levelWallTopPlateY = -Infinity
      const localMinX = xStart - 0.25
      const localMaxX = xEnd + 0.25
      const localMinZ = pz - actualNorth - 0.25
      const localMaxZ = pz + actualSouth + 0.25
      for (const wall of wallNodes) {
        const wLevelY = getLevelY(wall)
        const wHeight = Math.max(0.5, finiteOr(wall.height, 2.743))
        const wallTopY = wLevelY + wHeight
        if (wallTopY > yBase + 0.15 || yBase - wallTopY > 1.5) continue
        const ws = wall.start as [number, number]
        const we = wall.end as [number, number]
        if (
          !Number.isFinite(ws[0]) ||
          !Number.isFinite(ws[1]) ||
          !Number.isFinite(we[0]) ||
          !Number.isFinite(we[1])
        ) {
          continue
        }
        const [lax, laz] = invRotXZ(ws[0], ws[1])
        const [lbx, lbz] = invRotXZ(we[0], we[1])
        if (segmentHitsLocalAabb2D(lax, laz, lbx, lbz, localMinX, localMaxX, localMinZ, localMaxZ)) {
          if (wallTopY > levelWallTopPlateY) levelWallTopPlateY = wallTopY
        }
      }
      const bearingBaseY = Number.isFinite(levelWallTopPlateY)
        ? Math.min(yBase, levelWallTopPlateY)
        : yBase
      const ceilingJoistY = bearingBaseY + 0.08

      const isWorldSegClearOfVaults = (a: FramingVec3, b: FramingVec3, depthM: number): boolean => {
        if (overlappingVaults.length === 0) return true
        const wa = rotPt(a)
        const wb = rotPt(b)
        for (const v of overlappingVaults) {
          if (measureSegmentVaultIntrusion(wa, wb, v, depthM).intrudes) return false
        }
        return true
      }

      // 2×10 Ridge Board (or Structural LVL Ridge Beam attributed to the exact vault under the rotated world-space ridge!)
      const worldRidgeA = rotPt([xMinOut, peakY - 0.08, pz])
      const worldRidgeB = rotPt([xMaxOut, peakY - 0.08, pz])
      const ridgeVault =
        overlappingVaults.find(
          (v) =>
            clipSegXZToBox(
              worldRidgeA[0],
              worldRidgeA[2],
              worldRidgeB[0],
              worldRidgeB[2],
              v.spanMin - 0.1,
              v.spanMax + 0.1,
              v.runMin - 0.1,
              v.runMax + 0.1,
            ) !== null,
        ) ?? null
      const ridgeXMin = meta.westFlushToWall ? px - w / 2 : xStart
      const ridgeXMax = meta.eastFlushToWall ? px + w / 2 : xEnd
      const stdRidgeW = ridgeVault ? 0.089 : 0.045
      const stdRidgeD = ridgeVault ? 0.302 : 0.26
      const stdRidgeTopY = peakY - (stdRidgeW / 2) * slope - 0.005
      const stdRidgeCenterY = stdRidgeTopY - stdRidgeD / 2
      pushRoofSeg(
        ridgeVault ? 'structural-ridge-beam' : 'ridge-board',
        ridgeVault ? 'vault-framing' : 'standard-roof',
        'header-beam',
        ridgeVault ? 'lvl' : 'syp-2x10',
        ridgeVault ? '(2) 1-3/4"x11-7/8" LVL' : '2x10',
        [ridgeXMin, stdRidgeCenterY, pz],
        [ridgeXMax, stdRidgeCenterY, pz],
        stdRidgeW,
        stdRidgeD,
        ridgeVault?.nodeId,
        ridgeVault ? 'IRC R802.3.1' : 'IRC R802.3',
      )

      if (northClipped) {
        const breakZ = pz - actualNorth
        const breakY = peakY - actualNorth * slope
        pushRoofSeg(
          'purlin-beam',
          'standard-roof',
          'header-beam',
          'syp-2x10',
          '(2) 2x10',
          [ridgeXMin, breakY - 0.14, breakZ],
          [ridgeXMax, breakY - 0.14, breakZ],
          0.095,
          0.235,
        )
      }

      const worldToLocal = (wPt: FramingVec3): FramingVec3 => {
        if (Math.abs(segRot) < 1e-6) return wPt
        const dx = wPt[0] - px
        const dz = wPt[2] - pz
        return [px + dx * cosR - dz * sinR, wPt[1], pz + dx * sinR + dz * cosR]
      }

      let hasOverlappingAtticDuct = false
      let maxAtticDuctOffset = 0
      let maxAtticDuctTop = yBase
      interface LocalCeilingOpening {
        readonly id: string
        readonly minX: number
        readonly maxX: number
        readonly minZ: number
        readonly maxZ: number
      }
      const rawCeilingOpenings: LocalCeilingOpening[] = []
      const joistDepthM = 0.184
      const joistBandLo = ceilingJoistY - joistDepthM / 2 - 0.03
      const joistBandHi = ceilingJoistY + joistDepthM / 2 + 0.03

      for (const hs of hvacGeometry.segments) {
        const la = worldToLocal(hs.start)
        const lb = worldToLocal(hs.end)
        const wHalfX = (hs.aabb.maxX - hs.aabb.minX - Math.abs(hs.end[0] - hs.start[0])) * 0.5
        const wHalfZ = (hs.aabb.maxZ - hs.aabb.minZ - Math.abs(hs.end[2] - hs.start[2])) * 0.5
        const absCos = Math.abs(cosR)
        const absSin = Math.abs(sinR)
        const localPadX = Math.max(0.02, wHalfX * absCos + wHalfZ * absSin)
        const localPadZ = Math.max(0.02, wHalfX * absSin + wHalfZ * absCos)
        const lMinX = Math.min(la[0], lb[0]) - localPadX
        const lMaxX = Math.max(la[0], lb[0]) + localPadX
        const lMinZ = Math.min(la[2], lb[2]) - localPadZ
        const lMaxZ = Math.max(la[2], lb[2]) + localPadZ
        const lMinY = hs.aabb.minY
        const lMaxY = hs.aabb.maxY

        if (lMaxX < xStart - 0.1 || lMinX > xEnd + 0.1 || lMaxZ < pz - actualNorth || lMinZ > pz + actualSouth) {
          continue
        }

        if (lMaxY > yBase + 0.16 && lMinY < peakY) {
          hasOverlappingAtticDuct = true
          const zOff = Math.max(Math.abs(lMinZ - pz), Math.abs(lMaxZ - pz))
          if (zOff < Math.min(actualNorth, actualSouth) * 0.65) {
            if (zOff > maxAtticDuctOffset) maxAtticDuctOffset = zOff
            if (lMaxY > maxAtticDuctTop) maxAtticDuctTop = lMaxY
          }
        }

        if (lMaxY >= joistBandLo && lMinY <= joistBandHi) {
          if (hs.kind === 'plenum') {
            rawCeilingOpenings.push({ id: hs.id, minX: lMinX, maxX: lMaxX, minZ: lMinZ, maxZ: lMaxZ })
          } else {
            const dy = Math.abs(lb[1] - la[1])
            const dHoriz = Math.hypot(lb[0] - la[0], lb[2] - la[2])
            if (dy >= 0.08) {
              const halfLocalX =
                dHoriz < 1e-4
                  ? localPadX
                  : Math.max(0.02, hs.shape === 'rectangular' ? Math.hypot(hs.halfWidthM, hs.halfHeightM) : hs.halfWidthM)
              const halfLocalZ =
                dHoriz < 1e-4
                  ? localPadZ
                  : Math.max(0.02, hs.shape === 'rectangular' ? Math.hypot(hs.halfWidthM, hs.halfHeightM) : hs.halfWidthM)
              const uy = lb[1] - la[1]
              const tLo = Math.max(0, Math.min(1, (joistBandLo - hs.halfHeightM - la[1]) / uy))
              const tHi = Math.max(0, Math.min(1, (joistBandHi + hs.halfHeightM - la[1]) / uy))
              const x0 = la[0] + (lb[0] - la[0]) * tLo
              const x1 = la[0] + (lb[0] - la[0]) * tHi
              const z0 = la[2] + (lb[2] - la[2]) * tLo
              const z1 = la[2] + (lb[2] - la[2]) * tHi
              rawCeilingOpenings.push({
                id: hs.id,
                minX: Math.min(x0, x1) - halfLocalX,
                maxX: Math.max(x0, x1) + halfLocalX,
                minZ: Math.min(z0, z1) - halfLocalZ,
                maxZ: Math.max(z0, z1) + halfLocalZ,
              })
            } else {
              // Horizontal duct intersecting ceiling-joist depth band
              rawCeilingOpenings.push({ id: hs.id, minX: lMinX, maxX: lMaxX, minZ: lMinZ, maxZ: lMaxZ })
            }
          }
        }
      }

      let atticChase: AtticMechanicalChaseSpec | null = null
      const minRunHalf = Math.min(actualNorth, actualSouth)
      if ((rise >= 0.95 || hasOverlappingAtticDuct) && 0.44 * minRunHalf >= 0.55) {
        const wC = Math.min(0.44 * minRunHalf, Math.max(0.55, maxAtticDuctOffset + 0.08))
        const yChaseTop = Math.min(peakY - wC * slope - 0.24, Math.max(yBase + 0.78, maxAtticDuctTop + 0.08))
        if (yChaseTop - (yBase + 0.18) >= 0.38) {
          atticChase = {
            halfWidthM: wC,
            bottomYM: yBase + 0.18,
            topYM: yChaseTop,
            ridgeZ: pz,
            codeRef: 'ANSI/TPI-1',
          }
        }
      }

      // Merge overlapping or adjacent rough ceiling openings so side-by-side supply & return trunks
      // share one clean IRC R802.9 headed opening instead of dropping a trimmer header across a neighbor duct!
      const ceilingOpenings: Array<{ id: string; minX: number; maxX: number; minZ: number; maxZ: number }> = rawCeilingOpenings.map(
        (o) => ({ ...o }),
      )
      let mergedAnyOpening = true
      while (mergedAnyOpening && ceilingOpenings.length > 1) {
        mergedAnyOpening = false
        outerMerge: for (let i = 0; i < ceilingOpenings.length; i++) {
          const a = ceilingOpenings[i]!
          for (let j = i + 1; j < ceilingOpenings.length; j++) {
            const b = ceilingOpenings[j]!
            if (
              a.minX - (OC + 0.10) <= b.maxX &&
              a.maxX + (OC + 0.10) >= b.minX &&
              a.minZ - 0.24 <= b.maxZ &&
              a.maxZ + 0.24 >= b.minZ
            ) {
              a.minX = Math.min(a.minX, b.minX)
              a.maxX = Math.max(a.maxX, b.maxX)
              a.minZ = Math.min(a.minZ, b.minZ)
              a.maxZ = Math.max(a.maxZ, b.maxZ)
              ceilingOpenings.splice(j, 1)
              mergedAnyOpening = true
              break outerMerge
            }
          }
        }
      }

      let idx = 0
      const baseCollarY = yBase + wallH + rise * 0.66
      const collarY = atticChase ? Math.max(baseCollarY, atticChase.topYM + 0.10) : baseCollarY
      const collarHalfRun = ((peakY - collarY) / Math.max(0.05, slope)) * 0.96
      const webFootSouthZ = pz + actualSouth * 0.45
      const webFootNorthZ = pz - actualNorth * 0.45
      const webMidSouthY = peakY - actualSouth * 0.50 * slope - 0.06
      const webMidNorthY = peakY - actualNorth * 0.50 * slope - 0.06

      const joistXs: number[] = []
      for (let rx = xStart; rx < xEnd - 0.04; rx += OC) {
        joistXs.push(rx)
      }
      if (joistXs.length === 0 || xEnd - joistXs[joistXs.length - 1]! > 0.04) {
        joistXs.push(xEnd)
      }

      // Resolve exact cross-gable valley ray (from Chunk 1's crossGableValleyRays if available, else southCut fallback)
      const matchedValleyRay =
        southCut && typeof crossGableValleyRays !== 'undefined'
          ? (crossGableValleyRays.find(
              (vr) =>
                vr.projSign > 0 &&
                Math.abs(vr.crossRidgeWorldX - southCut.crossRidgeWorldX) < 0.25 &&
                Math.abs(vr.hostRidgeZ - pz) < 0.5 &&
                Math.abs(vr.hostRidgeY - peakY) < 0.5,
            ) ?? null)
          : null

      // Precompute vault-clipped AND HVAC-cut local Z intervals for all ceiling joists BEFORE trimmer selection (IRC R802.9)
      interface PreparedJoistInterval {
        readonly zA: number
        readonly zB: number
        readonly cutMinHvac: boolean
        readonly cutMaxHvac: boolean
      }
      const joistBaseZMin = pz - actualNorth
      const joistBaseZMax = pz + actualSouth
      const preparedJoists: Array<PreparedJoistInterval[]> = []
      const isUncutTrimmerByIdx: boolean[] = []

      for (let jIdx = 0; jIdx < joistXs.length; jIdx++) {
        const cx = joistXs[jIdx]!
        const wFullA = rotPt([cx, ceilingJoistY, joistBaseZMin])
        const wFullB = rotPt([cx, ceilingJoistY, joistBaseZMax])
        const vaultSpans: Array<{ zA: number; zB: number }> = []
        for (const [va, vb] of clipWorldSegOutsideVaults(wFullA, wFullB, overlappingVaults, 0.25)) {
          const la = worldToLocal(va)
          const lb = worldToLocal(vb)
          const z0 = Math.min(la[2], lb[2])
          const z1 = Math.max(la[2], lb[2])
          if (z1 - z0 >= 0.16) vaultSpans.push({ zA: z0, zB: z1 })
        }

        const hitOpenings = ceilingOpenings.filter(
          (op) => cx >= op.minX - 0.045 && cx <= op.maxX + 0.045,
        )
        const mergedCuts: Array<{ cutA: number; cutB: number }> = []
        if (hitOpenings.length > 0) {
          const sortedOps = [...hitOpenings].sort((a, b) => a.minZ - b.minZ)
          for (const op of sortedOps) {
            const cutA = op.minZ - 0.095
            const cutB = op.maxZ + 0.095
            const last = mergedCuts[mergedCuts.length - 1]
            if (last && cutA <= last.cutB + 0.02) {
              if (cutB > last.cutB) last.cutB = cutB
            } else {
              mergedCuts.push({ cutA, cutB })
            }
          }
        }

        const finalIvs: PreparedJoistInterval[] = []
        let hadHvacCut = false
        for (const vs of vaultSpans) {
          let curStart = vs.zA
          let startWasHvac = false
          for (const mc of mergedCuts) {
            if (mc.cutB <= curStart || mc.cutA >= vs.zB) continue
            hadHvacCut = true
            if (mc.cutA - curStart >= 0.16) {
              finalIvs.push({ zA: curStart, zB: mc.cutA, cutMinHvac: startWasHvac, cutMaxHvac: true })
            }
            curStart = Math.max(curStart, mc.cutB)
            startWasHvac = true
          }
          if (vs.zB - curStart >= 0.16) {
            finalIvs.push({ zA: curStart, zB: vs.zB, cutMinHvac: startWasHvac, cutMaxHvac: false })
          }
        }
        preparedJoists.push(finalIvs)
        isUncutTrimmerByIdx.push(!hadHvacCut && finalIvs.length > 0)
      }

      const canTrimmerCarryZ = (jIndex: number, zTarget: number): boolean => {
        if (!isUncutTrimmerByIdx[jIndex]) return false
        return preparedJoists[jIndex]!.some((iv) => zTarget >= iv.zA - 0.05 && zTarget <= iv.zB + 0.05)
      }

      interface PlannedJoistHeader {
        readonly key: string
        readonly endLocalZ: number
        readonly hdrXMin: number
        readonly hdrXMax: number
        readonly leftTrimmerIdx: number | null
        readonly rightTrimmerIdx: number | null
        readonly tailRefs: Array<{ jIdx: number; cx: number }>
      }
      const plannedHeaders = new Map<string, PlannedJoistHeader>()
      const trimmerTailCount = new Map<number, number>()
      const xWallMinBound = meta.westFlushToWall ? px - w / 2 : xStart
      const xWallMaxBound = meta.eastFlushToWall ? px + w / 2 : xEnd

      for (let jIdx = 0; jIdx < joistXs.length; jIdx++) {
        const cx = joistXs[jIdx]!
        for (const iv of preparedJoists[jIdx]!) {
          for (const [endLocalZ, isCut] of [
            [iv.zB, iv.cutMaxHvac],
            [iv.zA, iv.cutMinHvac],
          ] as const) {
            if (!isCut) continue
            let li = jIdx - 1
            while (li >= 0 && !canTrimmerCarryZ(li, endLocalZ)) li--
            let ri = jIdx + 1
            while (ri < joistXs.length && !canTrimmerCarryZ(ri, endLocalZ)) ri++
            if (li < 0 && ri >= joistXs.length) continue
            const hdrXMin = li >= 0 ? joistXs[li]! : xWallMinBound
            const hdrXMax = ri < joistXs.length ? joistXs[ri]! : xWallMaxBound
            if (hdrXMax - hdrXMin < 0.18) continue
            const hdrKey = `${Math.round(endLocalZ * 1000)}:${Math.round(hdrXMin * 1000)}:${Math.round(hdrXMax * 1000)}`
            let plan = plannedHeaders.get(hdrKey)
            if (!plan) {
              plan = {
                key: hdrKey,
                endLocalZ,
                hdrXMin,
                hdrXMax,
                leftTrimmerIdx: li >= 0 ? li : null,
                rightTrimmerIdx: ri < joistXs.length ? ri : null,
                tailRefs: [],
              }
              plannedHeaders.set(hdrKey, plan)
            }
            plan.tailRefs.push({ jIdx, cx })
          }
        }
      }

      for (const plan of plannedHeaders.values()) {
        if (plan.leftTrimmerIdx !== null) {
          trimmerTailCount.set(
            plan.leftTrimmerIdx,
            (trimmerTailCount.get(plan.leftTrimmerIdx) ?? 0) + plan.tailRefs.length,
          )
        }
        if (plan.rightTrimmerIdx !== null) {
          trimmerTailCount.set(
            plan.rightTrimmerIdx,
            (trimmerTailCount.get(plan.rightTrimmerIdx) ?? 0) + plan.tailRefs.length,
          )
        }
      }

      const trimmerIdsByJoistIdx = new Map<number, Array<{ id: string; zA: number; zB: number }>>()
      const tailIdByJoistAndEndZ = new Map<string, string>()

      for (let jIdx = 0; jIdx < joistXs.length; jIdx++) {
        const cx = joistXs[jIdx]!
        const isDoubledTrimmer = (trimmerTailCount.get(jIdx) ?? 0) >= 2
        for (const iv of preparedJoists[jIdx]!) {
          const worldJoistA = rotPt([cx, ceilingJoistY, iv.zA])
          const worldJoistB = rotPt([cx, ceilingJoistY, iv.zB])
          const tailId = addSegMember({
            role: 'ceiling-joist',
            system: 'standard-roof',
            visualBucket: 'plate-joist-brace',
            materialClass: 'syp-2x8',
            nominalSize: isDoubledTrimmer ? '(2) 2x8' : '2x8',
            start: worldJoistA,
            end: worldJoistB,
            widthM: isDoubledTrimmer ? 0.076 : 0.038,
            depthM: joistDepthM,
            sourceNodeId: segId,
            codeRef: isDoubledTrimmer ? 'IRC R802.9' : 'IRC R802.5.1',
          })
          if (!tailId) continue
          if (isUncutTrimmerByIdx[jIdx]) {
            const list = trimmerIdsByJoistIdx.get(jIdx) ?? []
            list.push({ id: tailId, zA: iv.zA, zB: iv.zB })
            trimmerIdsByJoistIdx.set(jIdx, list)
          }
          if (iv.cutMaxHvac) tailIdByJoistAndEndZ.set(`${jIdx}:${Math.round(iv.zB * 1000)}`, tailId)
          if (iv.cutMinHvac) tailIdByJoistAndEndZ.set(`${jIdx}:${Math.round(iv.zA * 1000)}`, tailId)
        }
      }

      for (const plan of plannedHeaders.values()) {
        const wHdrA = rotPt([plan.hdrXMin, ceilingJoistY, plan.endLocalZ])
        const wHdrB = rotPt([plan.hdrXMax, ceilingJoistY, plan.endLocalZ])
        if (!overlappingVaults.every((v) => !measureSegmentVaultIntrusion(wHdrA, wHdrB, v, joistDepthM).intrudes)) {
          continue
        }
        const hdrId = addSegMember({
          role: 'ceiling-joist',
          system: 'standard-roof',
          visualBucket: 'header-beam',
          materialClass: 'syp-2x8',
          nominalSize: '(2) 2x8',
          start: wHdrA,
          end: wHdrB,
          widthM: 0.076,
          depthM: joistDepthM,
          sourceNodeId: segId,
          codeRef: 'IRC R802.9',
        })
        if (!hdrId) continue
        for (const tIdx of [plan.leftTrimmerIdx, plan.rightTrimmerIdx]) {
          if (tIdx === null) continue
          for (const seg of trimmerIdsByJoistIdx.get(tIdx) ?? []) {
            if (plan.endLocalZ >= seg.zA - 0.05 && plan.endLocalZ <= seg.zB + 0.05) {
              addEdge('BEARS_ON', hdrId, seg.id)
            }
          }
        }
        for (const tr of plan.tailRefs) {
          const tailId = tailIdByJoistAndEndZ.get(`${tr.jIdx}:${Math.round(plan.endLocalZ * 1000)}`)
          if (!tailId) continue
          addEdge('BEARS_ON', tailId, hdrId)
          const hangerPos = rotPt([tr.cx, ceilingJoistY, plan.endLocalZ])
          if (overlappingVaults.every((v) => !measureSegmentVaultIntrusion(hangerPos, hangerPos, v, joistDepthM).intrudes)) {
            addHardware({
              sku: 'LUS210',
              kind: 'joist-hanger',
              position: hangerPos,
              attachedMemberIds: [tailId, hdrId],
              sourceNodeId: segId,
              codeRef: 'IRC R802.9 / ESR-1781',
            })
          }
        }
      }

      for (let jIdx = 0; jIdx < joistXs.length; jIdx++) {
        const cx = joistXs[jIdx]!

        // South Rafter — analytically intersected with cross-gable valley plane so jack tips seat directly on valley rafters!
        let southRunEff = actualSouth + southOv
        let isSouthJack = false
        let matchedValleyRafterId: string | null = null
        if (southCut && slope > 0.01) {
          const crossRidgeX = matchedValleyRay ? matchedValleyRay.crossRidgeWorldX : southCut.crossRidgeWorldX
          const crossPeakY = matchedValleyRay ? matchedValleyRay.effPeakY : southCut.crossPeakWorldY
          const crossSlp = matchedValleyRay ? matchedValleyRay.crossSlope : southCut.crossSlope
          const absDxCross = Math.abs(cx - crossRidgeX)
          const withinCrossSpan = matchedValleyRay ? absDxCross <= matchedValleyRay.crossHalfSpan + 0.05 : true
          if (withinCrossSpan) {
            const yCrossAtCx = crossPeakY - absDxCross * crossSlp
            const zPeakMin = matchedValleyRay ? matchedValleyRay.zPeakHit : pz + Math.max(0.02, (peakY - crossPeakY) / slope)
            const zValleyAtCx = Math.max(zPeakMin, pz + (peakY - yCrossAtCx) / slope)
            const cheekTrim = matchedValleyRay ? matchedValleyRay.valleyWidthM * 0.45 : 0.019
            const valleyRun = Math.max(0, zValleyAtCx - pz - cheekTrim)
            if (valleyRun < southRunEff - 0.03) {
              southRunEff = valleyRun
              isSouthJack = true
              if (matchedValleyRay) {
                matchedValleyRafterId =
                  (cx <= crossRidgeX ? matchedValleyRay.westValleyId : matchedValleyRay.eastValleyId) ?? null
              }
            }
          }
        }
        const gableRafterDropY = Math.max(0.06, (0.184 / 2) * Math.hypot(1, slope) - 0.035)
        const jackRafterDropY = matchedValleyRay
          ? Math.min(matchedValleyRay.valleyDropY, Math.max(gableRafterDropY, (0.184 / 2) * Math.hypot(1, slope) + 0.01))
          : gableRafterDropY
        const southRafterDropY = isSouthJack ? jackRafterDropY : gableRafterDropY
        if (southRunEff > 0.18) {
          const sRunTrim = Math.max(0.15, southRunEff - (isSouthJack ? 0 : 0.03))
          const southA: FramingVec3 = [cx, peakY - southRafterDropY, pz]
          const southB: FramingVec3 = [cx, peakY - sRunTrim * slope - southRafterDropY, pz + sRunTrim]
          if (!isSouthJack || isWorldSegClearOfVaults(rotPt(southA), rotPt(southB), 0.184)) {
            const southRafId = pushRoofSeg(
              isSouthJack ? 'jack-rafter' : 'common-rafter',
              'standard-roof',
              'stud-rafter',
              'syp-2x8',
              '2x8',
              southA,
              southB,
              0.038,
              0.184,
              undefined,
              'IRC R802.4',
            )
            if (southRafId && isSouthJack && matchedValleyRafterId) {
              addEdge('BEARS_ON', southRafId, matchedValleyRafterId)
            }
          }
        }

        // North Rafter (always above vault north-clip clearance)
        const nRunTrim = Math.max(0.15, actualNorth + northOv - (northClipped ? 0 : 0.03))
        pushRoofSeg(
          'common-rafter',
          'standard-roof',
          'stud-rafter',
          'syp-2x8',
          '2x8',
          [cx, peakY - gableRafterDropY, pz],
          [cx, peakY - nRunTrim * slope - gableRafterDropY, pz - nRunTrim],
          0.038,
          0.184,
          undefined,
          'IRC R802.4',
        )

        // Engineered Truss Bracing on every 2nd truss — strictly skipped/clipped wherever a vault or HVAC chase exists!
        if (idx % 2 === 0 && cx > xStart + 0.25 && cx < xEnd - 0.25) {
          const ctDepthM = 0.14
          const ctTopEdgeY = collarY + (ctDepthM / 2) * Math.hypot(1, slope) + 0.04
          const ctHalfRun = Math.min(collarHalfRun, Math.max(0, (peakY - ctTopEdgeY) / Math.max(0.1, slope)))
          const southEndY = peakY - southRunEff * slope - gableRafterDropY
          const northEndY = peakY - actualNorth * slope - gableRafterDropY
          const exactHalfRun = Math.min(
            ctHalfRun,
            Math.max(0, (peakY - gableRafterDropY - collarY) / Math.max(0.05, slope)),
          )
          const ctNorthRun = Math.min(actualNorth, exactHalfRun)
          const ctSouthRun = Math.min(southRunEff, exactHalfRun)
          if (
            ctTopEdgeY < peakY - 0.02 &&
            exactHalfRun >= 0.22 &&
            ctNorthRun + ctSouthRun >= 0.44 &&
            southEndY <= collarY + 0.05 &&
            northEndY <= collarY + 0.05
          ) {
            const ctA: FramingVec3 = [cx, collarY, pz - ctNorthRun]
            const ctB: FramingVec3 = [cx, collarY, pz + ctSouthRun]
            pushSecondaryBraceHvacClear(
              'collar-tie',
              'standard-roof',
              'plate-joist-brace',
              'syp-2x8',
              '2x6',
              ctA,
              ctB,
              0.038,
              ctDepthM,
              isWorldSegClearOfVaults,
              undefined,
              'IRC R802.4.6',
            )
          }

          if (atticChase) {
            const wC = atticChase.halfWidthM
            const yChaseTop = atticChase.topYM
            if (peakY - 0.14 - (yChaseTop + 0.04) >= 0.12) {
              pushSecondaryBraceHvacClear(
                'king-post',
                'standard-roof',
                'plate-joist-brace',
                'spf-2x4',
                '2x4',
                [cx, peakY - 0.14, pz],
                [cx, yChaseTop + 0.04, pz],
                0.038,
                0.089,
                isWorldSegClearOfVaults,
                undefined,
                'ANSI/TPI-1',
              )
            }
            for (const cSide of [-1, 1] as const) {
              const zChaseWall = pz + cSide * wC
              const maxRoofYAtWall = peakY - wC * slope - 0.12
              const postTopY = Math.min(yChaseTop + 0.04, maxRoofYAtWall)
              if (postTopY - (yBase + 0.14) >= 0.20) {
                pushSecondaryBraceHvacClear(
                  'truss-web',
                  'standard-roof',
                  'plate-joist-brace',
                  'spf-2x4',
                  '2x4',
                  [cx, yBase + 0.14, zChaseWall],
                  [cx, postTopY, zChaseWall],
                  0.038,
                  0.089,
                  isWorldSegClearOfVaults,
                  undefined,
                  'ANSI/TPI-1',
                )
              }
            }
            pushSecondaryBraceHvacClear(
              'truss-web',
              'standard-roof',
              'plate-joist-brace',
              'spf-2x4',
              '2x4',
              [cx, yChaseTop, pz - wC],
              [cx, yChaseTop, pz + wC],
              0.038,
              0.089,
              isWorldSegClearOfVaults,
              undefined,
              'ANSI/TPI-1',
            )

            const southMidZ = pz + Math.max(wC + 0.35, actualSouth * 0.56)
            const northMidZ = pz - Math.max(wC + 0.35, actualNorth * 0.56)
            const chaseWebPairs: Array<[FramingVec3, FramingVec3]> = []
            if (southMidZ <= pz + southRunEff - 0.20) {
              const sMidY = peakY - (southMidZ - pz) * slope - 0.06
              const sFootZ = pz + Math.max(wC + 0.25, actualSouth * 0.50)
              chaseWebPairs.push([[cx, yBase + 0.14, pz + wC], [cx, sMidY, southMidZ]])
              if (Math.abs(sFootZ - southMidZ) > 0.12 && sFootZ < pz + actualSouth - 0.15) {
                chaseWebPairs.push([[cx, yBase + 0.14, sFootZ], [cx, sMidY, southMidZ]])
              }
            }
            if (northMidZ >= pz - actualNorth + 0.20) {
              const nMidY = peakY - (pz - northMidZ) * slope - 0.06
              const nFootZ = pz - Math.max(wC + 0.25, actualNorth * 0.50)
              chaseWebPairs.push([[cx, yBase + 0.14, pz - wC], [cx, nMidY, northMidZ]])
              if (Math.abs(nFootZ - northMidZ) > 0.12 && nFootZ > pz - actualNorth + 0.15) {
                chaseWebPairs.push([[cx, yBase + 0.14, nFootZ], [cx, nMidY, northMidZ]])
              }
            }
            for (const [wa, wb] of chaseWebPairs) {
              pushSecondaryBraceHvacClear(
                'truss-web',
                'standard-roof',
                'plate-joist-brace',
                'spf-2x4',
                '2x4',
                wa,
                wb,
                0.038,
                0.089,
                isWorldSegClearOfVaults,
              )
            }
          } else {
            const kpA: FramingVec3 = [cx, peakY - 0.14, pz]
            const kpB: FramingVec3 = [cx, yBase + 0.14, pz]
            pushSecondaryBraceHvacClear(
              'king-post',
              'standard-roof',
              'plate-joist-brace',
              'spf-2x4',
              '2x4',
              kpA,
              kpB,
              0.038,
              0.089,
              isWorldSegClearOfVaults,
            )

            const webPairs: Array<[FramingVec3, FramingVec3]> = [
              [
                [cx, yBase + 0.14, pz],
                [cx, webMidSouthY, pz + actualSouth * 0.50],
              ],
              [
                [cx, yBase + 0.14, pz],
                [cx, webMidNorthY, pz - actualNorth * 0.50],
              ],
              [
                [cx, yBase + 0.14, webFootSouthZ],
                [cx, webMidSouthY, pz + actualSouth * 0.50],
              ],
              [
                [cx, yBase + 0.14, webFootNorthZ],
                [cx, webMidNorthY, pz - actualNorth * 0.50],
              ],
            ]
            for (const [wa, wb] of webPairs) {
              pushSecondaryBraceHvacClear(
                'truss-web',
                'standard-roof',
                'plate-joist-brace',
                'spf-2x4',
                '2x4',
                wa,
                wb,
                0.038,
                0.089,
                isWorldSegClearOfVaults,
              )
            }
          }

          if (northClipped) {
            const breakY = peakY - actualNorth * slope
            const strutA: FramingVec3 = [cx, yBase + 0.14, pz - actualNorth]
            const strutB: FramingVec3 = [cx, breakY - 0.16, pz - actualNorth]
            pushSecondaryBraceHvacClear(
              'truss-web',
              'standard-roof',
              'plate-joist-brace',
              'spf-2x4',
              '2x4',
              strutA,
              strutB,
              0.038,
              0.089,
              isWorldSegClearOfVaults,
            )
          }
        }
        idx++
      }

      // Continuous Lateral Strongback / Purlin Bracing (clear of mechanical chase, HVAC ducts, & vaulted volumes!)
      const lateralY = yBase + 0.14 + rise * 0.44
      const lateralRuns: Array<{
        bucket: FramingVisualBucket
        mat: FramingMaterialClass
        nom: string
        a: FramingVec3
        b: FramingVec3
        w: number
        d: number
      }> = []
      if (atticChase) {
        const sbOff = atticChase.halfWidthM + 0.06
        const sbY = Math.min(atticChase.topYM - 0.08, peakY - sbOff * slope - 0.18)
        if (sbY > yBase + 0.20) {
          if (sbOff < actualSouth - 0.18) {
            lateralRuns.push({
              bucket: 'header-beam',
              mat: 'syp-2x8',
              nom: '2x6',
              a: [xStart, sbY, pz + sbOff],
              b: [xEnd, sbY, pz + sbOff],
              w: 0.045,
              d: 0.14,
            })
          }
          if (sbOff < actualNorth - 0.18) {
            lateralRuns.push({
              bucket: 'header-beam',
              mat: 'syp-2x8',
              nom: '2x6',
              a: [xStart, sbY, pz - sbOff],
              b: [xEnd, sbY, pz - sbOff],
              w: 0.045,
              d: 0.14,
            })
          }
        }
        const outS = Math.max(sbOff + 0.35, actualSouth * 0.56)
        if (outS < actualSouth - 0.18) {
          const outSY = peakY - outS * slope - 0.14
          lateralRuns.push({
            bucket: 'plate-joist-brace',
            mat: 'spf-2x4',
            nom: '2x4',
            a: [xStart, outSY, pz + outS],
            b: [xEnd, outSY, pz + outS],
            w: 0.038,
            d: 0.089,
          })
        }
        const outN = Math.max(sbOff + 0.35, actualNorth * 0.56)
        if (outN < actualNorth - 0.18) {
          const outNY = peakY - outN * slope - 0.14
          lateralRuns.push({
            bucket: 'plate-joist-brace',
            mat: 'spf-2x4',
            nom: '2x4',
            a: [xStart, outNY, pz - outN],
            b: [xEnd, outNY, pz - outN],
            w: 0.038,
            d: 0.089,
          })
        }
      } else {
        lateralRuns.push(
          { bucket: 'header-beam', mat: 'syp-2x8', nom: '2x6', a: [xStart, lateralY, pz], b: [xEnd, lateralY, pz], w: 0.045, d: 0.14 },
          { bucket: 'plate-joist-brace', mat: 'spf-2x4', nom: '2x4', a: [xStart, webMidSouthY - 0.08, pz + actualSouth * 0.50], b: [xEnd, webMidSouthY - 0.08, pz + actualSouth * 0.50], w: 0.038, d: 0.089 },
          { bucket: 'plate-joist-brace', mat: 'spf-2x4', nom: '2x4', a: [xStart, webMidNorthY - 0.08, pz - actualNorth * 0.50], b: [xEnd, webMidNorthY - 0.08, pz - actualNorth * 0.50], w: 0.038, d: 0.089 },
        )
      }
      for (const lr of lateralRuns) {
        pushSecondaryBraceHvacClear(
          'lateral-strongback',
          'standard-roof',
          lr.bucket,
          lr.mat,
          lr.nom,
          lr.a,
          lr.b,
          lr.w,
          lr.d,
          isWorldSegClearOfVaults,
        )
      }

      // IRC R802.10.3 45° Diagonal Wind / Sway Bracing (strictly outside mechanical chase, HVAC ducts, & vaulted volumes!)
      const braceSpan = Math.min(3.2, (xEnd - xStart) * 0.42)
      if (atticChase) {
        const wbZOff = atticChase.halfWidthM + 0.10
        const maxWbRun = Math.min(actualNorth, actualSouth)
        if (peakY - 0.22 - (atticChase.topYM + 0.06) >= 0.35) {
          const swayLowY = atticChase.topYM + 0.06
          const swayHighY = peakY - 0.20
          pushSecondaryBraceHvacClear(
            'wind-brace',
            'standard-roof',
            'header-beam',
            'spf-2x4',
            '2x4',
            [xStart + 0.3, swayLowY, pz],
            [xStart + 0.3 + braceSpan, swayHighY, pz],
            0.038,
            0.089,
            isWorldSegClearOfVaults,
            undefined,
            'IRC R802.10.3',
          )
          pushSecondaryBraceHvacClear(
            'wind-brace',
            'standard-roof',
            'header-beam',
            'spf-2x4',
            '2x4',
            [xEnd - 0.3, swayLowY, pz],
            [xEnd - 0.3 - braceSpan, swayHighY, pz],
            0.038,
            0.089,
            isWorldSegClearOfVaults,
            undefined,
            'IRC R802.10.3',
          )
        } else if (wbZOff + 0.15 < maxWbRun) {
          const wbTopY = Math.min(peakY - wbZOff * slope - 0.18, peakY - 0.25)
          if (wbTopY > yBase + 0.45) {
            pushSecondaryBraceHvacClear(
              'wind-brace',
              'standard-roof',
              'header-beam',
              'spf-2x4',
              '2x4',
              [xStart + 0.3, yBase + 0.18, pz - wbZOff],
              [xStart + 0.3 + braceSpan, wbTopY, pz - wbZOff],
              0.038,
              0.089,
              isWorldSegClearOfVaults,
              undefined,
              'IRC R802.10.3',
            )
            pushSecondaryBraceHvacClear(
              'wind-brace',
              'standard-roof',
              'header-beam',
              'spf-2x4',
              '2x4',
              [xEnd - 0.3, yBase + 0.18, pz + wbZOff],
              [xEnd - 0.3 - braceSpan, wbTopY, pz + wbZOff],
              0.038,
              0.089,
              isWorldSegClearOfVaults,
              undefined,
              'IRC R802.10.3',
            )
          }
        }
      } else {
        const sway1A: FramingVec3 = [xStart + 0.3, yBase + 0.18, pz]
        const sway1B: FramingVec3 = [xStart + 0.3 + braceSpan, peakY - 0.25, pz]
        pushSecondaryBraceHvacClear(
          'wind-brace',
          'standard-roof',
          'header-beam',
          'spf-2x4',
          '2x4',
          sway1A,
          sway1B,
          0.038,
          0.089,
          isWorldSegClearOfVaults,
          undefined,
          'IRC R802.10.3',
        )
        const sway2A: FramingVec3 = [xEnd - 0.3, yBase + 0.18, pz]
        const sway2B: FramingVec3 = [xEnd - 0.3 - braceSpan, peakY - 0.25, pz]
        pushSecondaryBraceHvacClear(
          'wind-brace',
          'standard-roof',
          'header-beam',
          'spf-2x4',
          '2x4',
          sway2A,
          sway2B,
          0.038,
          0.089,
          isWorldSegClearOfVaults,
          undefined,
          'IRC R802.10.3',
        )
      }

      // Gable-End Rake Top Plates, Bottom Plates & Framed Vertical Studs @ 16" OC on Exposed Gable Ends
      const gableEndXs: number[] = []
      if (!meta.westFlushToWall) gableEndXs.push(px - w / 2 + 0.06)
      if (!meta.eastFlushToWall) gableEndXs.push(px + w / 2 - 0.06)
      const rakeDepthM = 0.089
      const rakeWidthM = 0.038
      const slopeHypGable = Math.hypot(1, slope)
      const rakeDropY = (rakeDepthM / 2) * slopeHypGable + 0.015
      const rakeUndersideDropY = rakeDropY + (rakeDepthM / 2) * slopeHypGable
      const gPlateDepthM = 0.038

      for (const gx of gableEndXs) {
        const zNorthEnd = pz - actualNorth
        let zSouthEnd = pz + actualSouth
        const midWorldCheck = rotPt([gx, ceilingJoistY, pz])
        if (isInteriorToOtherPitchedRoof(segId, midWorldCheck[0], midWorldCheck[2], ceilingJoistY, peakY - rakeUndersideDropY)) {
          continue
        }
        let yCrossAtGx = Infinity
        if (southCut && slope > 0.01) {
          const crossRidgeX = matchedValleyRay ? matchedValleyRay.crossRidgeWorldX : southCut.crossRidgeWorldX
          const crossPeakY = matchedValleyRay ? matchedValleyRay.effPeakY : southCut.crossPeakWorldY
          const crossSlp = matchedValleyRay ? matchedValleyRay.crossSlope : southCut.crossSlope
          const absDxGx = Math.abs(gx - crossRidgeX)
          const withinCross = matchedValleyRay ? absDxGx <= matchedValleyRay.crossHalfSpan + 0.05 : true
          if (withinCross) {
            yCrossAtGx = crossPeakY - absDxGx * crossSlp
            const zValleyAtGx = pz + (peakY - yCrossAtGx) / slope
            if (zValleyAtGx < zSouthEnd) {
              zSouthEnd = Math.max(pz, zValleyAtGx)
            }
          }
        }

        // Sloped gable-end rake top plates (strictly below roof sheathing plane, capping every gable stud)
        if (pz - zNorthEnd > 0.16) {
          pushRoofSeg(
            'wall-top-plate',
            'standard-roof',
            'plate-joist-brace',
            'spf-2x4',
            '2x4',
            [gx, peakY - rakeDropY, pz],
            [gx, peakY - (pz - zNorthEnd) * slope - rakeDropY, zNorthEnd],
            rakeWidthM,
            rakeDepthM,
            undefined,
            'IRC R802.4',
          )
        }
        if (zSouthEnd - pz > 0.16) {
          pushRoofSeg(
            'wall-top-plate',
            'standard-roof',
            'plate-joist-brace',
            'spf-2x4',
            '2x4',
            [gx, peakY - rakeDropY, pz],
            [gx, peakY - (zSouthEnd - pz) * slope - rakeDropY, zSouthEnd],
            rakeWidthM,
            rakeDepthM,
            undefined,
            'IRC R802.4',
          )
        }

        const spandrelVaultAtGz = (gz: number) => {
          const wPt = rotPt([gx, ceilingJoistY, gz])
          for (const v of overlappingVaults) {
            const onSideWall =
              Math.abs(wPt[0] - v.spanMin) <= 0.10 || Math.abs(wPt[0] - v.spanMax) <= 0.10
            const inRun = wPt[2] >= v.runMin - 0.05 && wPt[2] <= v.runMax + 0.05
            if (onSideWall && inRun) return v
          }
          return null
        }

        const baseYAtGz = (gz: number): number => {
          const sv = spandrelVaultAtGz(gz)
          return sv ? sv.levelY + sv.plateHeightM : ceilingJoistY + gPlateDepthM
        }

        const topYAtGz = (gz: number): number => {
          return peakY - Math.abs(gz - pz) * slope - rakeUndersideDropY
        }

        // Gable-end bottom plate segments outside vault spandrel walls (spandrels already provide a double top plate)
        const plateSpans: Array<[number, number]> = []
        const plateStep = 0.12
        let curPlateStart: number | null = null
        for (let pzScan = zNorthEnd + 0.06; pzScan <= zSouthEnd - 0.06; pzScan += plateStep) {
          const onSpandrel = spandrelVaultAtGz(pzScan) !== null
          const hasHeight = topYAtGz(pzScan) > ceilingJoistY + gPlateDepthM + 0.06
          if (!onSpandrel && hasHeight) {
            if (curPlateStart === null) curPlateStart = pzScan
          } else if (curPlateStart !== null) {
            if (pzScan - curPlateStart >= 0.18) plateSpans.push([curPlateStart, pzScan])
            curPlateStart = null
          }
        }
        if (curPlateStart !== null && zSouthEnd - 0.06 - curPlateStart >= 0.18) {
          plateSpans.push([curPlateStart, zSouthEnd - 0.06])
        }
        for (const [pZa, pZb] of plateSpans) {
          const wPa = rotPt([gx, ceilingJoistY + gPlateDepthM / 2, pZa])
          const wPb = rotPt([gx, ceilingJoistY + gPlateDepthM / 2, pZb])
          for (const [ca, cb] of clipSegmentOutsideHvac(wPa, wPb, hvacGeometry, gPlateDepthM / 2, 0.045, 0.08)) {
            addSegMember({
              role: 'wall-bottom-plate',
              system: 'standard-roof',
              visualBucket: 'plate-joist-brace',
              materialClass: 'spf-2x4',
              nominalSize: '2x4',
              start: ca,
              end: cb,
              widthM: 0.089,
              depthM: gPlateDepthM,
              sourceNodeId: segId,
              codeRef: 'IRC R602.3',
            })
          }
        }

        const gableStuds: Array<{ u: number; baseY: number; topY: number }> = []
        for (let gz = zNorthEnd + 0.25; gz <= zSouthEnd - 0.05; gz += OC) {
          if (southCut && gz > pz && gz > zSouthEnd - 0.05) continue
          const baseY = baseYAtGz(gz)
          const topY = topYAtGz(gz)
          if (topY > baseY + 0.10) {
            gableStuds.push({ u: gz, baseY, topY })
          }
        }
        if (gableStuds.length > 0) {
          emitFramedGableWallStuds({
            sourceNodeId: segId,
            system: 'standard-roof',
            materialClass: 'spf-2x4',
            nominalSize: '2x4',
            studWidthM: 0.038,
            studDepthM: 0.089,
            wallPtToWorld: (u, y) => rotPt([gx, y, u]),
            uMinBound: zNorthEnd + 0.08,
            uMaxBound: zSouthEnd - 0.05,
            baseYAtU: baseYAtGz,
            topYAtU: topYAtGz,
            studs: gableStuds,
          })
        }
      }

      // Eave Sub-Fascia Boards
      if (!southClipped) {
        const sEaveY = peakY - (actualSouth + southOv) * slope - 0.06
        if (!southCut) {
          pushRoofSeg(
            'sub-fascia',
            'standard-roof',
            'plate-joist-brace',
            'syp-2x8',
            '2x6',
            [xMinOut, sEaveY, pz + actualSouth + southOv],
            [xMaxOut, sEaveY, pz + actualSouth + southOv],
            0.038,
            0.16,
          )
        }
      }
      if (!northClipped) {
        const nEaveY = peakY - (actualNorth + northOv) * slope - 0.06
        pushRoofSeg(
          'sub-fascia',
          'standard-roof',
          'plate-joist-brace',
          'syp-2x8',
          '2x6',
          [xMinOut, nEaveY, pz - actualNorth - northOv],
          [xMaxOut, nEaveY, pz - actualNorth - northOv],
          0.038,
          0.16,
        )
      }
      continue
    }

    if (seg.roofType === 'shed') {
      // --- SHED ROOF FRAMING (Supports arbitrary seg.rotation!) ---
      const zHigh = pz - d / 2
      const zLowWall = pz + d / 2
      const zLowEave = zLowWall + ov
      const rise = d * slope
      const yLowWall = yBase + wallH
      const yHigh = yLowWall + rise
      const yLowEave = yLowWall - ov * slope
      const xStart = px - w / 2 + 0.08
      const xEnd = px + w / 2 - 0.08

      // Compute overlapping vaults for shed roof using world-space rotated AABB
      const shedCorners = [
        rotPt([xStart, yBase, zHigh]),
        rotPt([xEnd, yBase, zHigh]),
        rotPt([xStart, yBase, zLowWall]),
        rotPt([xEnd, yBase, zLowWall]),
      ]
      let sMinX = Infinity
      let sMaxX = -Infinity
      let sMinZ = Infinity
      let sMaxZ = -Infinity
      for (const sc of shedCorners) {
        if (sc[0] < sMinX) sMinX = sc[0]
        if (sc[0] > sMaxX) sMaxX = sc[0]
        if (sc[2] < sMinZ) sMinZ = sc[2]
        if (sc[2] > sMaxZ) sMaxZ = sc[2]
      }
      const shedVaults = findOverlappingVaults(sMinX, sMaxX, sMinZ, sMaxZ)
      const isShedSegClear = (a: FramingVec3, b: FramingVec3, depthM: number): boolean => {
        if (shedVaults.length === 0) return true
        const wa = rotPt(a)
        const wb = rotPt(b)
        return shedVaults.every((v) => !measureSegmentVaultIntrusion(wa, wb, v, depthM).intrudes)
      }

      const shedRafterDepthM = 0.14
      const shedRafterDropY = (shedRafterDepthM / 2) * Math.hypot(1, slope) + 0.015
      const shedPlateClearY = yBase + 0.038
      const highPurlinZ = zHigh + 0.04
      const highPurlinSheathingTopY = yHigh - (0.04 + 0.038) * slope - 0.02
      const highPurlinDepthM = Math.min(0.20, Math.max(0.089, highPurlinSheathingTopY - shedPlateClearY))
      const highPurlinCenterY = highPurlinSheathingTopY - highPurlinDepthM / 2
      const highPurlinTopY = highPurlinCenterY + highPurlinDepthM / 2
      pushRoofSeg(
        'purlin-beam',
        'standard-roof',
        'header-beam',
        'syp-2x10',
        '(2) 2x10',
        [xStart, highPurlinCenterY, highPurlinZ],
        [xEnd, highPurlinCenterY, highPurlinZ],
        0.076,
        highPurlinDepthM,
      )
      const lowPurlinZ = zLowWall - 0.04
      const lowPurlinTopY = yLowWall + (0.04 - 0.0425) * slope - 0.02
      const lowPurlinDepthM = Math.min(0.14, Math.max(0.038, lowPurlinTopY - yBase))
      pushRoofSeg(
        'purlin-beam',
        'standard-roof',
        'header-beam',
        'syp-2x10',
        '(2) 2x10',
        [xStart, lowPurlinTopY - lowPurlinDepthM / 2, lowPurlinZ],
        [xEnd, lowPurlinTopY - lowPurlinDepthM / 2, lowPurlinZ],
        0.085,
        lowPurlinDepthM,
      )
      const heelBaseY = yBase + 0.08
      const highPurlinBottomY = highPurlinTopY - highPurlinDepthM
      const lowPurlinBottomY = lowPurlinTopY - lowPurlinDepthM
      const raisedHeelLines: ReadonlyArray<readonly [number, number]> =
        wallH > 0.12
          ? [
              [highPurlinZ, highPurlinBottomY],
              [lowPurlinZ, lowPurlinBottomY],
            ]
          : []
      for (const [heelZ, purlinBottomY] of raisedHeelLines) {
        const gapM = purlinBottomY - heelBaseY
        if (gapM <= 0.015) continue
        const sillDepthM = Math.min(0.038, gapM)
        const sillY = heelBaseY + sillDepthM / 2
        const wSillA = rotPt([xStart, sillY, heelZ])
        const wSillB = rotPt([xEnd, sillY, heelZ])
        for (const [va, vb] of clipWorldSegOutsideVaults(wSillA, wSillB, shedVaults, 0.25)) {
          for (const [ha, hb] of clipSegmentOutsideHvac(va, vb, hvacGeometry, 0.045, 0.02, 0.08)) {
            addSegMember({
              role: 'lateral-strongback',
              system: 'standard-roof',
              visualBucket: 'plate-joist-brace',
              materialClass: 'spf-2x4',
              nominalSize: '2x4',
              start: ha,
              end: hb,
              widthM: 0.089,
              depthM: sillDepthM,
              sourceNodeId: segId,
            })
          }
        }
      }
      const subFasciaTrimZ = 0.045
      const eaveTrimZ = 0.04
      pushRoofSeg(
        'sub-fascia',
        'standard-roof',
        'plate-joist-brace',
        'syp-2x8',
        '2x6',
        [xStart, yLowEave + subFasciaTrimZ * slope - shedRafterDropY, zLowEave - subFasciaTrimZ],
        [xEnd, yLowEave + subFasciaTrimZ * slope - shedRafterDropY, zLowEave - subFasciaTrimZ],
        0.038,
        0.12,
      )

      const zMid = (zHigh + zLowWall) / 2
      const yMid = (yHigh + yLowWall) / 2
      pushSecondaryBraceHvacClear(
        'lateral-strongback',
        'standard-roof',
        'plate-joist-brace',
        'spf-2x4',
        '2x4',
        [xStart, yMid - 0.14, zMid],
        [xEnd, yMid - 0.14, zMid],
        0.038,
        0.089,
        isShedSegClear,
      )

      const shedWorldToLocal = (wPt: FramingVec3): FramingVec3 => {
        if (Math.abs(segRot) < 1e-6) return wPt
        const dx = wPt[0] - px
        const dz = wPt[2] - pz
        return [px + dx * cosR - dz * sinR, wPt[1], pz + dx * sinR + dz * cosR]
      }

      const shedJoistCenterY = yBase + 0.06
      const shedJoistDepthM = 0.14
      const minRoofYForJoist = shedJoistCenterY + shedJoistDepthM / 2 + 0.01

      // Emit perimeter 2x6 ceiling rim/band joists along high and low ends of shed ceiling joists
      const shedRimDepthM = Math.min(shedJoistDepthM, 0.14)
      const shedRimWidthM = 0.038
      for (const rimZ of [zHigh + shedRimWidthM / 2, zLowWall - shedRimWidthM / 2]) {
        const yRoofAtRimOuterZ = yLowWall + (zLowWall - (rimZ + shedRimWidthM / 2)) * slope
        const maxSafeRimTopY = yRoofAtRimOuterZ - 0.015
        const availRimDepthM = maxSafeRimTopY - (shedJoistCenterY - shedRimDepthM / 2)
        if (availRimDepthM < 0.06) continue
        const effRimDepthM = Math.min(shedRimDepthM, availRimDepthM)
        const effRimCenterY = shedJoistCenterY - (shedRimDepthM - effRimDepthM) / 2
        const wRimA = rotPt([xStart, effRimCenterY, rimZ])
        const wRimB = rotPt([xEnd, effRimCenterY, rimZ])
        for (const [va, vb] of clipWorldSegOutsideVaults(wRimA, wRimB, shedVaults, 0.25)) {
          for (const [ha, hb] of clipSegmentOutsideHvac(va, vb, hvacGeometry, effRimDepthM / 2, 0.02, 0.08)) {
            addSegMember({
              role: 'rim-joist',
              system: 'standard-roof',
              visualBucket: 'plate-joist-brace',
              materialClass: 'syp-2x8',
              nominalSize: '2x6',
              start: ha,
              end: hb,
              widthM: shedRimWidthM,
              depthM: effRimDepthM,
              sourceNodeId: segId,
              codeRef: 'IRC R802.5',
            })
          }
        }
      }

      const joistLowInsetZ =
        slope > 1e-4 ? Math.max(0.04, (minRoofYForJoist - yLowWall) / slope) : 0.04
      const shedJoistZMin = zHigh + 0.04
      const shedJoistZMax = zLowWall - joistLowInsetZ

      const shedJoistXs: number[] = []
      for (let rx = xStart; rx < xEnd - 0.04; rx += OC) {
        shedJoistXs.push(rx)
      }
      if (shedJoistXs.length === 0 || xEnd - shedJoistXs[shedJoistXs.length - 1]! > 0.04) {
        shedJoistXs.push(xEnd)
      }

      // Unified IRC R802.9 headed ceiling-joist framing for shed roofs (horizontal + vertical ducts & plenums)
      if (shedJoistZMax > shedJoistZMin + 0.15) {
        interface ShedCeilingOpening {
          minX: number
          maxX: number
          minZ: number
          maxZ: number
        }
        const shedOpenings: ShedCeilingOpening[] = []
        const sBandLo = shedJoistCenterY - shedJoistDepthM / 2 - 0.03
        const sBandHi = shedJoistCenterY + shedJoistDepthM / 2 + 0.03
        const absCos = Math.abs(cosR)
        const absSin = Math.abs(sinR)

        for (const hs of hvacGeometry.segments) {
          if (hs.aabb.maxY < sBandLo || hs.aabb.minY > sBandHi) continue
          const la = shedWorldToLocal(hs.start)
          const lb = shedWorldToLocal(hs.end)
          const wHalfX = (hs.aabb.maxX - hs.aabb.minX - Math.abs(hs.end[0] - hs.start[0])) * 0.5
          const wHalfZ = (hs.aabb.maxZ - hs.aabb.minZ - Math.abs(hs.end[2] - hs.start[2])) * 0.5
          const localPadX = Math.max(0.02, wHalfX * absCos + wHalfZ * absSin)
          const localPadZ = Math.max(0.02, wHalfX * absSin + wHalfZ * absCos)
          const lMinX = Math.min(la[0], lb[0]) - localPadX
          const lMaxX = Math.max(la[0], lb[0]) + localPadX
          const lMinZ = Math.min(la[2], lb[2]) - localPadZ
          const lMaxZ = Math.max(la[2], lb[2]) + localPadZ
          if (lMaxX < xStart - 0.1 || lMinX > xEnd + 0.1 || lMaxZ < shedJoistZMin || lMinZ > shedJoistZMax) {
            continue
          }
          const dy = Math.abs(lb[1] - la[1])
          const dHoriz = Math.hypot(lb[0] - la[0], lb[2] - la[2])
          if (hs.kind !== 'plenum' && dy >= 0.08) {
            const halfLocalX =
              dHoriz < 1e-4
                ? localPadX
                : Math.max(0.02, hs.shape === 'rectangular' ? Math.hypot(hs.halfWidthM, hs.halfHeightM) : hs.halfWidthM)
            const halfLocalZ =
              dHoriz < 1e-4
                ? localPadZ
                : Math.max(0.02, hs.shape === 'rectangular' ? Math.hypot(hs.halfWidthM, hs.halfHeightM) : hs.halfWidthM)
            const uy = lb[1] - la[1]
            const tLo = Math.max(0, Math.min(1, (sBandLo - hs.halfHeightM - la[1]) / uy))
            const tHi = Math.max(0, Math.min(1, (sBandHi + hs.halfHeightM - la[1]) / uy))
            const x0 = la[0] + (lb[0] - la[0]) * tLo
            const x1 = la[0] + (lb[0] - la[0]) * tHi
            const z0 = la[2] + (lb[2] - la[2]) * tLo
            const z1 = la[2] + (lb[2] - la[2]) * tHi
            shedOpenings.push({
              minX: Math.min(x0, x1) - halfLocalX,
              maxX: Math.max(x0, x1) + halfLocalX,
              minZ: Math.min(z0, z1) - halfLocalZ,
              maxZ: Math.max(z0, z1) + halfLocalZ,
            })
          } else {
            shedOpenings.push({ minX: lMinX, maxX: lMaxX, minZ: lMinZ, maxZ: lMaxZ })
          }
        }

        let mergedShedOp = true
        while (mergedShedOp && shedOpenings.length > 1) {
          mergedShedOp = false
          outerShedMerge: for (let i = 0; i < shedOpenings.length; i++) {
            const a = shedOpenings[i]!
            for (let j = i + 1; j < shedOpenings.length; j++) {
              const b = shedOpenings[j]!
              if (
                a.minX - (OC + 0.10) <= b.maxX &&
                a.maxX + (OC + 0.10) >= b.minX &&
                a.minZ - 0.24 <= b.maxZ &&
                a.maxZ + 0.24 >= b.minZ
              ) {
                a.minX = Math.min(a.minX, b.minX)
                a.maxX = Math.max(a.maxX, b.maxX)
                a.minZ = Math.min(a.minZ, b.minZ)
                a.maxZ = Math.max(a.maxZ, b.maxZ)
                shedOpenings.splice(j, 1)
                mergedShedOp = true
                break outerShedMerge
              }
            }
          }
        }

        interface ShedJoistInterval {
          readonly zA: number
          readonly zB: number
          readonly cutMinHvac: boolean
          readonly cutMaxHvac: boolean
        }
        const shedPreparedJoists: Array<ShedJoistInterval[]> = []
        const shedUncutTrimmer: boolean[] = []

        for (let jIdx = 0; jIdx < shedJoistXs.length; jIdx++) {
          const cx = shedJoistXs[jIdx]!
          const wFullA = rotPt([cx, shedJoistCenterY, shedJoistZMin])
          const wFullB = rotPt([cx, shedJoistCenterY, shedJoistZMax])
          const vaultSpans: Array<{ zA: number; zB: number }> = []
          for (const [va, vb] of clipWorldSegOutsideVaults(wFullA, wFullB, shedVaults, 0.25)) {
            const la = shedWorldToLocal(va)
            const lb = shedWorldToLocal(vb)
            const z0 = Math.min(la[2], lb[2])
            const z1 = Math.max(la[2], lb[2])
            if (z1 - z0 >= 0.15) vaultSpans.push({ zA: z0, zB: z1 })
          }

          const hitOps = shedOpenings
            .filter((op) => cx >= op.minX - 0.045 && cx <= op.maxX + 0.045)
            .sort((a, b) => a.minZ - b.minZ)
          const mergedCuts: Array<{ cutA: number; cutB: number }> = []
          for (const op of hitOps) {
            const cutA = op.minZ - 0.08
            const cutB = op.maxZ + 0.08
            const last = mergedCuts[mergedCuts.length - 1]
            if (last && cutA <= last.cutB + 0.02) {
              if (cutB > last.cutB) last.cutB = cutB
            } else {
              mergedCuts.push({ cutA, cutB })
            }
          }

          const ivs: ShedJoistInterval[] = []
          let hadCut = false
          for (const vs of vaultSpans) {
            let curStart = vs.zA
            let startHvac = false
            for (const mc of mergedCuts) {
              if (mc.cutB <= curStart || mc.cutA >= vs.zB) continue
              hadCut = true
              if (mc.cutA - curStart >= 0.15) {
                ivs.push({ zA: curStart, zB: mc.cutA, cutMinHvac: startHvac, cutMaxHvac: true })
              }
              curStart = Math.max(curStart, mc.cutB)
              startHvac = true
            }
            if (vs.zB - curStart >= 0.15) {
              ivs.push({ zA: curStart, zB: vs.zB, cutMinHvac: startHvac, cutMaxHvac: false })
            }
          }
          shedPreparedJoists.push(ivs)
          shedUncutTrimmer.push(!hadCut && ivs.length > 0)
        }

        const shedTrimmerCanCarryZ = (jIndex: number, zTarget: number): boolean =>
          Boolean(
            shedUncutTrimmer[jIndex] &&
              shedPreparedJoists[jIndex]!.some((iv) => zTarget >= iv.zA - 0.05 && zTarget <= iv.zB + 0.05),
          )

        interface ShedPlannedHeader {
          readonly endLocalZ: number
          readonly hdrXMin: number
          readonly hdrXMax: number
          readonly leftTrimmerIdx: number | null
          readonly rightTrimmerIdx: number | null
          readonly tailRefs: Array<{ jIdx: number; cx: number }>
        }
        const shedPlannedHeaders = new Map<string, ShedPlannedHeader>()
        const shedTrimmerTailCount = new Map<number, number>()

        for (let jIdx = 0; jIdx < shedJoistXs.length; jIdx++) {
          const cx = shedJoistXs[jIdx]!
          for (const iv of shedPreparedJoists[jIdx]!) {
            for (const [endLocalZ, isCut] of [
              [iv.zB, iv.cutMaxHvac],
              [iv.zA, iv.cutMinHvac],
            ] as const) {
              if (!isCut) continue
              let li = jIdx - 1
              while (li >= 0 && !shedTrimmerCanCarryZ(li, endLocalZ)) li--
              let ri = jIdx + 1
              while (ri < shedJoistXs.length && !shedTrimmerCanCarryZ(ri, endLocalZ)) ri++
              const hdrXMin = li >= 0 ? shedJoistXs[li]! : xStart
              const hdrXMax = ri < shedJoistXs.length ? shedJoistXs[ri]! : xEnd
              if (hdrXMax - hdrXMin < 0.18) continue
              const hdrKey = `${Math.round(endLocalZ * 1000)}:${Math.round(hdrXMin * 1000)}:${Math.round(hdrXMax * 1000)}`
              let plan = shedPlannedHeaders.get(hdrKey)
              if (!plan) {
                plan = {
                  endLocalZ,
                  hdrXMin,
                  hdrXMax,
                  leftTrimmerIdx: li >= 0 ? li : null,
                  rightTrimmerIdx: ri < shedJoistXs.length ? ri : null,
                  tailRefs: [],
                }
                shedPlannedHeaders.set(hdrKey, plan)
              }
              plan.tailRefs.push({ jIdx, cx })
            }
          }
        }

        for (const plan of shedPlannedHeaders.values()) {
          if (plan.leftTrimmerIdx !== null) {
            shedTrimmerTailCount.set(
              plan.leftTrimmerIdx,
              (shedTrimmerTailCount.get(plan.leftTrimmerIdx) ?? 0) + plan.tailRefs.length,
            )
          }
          if (plan.rightTrimmerIdx !== null) {
            shedTrimmerTailCount.set(
              plan.rightTrimmerIdx,
              (shedTrimmerTailCount.get(plan.rightTrimmerIdx) ?? 0) + plan.tailRefs.length,
            )
          }
        }

        const shedTrimmerIds = new Map<number, string[]>()
        const shedTailIds = new Map<string, string>()

        for (let jIdx = 0; jIdx < shedJoistXs.length; jIdx++) {
          const cx = shedJoistXs[jIdx]!
          const isDoubled = (shedTrimmerTailCount.get(jIdx) ?? 0) >= 2
          for (const iv of shedPreparedJoists[jIdx]!) {
            const tailId = addSegMember({
              role: 'ceiling-joist',
              system: 'standard-roof',
              visualBucket: 'plate-joist-brace',
              materialClass: 'syp-2x8',
              nominalSize: isDoubled ? '(2) 2x6' : '2x6',
              start: rotPt([cx, shedJoistCenterY, iv.zA]),
              end: rotPt([cx, shedJoistCenterY, iv.zB]),
              widthM: isDoubled ? 0.076 : 0.038,
              depthM: shedJoistDepthM,
              sourceNodeId: segId,
              codeRef: isDoubled ? 'IRC R802.9' : 'IRC R802.5.1',
            })
            if (!tailId) continue
            if (shedUncutTrimmer[jIdx]) {
              const list = shedTrimmerIds.get(jIdx) ?? []
              list.push(tailId)
              shedTrimmerIds.set(jIdx, list)
            }
            if (iv.cutMaxHvac) shedTailIds.set(`${jIdx}:${Math.round(iv.zB * 1000)}`, tailId)
            if (iv.cutMinHvac) shedTailIds.set(`${jIdx}:${Math.round(iv.zA * 1000)}`, tailId)
          }
        }

        for (const plan of shedPlannedHeaders.values()) {
          const wHdrA = rotPt([plan.hdrXMin, shedJoistCenterY, plan.endLocalZ])
          const wHdrB = rotPt([plan.hdrXMax, shedJoistCenterY, plan.endLocalZ])
          if (!shedVaults.every((v) => !measureSegmentVaultIntrusion(wHdrA, wHdrB, v, shedJoistDepthM).intrudes)) {
            continue
          }
          const hdrId = addSegMember({
            role: 'ceiling-joist',
            system: 'standard-roof',
            visualBucket: 'header-beam',
            materialClass: 'syp-2x8',
            nominalSize: '(2) 2x6',
            start: wHdrA,
            end: wHdrB,
            widthM: 0.076,
            depthM: shedJoistDepthM,
            sourceNodeId: segId,
            codeRef: 'IRC R802.9',
          })
          if (!hdrId) continue
          for (const tIdx of [plan.leftTrimmerIdx, plan.rightTrimmerIdx]) {
            if (tIdx === null) continue
            for (const trimmerId of shedTrimmerIds.get(tIdx) ?? []) {
              addEdge('BEARS_ON', hdrId, trimmerId)
            }
          }
          for (const tr of plan.tailRefs) {
            const tailId = shedTailIds.get(`${tr.jIdx}:${Math.round(plan.endLocalZ * 1000)}`)
            if (!tailId) continue
            addEdge('BEARS_ON', tailId, hdrId)
            const hangerPos = rotPt([tr.cx, shedJoistCenterY, plan.endLocalZ])
            if (shedVaults.every((v) => !measureSegmentVaultIntrusion(hangerPos, hangerPos, v, shedJoistDepthM).intrudes)) {
              addHardware({
                sku: 'LUS210',
                kind: 'joist-hanger',
                position: hangerPos,
                attachedMemberIds: [tailId, hdrId],
                sourceNodeId: segId,
                codeRef: 'IRC R802.9 / ESR-1781',
              })
            }
          }
        }
      }

      let idx = 0
      for (const cx of shedJoistXs) {
        pushRoofSeg(
          'common-rafter',
          'standard-roof',
          'stud-rafter',
          'syp-2x8',
          '2x6',
          [cx, yHigh - shedRafterDropY, zHigh],
          [cx, yLowEave + eaveTrimZ * slope - shedRafterDropY, zLowEave - eaveTrimZ],
          0.038,
          shedRafterDepthM,
        )
        for (const [heelZ, purlinBottomY] of raisedHeelLines) {
          const studBottomY = heelBaseY + 0.038
          if (purlinBottomY - studBottomY < 0.03) continue
          const localA: FramingVec3 = [cx, studBottomY, heelZ]
          const localB: FramingVec3 = [cx, purlinBottomY, heelZ]
          if (!isShedSegClear(localA, localB, 0.089)) continue
          for (const [sa, sb] of clipSegmentOutsideHvac(
            rotPt(localA),
            rotPt(localB),
            hvacGeometry,
            0.019,
            0.045,
            0.03,
          )) {
            addSegMember({
              role: 'wall-cripple',
              system: 'standard-roof',
              visualBucket: 'stud-rafter',
              materialClass: 'spf-2x4',
              nominalSize: '2x4',
              start: sa,
              end: sb,
              widthM: 0.038,
              depthM: 0.089,
              sourceNodeId: segId,
            })
          }
        }
        if (!meta.openSides && idx % 3 === 0 && cx > xStart + 0.25 && cx < xEnd - 0.25) {
          pushSecondaryBraceHvacClear(
            'truss-web',
            'standard-roof',
            'plate-joist-brace',
            'spf-2x4',
            '2x4',
            [cx, yBase + 0.12, zMid],
            [cx, yHigh - 0.14, zHigh],
            0.038,
            0.089,
            isShedSegClear,
          )
        }
        idx++
      }

      if (!meta.openSides) {
        const shedRakeDepthM = 0.089
        const shedSlopeHyp = Math.hypot(1, slope)
        const shedRakeDropY = Math.max(shedRafterDropY, (shedRakeDepthM / 2) * shedSlopeHyp + 0.015)
        const shedRakeUnderDropY = shedRakeDropY + (shedRakeDepthM / 2) * shedSlopeHyp
        const shedPlateDepthM = 0.038
        const shedStudBaseY = yBase + 0.08 + shedPlateDepthM

        for (const gx of [xStart, xEnd]) {
          const topYAtShedZ = (gz: number): number => {
            const frac = d > 1e-4 ? Math.max(0, Math.min(1, (zLowWall - gz) / d)) : 0
            return yLowWall + rise * frac - shedRakeUnderDropY
          }

          // Sloped shed gable-end rake top plate (strictly below roof sheathing plane)
          if (zLowWall - zHigh > 0.20) {
            pushRoofSeg(
              'wall-top-plate',
              'standard-roof',
              'plate-joist-brace',
              'spf-2x4',
              '2x4',
              [gx, yHigh - shedRakeDropY, zHigh],
              [gx, yLowWall - shedRakeDropY, zLowWall],
              0.038,
              shedRakeDepthM,
              undefined,
              'IRC R802.4',
            )
            // Only emit shed gable bottom plate across Z spans where roof underside clears the plate top
            const minRiseForPlate = Math.max(0, shedStudBaseY + 0.04 - (yLowWall - shedRakeUnderDropY))
            const zPlateLowBound =
              rise > 1e-4 ? Math.min(zLowWall - 0.06, zLowWall - (minRiseForPlate / rise) * d) : zHigh
            if (zPlateLowBound - (zHigh + 0.06) >= 0.16) {
              const wPa = rotPt([gx, yBase + 0.08 + shedPlateDepthM / 2, zHigh + 0.06])
              const wPb = rotPt([gx, yBase + 0.08 + shedPlateDepthM / 2, zPlateLowBound])
              for (const [va, vb] of clipWorldSegOutsideVaults(wPa, wPb, shedVaults, 0.25)) {
                for (const [ca, cb] of clipSegmentOutsideHvac(va, vb, hvacGeometry, shedPlateDepthM / 2, 0.045, 0.08)) {
                  addSegMember({
                    role: 'wall-bottom-plate',
                    system: 'standard-roof',
                    visualBucket: 'plate-joist-brace',
                    materialClass: 'spf-2x4',
                    nominalSize: '2x4',
                    start: ca,
                    end: cb,
                    widthM: 0.089,
                    depthM: shedPlateDepthM,
                    sourceNodeId: segId,
                    codeRef: 'IRC R602.3',
                  })
                }
              }
            }
          }

          const shedStuds: Array<{ u: number; baseY: number; topY: number }> = []
          for (let frac = 0.15; frac <= 0.85; frac += 0.18) {
            const gz = zLowWall + (zHigh - zLowWall) * frac
            const topY = topYAtShedZ(gz)
            if (topY > shedStudBaseY + 0.08) {
              shedStuds.push({ u: gz, baseY: shedStudBaseY, topY })
            }
          }
          if (shedStuds.length > 0) {
            emitFramedGableWallStuds({
              sourceNodeId: segId,
              system: 'standard-roof',
              materialClass: 'spf-2x4',
              nominalSize: '2x4',
              studWidthM: 0.038,
              studDepthM: 0.089,
              wallPtToWorld: (u, y) => rotPt([gx, y, u]),
              uMinBound: zHigh + 0.08,
              uMaxBound: zLowWall - 0.08,
              baseYAtU: () => shedStudBaseY,
              topYAtU: topYAtShedZ,
              studs: shedStuds,
            })
          }
        }
      }
      continue
    }

    if (seg.roofType === 'flat') {
      // --- FLAT ROOF FRAMING (Supports arbitrary seg.rotation!) ---
      const xMin = px - w / 2 + 0.04
      const xMax = px + w / 2 - 0.04
      const zMin = pz - d / 2 + 0.04
      const zMax = pz + d / 2 - 0.04
      if (xMax - xMin < 0.25 || zMax - zMin < 0.25) continue

      const flatJoistDepthM = 0.235
      const flatRimWidthM = 0.038
      const flatY = yBase + Math.max(0.14, wallH) - 0.12

      const flatCorners = [
        rotPt([xMin, yBase, zMin]),
        rotPt([xMax, yBase, zMin]),
        rotPt([xMin, yBase, zMax]),
        rotPt([xMax, yBase, zMax]),
      ]
      let fMinX = Infinity
      let fMaxX = -Infinity
      let fMinZ = Infinity
      let fMaxZ = -Infinity
      for (const fc of flatCorners) {
        if (fc[0] < fMinX) fMinX = fc[0]
        if (fc[0] > fMaxX) fMaxX = fc[0]
        if (fc[2] < fMinZ) fMinZ = fc[2]
        if (fc[2] > fMaxZ) fMaxZ = fc[2]
      }
      const flatVaults = findOverlappingVaults(fMinX, fMaxX, fMinZ, fMaxZ)

      const ptToRimSegDist3 = (p: FramingVec3, a: FramingVec3, b: FramingVec3): number => {
        const vx = b[0] - a[0]
        const vy = b[1] - a[1]
        const vz = b[2] - a[2]
        const len2 = vx * vx + vy * vy + vz * vz
        if (len2 < 1e-10) return Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2])
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy + (p[2] - a[2]) * vz) / len2))
        return Math.hypot(p[0] - (a[0] + vx * t), p[1] - (a[1] + vy * t), p[2] - (a[2] + vz * t))
      }

      type FlatRimSeg = { id: string; start: FramingVec3; end: FramingVec3 }
      const emitFlatRim = (la: FramingVec3, lb: FramingVec3): FlatRimSeg[] => {
        const segs: FlatRimSeg[] = []
        const wa = rotPt(la)
        const wb = rotPt(lb)
        for (const [va, vb] of clipWorldSegOutsideVaults(wa, wb, flatVaults, flatJoistDepthM)) {
          for (const [ha, hb] of clipSegmentOutsideHvac(va, vb, hvacGeometry, flatJoistDepthM / 2, 0.02, 0.08)) {
            const rid = addSegMember({
              role: 'rim-joist',
              system: 'standard-roof',
              visualBucket: 'plate-joist-brace',
              materialClass: 'syp-2x10',
              nominalSize: '2x10',
              start: ha,
              end: hb,
              widthM: flatRimWidthM,
              depthM: flatJoistDepthM,
              sourceNodeId: segId,
              codeRef: 'IRC R802.2',
            })
            if (rid) segs.push({ id: rid, start: ha, end: hb })
          }
        }
        return segs
      }

      const wireFlatJoistBearing = (jid: string, ha: FramingVec3, hb: FramingVec3, rims: FlatRimSeg[]): void => {
        for (const rim of rims) {
          if (ptToRimSegDist3(ha, rim.start, rim.end) <= 0.10 || ptToRimSegDist3(hb, rim.start, rim.end) <= 0.10) {
            addEdge('BEARS_ON', jid, rim.id)
          }
        }
      }

      const northRimSegs = emitFlatRim([xMin, flatY, zMin], [xMax, flatY, zMin])
      const southRimSegs = emitFlatRim([xMin, flatY, zMax], [xMax, flatY, zMax])
      const westRimSegs = emitFlatRim([xMin, flatY, zMin + flatRimWidthM], [xMin, flatY, zMax - flatRimWidthM])
      const eastRimSegs = emitFlatRim([xMax, flatY, zMin + flatRimWidthM], [xMax, flatY, zMax - flatRimWidthM])

      const spanAlongZ = d <= w
      const joistStep = OC
      if (spanAlongZ) {
        for (let jx = xMin + joistStep; jx < xMax - 0.08; jx += joistStep) {
          const wa = rotPt([jx, flatY, zMin + flatRimWidthM])
          const wb = rotPt([jx, flatY, zMax - flatRimWidthM])
          for (const [va, vb] of clipWorldSegOutsideVaults(wa, wb, flatVaults, flatJoistDepthM)) {
            for (const [ha, hb] of clipSegmentOutsideHvac(va, vb, hvacGeometry, flatJoistDepthM / 2, 0.02, 0.08)) {
              const jid = addSegMember({
                role: 'ceiling-joist',
                system: 'standard-roof',
                visualBucket: 'stud-rafter',
                materialClass: 'syp-2x10',
                nominalSize: '2x10',
                start: ha,
                end: hb,
                widthM: 0.038,
                depthM: flatJoistDepthM,
                sourceNodeId: segId,
                codeRef: 'IRC R802.2',
              })
              if (jid) {
                wireFlatJoistBearing(jid, ha, hb, northRimSegs)
                wireFlatJoistBearing(jid, ha, hb, southRimSegs)
              }
            }
          }
        }
        const zMidFlat = (zMin + zMax) / 2
        const bWa = rotPt([xMin + flatRimWidthM, flatY, zMidFlat])
        const bWb = rotPt([xMax - flatRimWidthM, flatY, zMidFlat])
        for (const [va, vb] of clipWorldSegOutsideVaults(bWa, bWb, flatVaults, flatJoistDepthM)) {
          for (const [ha, hb] of clipSegmentOutsideHvac(va, vb, hvacGeometry, flatJoistDepthM / 2, 0.02, 0.08)) {
            addSegMember({
              role: 'lateral-strongback',
              system: 'standard-roof',
              visualBucket: 'plate-joist-brace',
              materialClass: 'syp-2x10',
              nominalSize: '2x10',
              start: ha,
              end: hb,
              widthM: 0.038,
              depthM: flatJoistDepthM,
              sourceNodeId: segId,
              codeRef: 'IRC R802.8',
            })
          }
        }
      } else {
        for (let jz = zMin + joistStep; jz < zMax - 0.08; jz += joistStep) {
          const wa = rotPt([xMin + flatRimWidthM, flatY, jz])
          const wb = rotPt([xMax - flatRimWidthM, flatY, jz])
          for (const [va, vb] of clipWorldSegOutsideVaults(wa, wb, flatVaults, flatJoistDepthM)) {
            for (const [ha, hb] of clipSegmentOutsideHvac(va, vb, hvacGeometry, flatJoistDepthM / 2, 0.02, 0.08)) {
              const jid = addSegMember({
                role: 'ceiling-joist',
                system: 'standard-roof',
                visualBucket: 'stud-rafter',
                materialClass: 'syp-2x10',
                nominalSize: '2x10',
                start: ha,
                end: hb,
                widthM: 0.038,
                depthM: flatJoistDepthM,
                sourceNodeId: segId,
                codeRef: 'IRC R802.2',
              })
              if (jid) {
                wireFlatJoistBearing(jid, ha, hb, westRimSegs)
                wireFlatJoistBearing(jid, ha, hb, eastRimSegs)
              }
            }
          }
        }
        const xMidFlat = (xMin + xMax) / 2
        const bWa = rotPt([xMidFlat, flatY, zMin + flatRimWidthM])
        const bWb = rotPt([xMidFlat, flatY, zMax - flatRimWidthM])
        for (const [va, vb] of clipWorldSegOutsideVaults(bWa, bWb, flatVaults, flatJoistDepthM)) {
          for (const [ha, hb] of clipSegmentOutsideHvac(va, vb, hvacGeometry, flatJoistDepthM / 2, 0.02, 0.08)) {
            addSegMember({
              role: 'lateral-strongback',
              system: 'standard-roof',
              visualBucket: 'plate-joist-brace',
              materialClass: 'syp-2x10',
              nominalSize: '2x10',
              start: ha,
              end: hb,
              widthM: 0.038,
              depthM: flatJoistDepthM,
              sourceNodeId: segId,
              codeRef: 'IRC R802.8',
            })
          }
        }
      }
    }
  }

  // =========================================================================
  // 4. VAULTED CATHEDRAL CEILING DEDICATED FRAMING & UPPER ENCLOSURE
  //    (Cascades 100% from every `ceiling` node with `metadata.vaulted === true`!)
  // =========================================================================
  for (const vault of vaults) {
    const y0 = vault.levelY
    const yBase = y0 + vault.baseWallHeightM
    const yPlate = y0 + vault.plateHeightM
    const ySpring = y0 + vault.interiorSpringlineM
    const ySeat = yPlate + 0.072
    const coveredZs = coveredVaultCollarZs.get(vault.nodeId) ?? []
    const crossRanges = coveredVaultRafterRanges.get(vault.nodeId) ?? []

    // Pre-scan axis-aligned cross-gable valleys overlapping this vault so lower valley-to-spandrel
    // cathedral tail rafters can terminate cleanly on the valley rafter inside the roof envelope.
    type VaultCrossValleyEnv = {
      ridgeX: number
      crossHalfSpan: number
      crossSlope: number
      crossEffPeakY: number
      crossRafterDropY: number
      hostRidgeZ: number
      hostPeakY: number
      hostSlope: number
      hostRafterDropY: number
      projSign: number
      zPeakHit: number
      zFront: number
      westValleyId: string | null
      eastValleyId: string | null
    }
    const crossValleyEnvs: VaultCrossValleyEnv[] = []
    for (const rSeg of roofSegs) {
      if (rSeg.roofType !== 'gable') continue
      const rPose = resolveRoofSegWorldPose(rSeg)
      // Cross-gables running along Z have rotation ~ ±PI/2 (|sinR| > 0.9)
      if (Math.abs(Math.sin(rPose.rot)) < 0.9) continue
      const rW = Math.max(0.2, finiteOr(rSeg.width, 4))
      const rD = Math.max(0.2, finiteOr(rSeg.depth, 8))
      const crossHalfSpan = rD / 2
      if (
        Math.min(rPose.px + crossHalfSpan, vault.spanMax) -
          Math.max(rPose.px - crossHalfSpan, vault.spanMin) <=
        0.25
      ) {
        continue
      }
      const crossSlope = Math.max(0.01, Math.tan((Math.max(0.5, Math.min(80, finiteOr(rSeg.pitch, 45))) * Math.PI) / 180))
      const crossWallH = Math.max(0, finiteOr(rSeg.wallHeight, 0.02))
      const crossBasePeakY = rPose.yBase + crossWallH + crossHalfSpan * crossSlope
      const crossRafterDropY = (0.184 / 2) * Math.hypot(1, crossSlope) + 0.01

      // Match host gable (running along X, |cosR| > 0.9) overlapping the same vault
      let hostPoseZ = vault.runMin
      let hostPeakY = crossBasePeakY + 0.3
      let hostSlope = 7 / 12
      for (const hSeg of roofSegs) {
        if (hSeg.id === rSeg.id || hSeg.roofType !== 'gable') continue
        const hPose = resolveRoofSegWorldPose(hSeg)
        if (Math.abs(Math.cos(hPose.rot)) < 0.9) continue
        const hW = Math.max(0.2, finiteOr(hSeg.width, 4))
        const hD = Math.max(0.2, finiteOr(hSeg.depth, 8))
        if (
          Math.min(hPose.px + hW / 2, vault.spanMax) - Math.max(hPose.px - hW / 2, vault.spanMin) > 0.25 &&
          Math.min(hPose.pz + hD / 2, vault.runMax) - Math.max(hPose.pz - hD / 2, vault.runMin) > 0.25
        ) {
          hostPoseZ = hPose.pz
          hostSlope = Math.max(0.01, Math.tan((Math.max(0.5, Math.min(80, finiteOr(hSeg.pitch, 30.25))) * Math.PI) / 180))
          hostPeakY = hPose.yBase + Math.max(0, finiteOr(hSeg.wallHeight, 0.02)) + (hD / 2) * hostSlope
          break
        }
      }
      const hostRafterDropY = (0.184 / 2) * Math.hypot(1, hostSlope) + 0.01
      const projSign = rPose.pz >= hostPoseZ ? 1 : -1

      // Recover exact crossEffPeakY (including any vaultRafterLiftM) and valley member IDs from emitted valley rafters
      const segValleys = members.filter(
        (m) => m.sourceNodeId === String(rSeg.id) && m.role === 'valley-rafter' && m.start && m.end,
      )
      if (segValleys.length === 0) continue
      let westValleyId: string | null = null
      let eastValleyId: string | null = null
      let zPeakHit = hostPoseZ + projSign * Math.max(0.02, (hostPeakY - crossBasePeakY) / hostSlope)
      let crossEffPeakY = crossBasePeakY
      let bestHighY = -Infinity
      for (const vm of segValleys) {
        const s = vm.start!
        const e = vm.end!
        const midX = (s[0] + e[0]) / 2
        if (midX < rPose.px) westValleyId = vm.id
        else eastValleyId = vm.id
        const highPt = s[1] >= e[1] ? s : e
        if (highPt[1] > bestHighY) {
          bestHighY = highPt[1]
          zPeakHit = highPt[2]
          // Host roof plane at zPeakHit gives exact sheathing intersection peak
          const derivedPeak = hostPeakY - Math.abs(zPeakHit - hostPoseZ) * hostSlope
          if (Math.abs(derivedPeak - crossBasePeakY) < 0.35) {
            crossEffPeakY = derivedPeak
          }
        }
      }
      const zFront = rPose.pz + projSign * (rW / 2)
      crossValleyEnvs.push({
        ridgeX: rPose.px,
        crossHalfSpan,
        crossSlope,
        crossEffPeakY,
        crossRafterDropY,
        hostRidgeZ: hostPoseZ,
        hostPeakY,
        hostSlope,
        hostRafterDropY,
        projSign,
        zPeakHit,
        zFront,
        westValleyId,
        eastValleyId,
      })
    }

    // 4B (emitted before 4A so 4A cathedral rafters can wire BEARS_ON directly to the spandrel double top plates):
    // West & East Clerestory Spandrel Walls (from 9'-0" base wall plate up to 10'-5.5" vaulted springline plate!)
    let westSpandrelTopPlateId: string | null = null
    let eastSpandrelTopPlateId: string | null = null
    if (yPlate - yBase > 0.06) {
      const spandrelH = yPlate - yBase
      const studH = Math.max(0.08, spandrelH - 0.114)
      for (const [sideIdx, sx] of ([vault.spanMin, vault.spanMax] as const).entries()) {
        // Bottom transition plate + double top plate at vaulted springline
        addSegMember({
          role: 'vault-spandrel-plate',
          system: 'vault-framing',
          visualBucket: 'plate-joist-brace',
          materialClass: 'spf-2x4',
          nominalSize: '2x4',
          start: [sx, yBase + 0.019, vault.runMin],
          end: [sx, yBase + 0.019, vault.runMax],
          widthM: 0.089,
          depthM: 0.038,
          sourceNodeId: vault.nodeId,
          vaultId: vault.nodeId,
          codeRef: 'IRC R602.3.2',
        })
        const topPlateId = addSegMember({
          role: 'vault-spandrel-plate',
          system: 'vault-framing',
          visualBucket: 'plate-joist-brace',
          materialClass: 'spf-2x4',
          nominalSize: '(2) 2x4',
          start: [sx, yPlate - 0.038, vault.runMin],
          end: [sx, yPlate - 0.038, vault.runMax],
          widthM: 0.089,
          depthM: 0.076,
          sourceNodeId: vault.nodeId,
          vaultId: vault.nodeId,
          codeRef: 'IRC R602.3.2',
        })
        if (sideIdx === 0) westSpandrelTopPlateId = topPlateId
        else eastSpandrelTopPlateId = topPlateId

        for (let sz = vault.runMin + 0.06; sz <= vault.runMax - 0.04; sz += OC) {
          addSegMember({
            role: 'vault-spandrel-stud',
            system: 'vault-framing',
            visualBucket: 'stud-rafter',
            materialClass: 'spf-2x4',
            nominalSize: '2x4',
            start: [sx, yBase + 0.038, sz],
            end: [sx, yBase + 0.038 + studH, sz],
            widthM: 0.038,
            depthM: 0.089,
            sourceNodeId: vault.nodeId,
            vaultId: vault.nodeId,
            codeRef: 'IRC R602.3',
          })
        }
      }
    }

    // 4A. Cathedral Ceiling Rafters & Collar Ties @ 16" OC for every vault bay
    // (Eliminates the dead zone where cross-gable rafters do not yet reach ctY, and frames
    // lower valley-to-spandrel cathedral tail rafters outside the valley triangle!)
    for (let vz = vault.runMin + 0.16; vz <= vault.runMax - 0.12; vz += OC) {
      const band = getVaultFlatBandAtZ(vz, vault)
      const ctY = y0 + band.yPeakAtZ + 0.115
      const alreadyHasCollar = coveredZs.some((cz) => Math.abs(cz - vz) < OC * 0.55)
      const matchingRange = crossRanges.find((r) => vz >= r.zMin - 0.08 && vz <= r.zMax + 0.08)

      // Determine active cross-gable valley geometry at vz (if any) and verify whether
      // the cross-gable's upper cathedral rafters ACTUALLY descend down to ctY at this vz!
      const activeEnv = crossValleyEnvs.find((env) => {
        const zLo = Math.min(env.zPeakHit, env.zFront)
        const zHi = Math.max(env.zPeakHit, env.zFront)
        return vz >= zLo - 0.04 && vz <= zHi + 0.04
      })

      let crossReachesCtY = Boolean(matchingRange)
      let maxDxAtZ = Infinity
      if (activeEnv) {
        const distFromHit = Math.max(0, (vz - activeEnv.zPeakHit) * activeEnv.projSign)
        maxDxAtZ = Math.min(
          activeEnv.crossHalfSpan,
          (distFromHit * activeEnv.hostSlope) / Math.max(0.05, activeEnv.crossSlope),
        )
        const crossRafterMinYAtZ =
          activeEnv.crossEffPeakY - maxDxAtZ * activeEnv.crossSlope - activeEnv.crossRafterDropY
        if (!matchingRange || crossRafterMinYAtZ > ctY + 0.05) {
          crossReachesCtY = false
        }
      }

      let westRafId: string | null = null
      let eastRafId: string | null = null

      if (!crossReachesCtY) {
        // Full sloped 2x8 cathedral ceiling rafters bearing on West & East spandrel double top plates up to ctY!
        westRafId = addSegMember({
          role: 'cathedral-rafter',
          system: 'vault-framing',
          visualBucket: 'stud-rafter',
          materialClass: 'syp-2x8',
          nominalSize: '2x8',
          start: [vault.spanMin, ySeat, vz],
          end: [band.xLeft, ctY, vz],
          widthM: 0.038,
          depthM: 0.184,
          sourceNodeId: vault.nodeId,
          vaultId: vault.nodeId,
          codeRef: 'IRC R802.4',
        })
        if (westRafId && westSpandrelTopPlateId) {
          addEdge('BEARS_ON', westRafId, westSpandrelTopPlateId)
        }

        eastRafId = addSegMember({
          role: 'cathedral-rafter',
          system: 'vault-framing',
          visualBucket: 'stud-rafter',
          materialClass: 'syp-2x8',
          nominalSize: '2x8',
          start: [vault.spanMax, ySeat, vz],
          end: [band.xRight, ctY, vz],
          widthM: 0.038,
          depthM: 0.184,
          sourceNodeId: vault.nodeId,
          vaultId: vault.nodeId,
          codeRef: 'IRC R802.4',
        })
        if (eastRafId && eastSpandrelTopPlateId) {
          addEdge('BEARS_ON', eastRafId, eastSpandrelTopPlateId)
        }
      } else if (activeEnv) {
        // Cross-gable upper cathedral rafters cover [ridgeX - maxDxAtZ .. ridgeX + maxDxAtZ].
        // Emit lower valley-to-spandrel cathedral tail rafters outside the valley triangle,
        // clamped strictly inside the host/cross roof envelope and outside vault drywall!
        const valleyWestX = activeEnv.ridgeX - maxDxAtZ
        const valleyEastX = activeEnv.ridgeX + maxDxAtZ
        const hostRoofMaxCenterY =
          activeEnv.hostPeakY - Math.abs(vz - activeEnv.hostRidgeZ) * activeEnv.hostSlope - activeEnv.hostRafterDropY
        const crossValleyCenterY =
          activeEnv.crossEffPeakY - maxDxAtZ * activeEnv.crossSlope - activeEnv.crossRafterDropY

        const clampTailEndY = (vx: number): number => {
          const dryY = y0 + sampleVaultCeilingSurface(vx, vz, vault).heightM + 0.105
          const envMaxY = Math.min(hostRoofMaxCenterY, crossValleyCenterY + 0.02)
          return Math.min(envMaxY, Math.max(dryY, crossValleyCenterY))
        }

        if (valleyWestX > vault.spanMin + 0.18) {
          const endWestX = Math.min(band.xLeft, valleyWestX)
          if (endWestX > vault.spanMin + 0.18) {
            const valleyWestY = clampTailEndY(endWestX)
            const dryWestMid =
              y0 + sampleVaultCeilingSurface((vault.spanMin + endWestX) / 2, vz, vault).heightM + 0.095
            const midCenterY = (ySeat + valleyWestY) / 2
            if (valleyWestY > ySeat + 0.05 && midCenterY >= dryWestMid - 0.01) {
              const wTailId = addSegMember({
                role: 'cathedral-rafter',
                system: 'vault-framing',
                visualBucket: 'stud-rafter',
                materialClass: 'syp-2x8',
                nominalSize: '2x8',
                start: [vault.spanMin, ySeat, vz],
                end: [endWestX, valleyWestY, vz],
                widthM: 0.038,
                depthM: 0.184,
                sourceNodeId: vault.nodeId,
                vaultId: vault.nodeId,
                codeRef: 'IRC R802.4',
              })
              if (wTailId) {
                if (westSpandrelTopPlateId) addEdge('BEARS_ON', wTailId, westSpandrelTopPlateId)
                if (activeEnv.westValleyId) addEdge('BEARS_ON', wTailId, activeEnv.westValleyId)
              }
            }
          }
        }

        if (valleyEastX < vault.spanMax - 0.18) {
          const endEastX = Math.max(band.xRight, valleyEastX)
          if (endEastX < vault.spanMax - 0.18) {
            const valleyEastY = clampTailEndY(endEastX)
            const dryEastMid =
              y0 + sampleVaultCeilingSurface((vault.spanMax + endEastX) / 2, vz, vault).heightM + 0.095
            const midCenterY = (ySeat + valleyEastY) / 2
            if (valleyEastY > ySeat + 0.05 && midCenterY >= dryEastMid - 0.01) {
              const eTailId = addSegMember({
                role: 'cathedral-rafter',
                system: 'vault-framing',
                visualBucket: 'stud-rafter',
                materialClass: 'syp-2x8',
                nominalSize: '2x8',
                start: [vault.spanMax, ySeat, vz],
                end: [endEastX, valleyEastY, vz],
                widthM: 0.038,
                depthM: 0.184,
                sourceNodeId: vault.nodeId,
                vaultId: vault.nodeId,
                codeRef: 'IRC R802.4',
              })
              if (eTailId) {
                if (eastSpandrelTopPlateId) addEdge('BEARS_ON', eTailId, eastSpandrelTopPlateId)
                if (activeEnv.eastValleyId) addEdge('BEARS_ON', eTailId, activeEnv.eastValleyId)
              }
            }
          }
        }
      }

      // STRICT INVARIANT: NEVER emit a collar-tie or LSSU28 hanger unless BOTH westRafId AND eastRafId exist!
      if (westRafId && eastRafId && !alreadyHasCollar && band.xRight - band.xLeft > 0.25) {
        const ctId = addSegMember({
          role: 'collar-tie',
          system: 'vault-framing',
          visualBucket: 'plate-joist-brace',
          materialClass: 'syp-2x8',
          nominalSize: '2x8',
          start: [band.xLeft, ctY, vz],
          end: [band.xRight, ctY, vz],
          widthM: 0.038,
          depthM: 0.184,
          sourceNodeId: vault.nodeId,
          vaultId: vault.nodeId,
          codeRef: 'IRC R802.4.6',
        })
        if (ctId) {
          addEdge('RESISTS_THRUST', ctId, westRafId)
          addEdge('RESISTS_THRUST', ctId, eastRafId)
          addHardware({
            sku: 'LSSU28',
            kind: 'sloped-hanger',
            position: [band.xLeft, ctY, vz],
            attachedMemberIds: [ctId, westRafId],
            sourceNodeId: vault.nodeId,
            vaultId: vault.nodeId,
            codeRef: 'IRC R802.3.1 / ESR-1545',
          })
          addHardware({
            sku: 'LSSU28',
            kind: 'sloped-hanger',
            position: [band.xRight, ctY, vz],
            attachedMemberIds: [ctId, eastRafId],
            sourceNodeId: vault.nodeId,
            vaultId: vault.nodeId,
            codeRef: 'IRC R802.3.1 / ESR-1545',
          })
        }
      }
    }

    // 4C. North Vault Interior Gable Wall + 14'-0" Kitchen/Dining Archway LVL Beam (`northArchBeam`)
    let northArchBeamId: string | null = null
    let northArchBeamTopY = yBase
    if (vault.northArchBeam) {
      const ab = vault.northArchBeam
      const beamH = Math.max(0.24, ab.topYM - ab.bottomYM)
      const beamMidY = y0 + ab.bottomYM + beamH / 2
      northArchBeamTopY = y0 + ab.bottomYM + beamH
      northArchBeamId = addSegMember({
        role: 'vault-arch-beam',
        system: 'vault-framing',
        visualBucket: 'header-beam',
        materialClass: 'lvl',
        nominalSize: '(2) 1-3/4"x11-7/8" LVL',
        start: [ab.openMinX - 0.076, beamMidY, vault.runMin],
        end: [ab.openMaxX + 0.076, beamMidY, vault.runMin],
        widthM: 0.089,
        depthM: beamH,
        sourceNodeId: vault.nodeId,
        vaultId: vault.nodeId,
        codeRef: 'IRC R502.5 / ESR-1387',
      })
      for (const [edgeX, sign] of [
        [ab.openMinX, -1],
        [ab.openMaxX, 1],
      ] as const) {
        const jackId = addSegMember({
          role: 'wall-jack-stud',
          system: 'vault-framing',
          visualBucket: 'stud-rafter',
          materialClass: 'spf-2x4',
          nominalSize: '(2) 2x4 Jack',
          start: [edgeX + sign * 0.038, y0 + 0.038, vault.runMin],
          end: [edgeX + sign * 0.038, y0 + ab.bottomYM, vault.runMin],
          widthM: 0.076,
          depthM: 0.089,
          sourceNodeId: vault.nodeId,
          vaultId: vault.nodeId,
          codeRef: 'IRC R602.7',
        })
        if (northArchBeamId && jackId) addEdge('BEARS_ON', northArchBeamId, jackId)
      }
    }

    // North Clipped Vault Interior Gable Studs (from yBase or arch-beam top up to exact North clipped vault profile!)
    const northBand = getVaultFlatBandAtZ(vault.runMin, vault)
    const yNorthPeak = y0 + northBand.yPeakAtZ
    // Bottom plate along North vault boundary (split cleanly around tall northArchBeam when beam top > yBase!)
    const northBotPlateExcludes: Array<[number, number]> =
      vault.northArchBeam && northArchBeamTopY > yBase + 0.01
        ? [[vault.northArchBeam.openMinX - 0.076, vault.northArchBeam.openMaxX + 0.076]]
        : []
    for (const [pa, pb] of subtractIntervals1D(vault.spanMin + 0.04, vault.spanMax - 0.04, northBotPlateExcludes, 0.12)) {
      addSegMember({
        role: 'vault-spandrel-plate',
        system: 'vault-framing',
        visualBucket: 'plate-joist-brace',
        materialClass: 'spf-2x4',
        nominalSize: '2x4',
        start: [pa, yBase + 0.019, vault.runMin],
        end: [pb, yBase + 0.019, vault.runMin],
        widthM: 0.089,
        depthM: 0.038,
        sourceNodeId: vault.nodeId,
        vaultId: vault.nodeId,
      })
    }
    // Sloped North rake plates + clipped flat peak plate
    addSegMember({
      role: 'vault-spandrel-plate',
      system: 'vault-framing',
      visualBucket: 'plate-joist-brace',
      materialClass: 'spf-2x4',
      nominalSize: '2x4',
      start: [vault.spanMin + 0.04, ySpring, vault.runMin],
      end: [northBand.xLeft, yNorthPeak, vault.runMin],
      widthM: 0.089,
      depthM: 0.038,
      sourceNodeId: vault.nodeId,
      vaultId: vault.nodeId,
    })
    addSegMember({
      role: 'vault-spandrel-plate',
      system: 'vault-framing',
      visualBucket: 'plate-joist-brace',
      materialClass: 'spf-2x4',
      nominalSize: '2x4',
      start: [northBand.xLeft, yNorthPeak, vault.runMin],
      end: [northBand.xRight, yNorthPeak, vault.runMin],
      widthM: 0.089,
      depthM: 0.038,
      sourceNodeId: vault.nodeId,
      vaultId: vault.nodeId,
    })
    addSegMember({
      role: 'vault-spandrel-plate',
      system: 'vault-framing',
      visualBucket: 'plate-joist-brace',
      materialClass: 'spf-2x4',
      nominalSize: '2x4',
      start: [northBand.xRight, yNorthPeak, vault.runMin],
      end: [vault.spanMax - 0.04, ySpring, vault.runMin],
      widthM: 0.089,
      depthM: 0.038,
      sourceNodeId: vault.nodeId,
      vaultId: vault.nodeId,
    })
    for (let nx = vault.spanMin + 0.20; nx <= vault.spanMax - 0.16; nx += OC) {
      const overArch = Boolean(vault.northArchBeam && nx >= vault.northArchBeam.openMinX && nx <= vault.northArchBeam.openMaxX)
      const studBotY = overArch ? Math.max(yBase + 0.038, northArchBeamTopY) : yBase + 0.038
      const topY = y0 + sampleVaultCeilingSurface(nx, vault.runMin, vault).heightM - 0.02
      if (topY > studBotY + 0.08) {
        const gsId = addSegMember({
          role: 'vault-gable-stud',
          system: 'vault-framing',
          visualBucket: 'stud-rafter',
          materialClass: 'spf-2x4',
          nominalSize: '2x4',
          start: [nx, studBotY, vault.runMin],
          end: [nx, topY, vault.runMin],
          widthM: 0.038,
          depthM: 0.089,
          sourceNodeId: vault.nodeId,
          vaultId: vault.nodeId,
        })
        if (gsId && northArchBeamId && overArch) {
          addEdge('BEARS_ON', gsId, northArchBeamId)
        }
      }
    }

    // 4D. South Entry Vestibule Transfer Header (carries South cathedral gable & ridge post over vestibule bay!)
    if (vault.flatExtensionBounds) {
      const ext = vault.flatExtensionBounds
      const hdrId = addSegMember({
        role: 'vault-arch-beam',
        system: 'vault-framing',
        visualBucket: 'header-beam',
        materialClass: 'lvl',
        nominalSize: '(2) 1-3/4"x11-7/8" LVL',
        start: [ext.xMin - 0.076, yBase - 0.14, vault.runMax],
        end: [ext.xMax + 0.076, yBase - 0.14, vault.runMax],
        widthM: 0.089,
        depthM: 0.302,
        sourceNodeId: vault.nodeId,
        vaultId: vault.nodeId,
        codeRef: 'IRC R502.5 / R602.7',
      })
      if (hdrId) {
        // Connect any South ridge post bearing onto this vestibule transfer header
        for (const m of members) {
          if (m.role === 'vault-ridge-post' && m.vaultId === vault.nodeId) {
            addEdge('BEARS_ON', m.id, hdrId)
          }
        }
      }
    }
  }

  // =========================================================================
  // 4b. SPATIAL-GRAPH MULTI-ROOF 45/90-DEG VALLEY RAFTERS
  // =========================================================================
  const sgValleys = opts.spatialGraph?.valleySegments
  if (sgValleys && sgValleys.length > 0) {
    const ptDist3 = (a: FramingVec3, b: FramingVec3): number =>
      Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    const ptSegDist3 = (p: FramingVec3, a: FramingVec3, b: FramingVec3): number => {
      const abx = b[0] - a[0]
      const aby = b[1] - a[1]
      const abz = b[2] - a[2]
      const lenSq = abx * abx + aby * aby + abz * abz
      if (lenSq < 1e-8) return ptDist3(p, a)
      const t = Math.max(
        0,
        Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby + (p[2] - a[2]) * abz) / lenSq),
      )
      return Math.hypot(p[0] - (a[0] + t * abx), p[1] - (a[1] + t * aby), p[2] - (a[2] + t * abz))
    }

    const existingValleys = members.filter(
      (m) => m.role === 'valley-rafter' && m.geomKind === 'segment' && m.start && m.end,
    )
    const candidateRafters = members.filter(
      (m) =>
        (m.role === 'common-rafter' || m.role === 'jack-rafter') &&
        m.geomKind === 'segment' &&
        m.start &&
        m.end,
    )

    for (const val of sgValleys) {
      const { start, end } = val
      if (
        !Number.isFinite(start[0]) ||
        !Number.isFinite(start[1]) ||
        !Number.isFinite(start[2]) ||
        !Number.isFinite(end[0]) ||
        !Number.isFinite(end[1]) ||
        !Number.isFinite(end[2])
      ) {
        continue
      }
      const vStart: FramingVec3 = [start[0], start[1] - 0.12, start[2]]
      const vEnd: FramingVec3 = [end[0], end[1] - 0.12, end[2]]
      if (ptDist3(vStart, vEnd) < 0.35) continue
      // Only emit sloped diagonal valley rafters (skip horizontal pitch-break creases already carried by purlin beams!)
      if (Math.abs(vEnd[1] - vStart[1]) < 0.12) continue

      const vMid: FramingVec3 = [
        (vStart[0] + vEnd[0]) * 0.5,
        (vStart[1] + vEnd[1]) * 0.5,
        (vStart[2] + vEnd[2]) * 0.5,
      ]
      const vLen = ptDist3(vStart, vEnd)
      const isDuplicate = existingValleys.some((ev) => {
        const s = ev.start!
        const e = ev.end!
        const directMatch = ptDist3(s, vStart) <= 0.35 && ptDist3(e, vEnd) <= 0.35
        const reverseMatch = ptDist3(s, vEnd) <= 0.35 && ptDist3(e, vStart) <= 0.35
        const rawDirectMatch = ptDist3(s, start) <= 0.35 && ptDist3(e, end) <= 0.35
        const rawReverseMatch = ptDist3(s, end) <= 0.35 && ptDist3(e, start) <= 0.35
        const evLen = ptDist3(s, e)
        const absCosDir =
          vLen > 1e-6 && evLen > 1e-6
            ? Math.abs(
                ((vEnd[0] - vStart[0]) * (e[0] - s[0]) +
                  (vEnd[1] - vStart[1]) * (e[1] - s[1]) +
                  (vEnd[2] - vStart[2]) * (e[2] - s[2])) /
                  (vLen * evLen),
              )
            : 1
        const midMatch = absCosDir >= 0.85 && ptSegDist3(vMid, s, e) <= 0.55
        return directMatch || reverseMatch || rawDirectMatch || rawReverseMatch || midMatch
      })
      if (isDuplicate) continue

      const vMinX = Math.min(vStart[0], vEnd[0])
      const vMaxX = Math.max(vStart[0], vEnd[0])
      const vMinZ = Math.min(vStart[2], vEnd[2])
      const vMaxZ = Math.max(vStart[2], vEnd[2])
      const vVaults = findOverlappingVaults(vMinX, vMaxX, vMinZ, vMaxZ)
      const vDepthM = 0.235
      if (vVaults.some((v) => measureSegmentVaultIntrusion(vStart, vEnd, v, vDepthM).intrudes)) {
        continue
      }

      const valleySrcId = val.facetIdA ?? val.facetIdB ?? (roofSegs[0]?.id ? String(roofSegs[0].id) : 'spatial_valley')
      const vid = addSegMember({
        role: 'valley-rafter',
        system: 'standard-roof',
        visualBucket: 'header-beam',
        materialClass: 'syp-2x10',
        nominalSize: '(2) 2x10',
        start: vStart,
        end: vEnd,
        widthM: 0.076,
        depthM: vDepthM,
        sourceNodeId: valleySrcId,
        codeRef: 'IRC R802.3',
      })
      if (vid) {
        const addedMember = members[members.length - 1]
        if (addedMember) existingValleys.push(addedMember)
        for (const r of candidateRafters) {
          if (
            ptSegDist3(r.start!, vStart, vEnd) <= 0.28 ||
            ptSegDist3(r.end!, vStart, vEnd) <= 0.28
          ) {
            addEdge('BEARS_ON', r.id, vid)
          }
        }
      }
    }
  }

  // =========================================================================
  // 5. SIMPSON HDU5 SHEAR-WALL HOLD-DOWNS AT PERIMETER CORNERS
  // =========================================================================
  const firstWallId = wallNodes[0]?.id ? String(wallNodes[0].id) : 'perimeter_shear'
  let resolvedHoldDownCorners: readonly (readonly [number, number])[] = opts.holdDownCorners ?? []
  if (
    opts.holdDownCorners === undefined &&
    opts.spatialGraph?.autoHoldDownCorners !== false &&
    (opts.spatialGraph?.footprintLevels?.[0]?.polyXZ?.length ?? 0) >= 3
  ) {
    const rawPoly = opts.spatialGraph!.footprintLevels![0]!.polyXZ
    const deduped: [number, number][] = []
    for (const pt of rawPoly) {
      const px0 = pt[0]
      const pz0 = pt[1]
      if (!Number.isFinite(px0) || !Number.isFinite(pz0)) continue
      if (deduped.length > 0) {
        const prev = deduped[deduped.length - 1]!
        if (Math.hypot(px0 - prev[0], pz0 - prev[1]) < 0.8) continue
      }
      deduped.push([px0, pz0])
    }
    if (
      deduped.length > 2 &&
      Math.hypot(
        deduped[0]![0] - deduped[deduped.length - 1]![0],
        deduped[0]![1] - deduped[deduped.length - 1]![1],
      ) < 0.8
    ) {
      deduped.pop()
    }
    const minTurnRad = (20 * Math.PI) / 180
    const autoCorners: [number, number][] = []
    const nPts = deduped.length
    if (nPts >= 3) {
      for (let i = 0; i < nPts && autoCorners.length < 16; i++) {
        const prev = deduped[(i - 1 + nPts) % nPts]!
        const curr = deduped[i]!
        const next = deduped[(i + 1) % nPts]!
        const v1x = curr[0] - prev[0]
        const v1z = curr[1] - prev[1]
        const v2x = next[0] - curr[0]
        const v2z = next[1] - curr[1]
        const l1 = Math.hypot(v1x, v1z)
        const l2 = Math.hypot(v2x, v2z)
        if (l1 < 1e-4 || l2 < 1e-4) continue
        const cosTurn = Math.max(-1, Math.min(1, (v1x * v2x + v1z * v2z) / (l1 * l2)))
        const turnAngle = Math.acos(cosTurn)
        if (turnAngle >= minTurnRad) {
          autoCorners.push(curr)
        }
      }
    }
    resolvedHoldDownCorners = autoCorners
  }
  for (const [hx, hz] of resolvedHoldDownCorners) {
    addHardware({
      sku: 'HDU5',
      kind: 'hold-down',
      position: [hx, 0.21, hz],
      attachedMemberIds: [],
      sourceNodeId: firstWallId,
      codeRef: 'IRC R602.10 / AWC SDPWS',
    })
  }

  // =========================================================================
  // 6. DETERMINISTIC 3D VAULT CLEARANCE AUDIT (`0` INTRUSIONS INVARIANT!)
  // =========================================================================
  const vaultAudits: VaultFramingAudit[] = []
  for (const vault of vaults) {
    const intrusions: VaultClearanceIntrusion[] = []
    for (const m of members) {
      if (m.geomKind !== 'segment' || !m.start || !m.end) continue
      // Skip members intentionally framing the vault's boundary walls or windows
      if (
        m.role === 'vault-spandrel-plate' ||
        m.role === 'vault-spandrel-stud' ||
        m.role === 'vault-arch-beam' ||
        m.role === 'vault-gable-stud' ||
        m.role === 'vault-clerestory-header' ||
        m.role === 'vault-clerestory-sill' ||
        m.role === 'vault-clerestory-king' ||
        m.role === 'vault-clerestory-jack' ||
        m.role === 'vault-ridge-post'
      ) {
        continue
      }
      const check = measureSegmentVaultIntrusion(m.start, m.end, vault, m.depthM ?? 0.14)
      if (check.intrudes) {
        intrusions.push({
          memberId: m.id,
          role: m.role,
          sourceNodeId: m.sourceNodeId,
          vaultId: vault.nodeId,
          intrusionDepthM: check.depthM,
          samplePoint: check.samplePoint,
        })
      }
    }

    const vMembers = members.filter((m) => m.vaultId === vault.nodeId)
    const vHw = hardware.filter((h) => h.vaultId === vault.nodeId)
    const audit: VaultFramingAudit = {
      vaultId: vault.nodeId,
      vaultName: vault.name,
      collarTieCount: vMembers.filter((m) => m.role === 'collar-tie').length,
      cathedralRafterCount: vMembers.filter((m) => m.role === 'cathedral-rafter').length,
      spandrelStudCount: vMembers.filter((m) => m.role === 'vault-spandrel-stud').length,
      gableStudCount: vMembers.filter((m) => m.role === 'vault-gable-stud' || m.role === 'gable-stud').length,
      clerestoryWindowCount: vault.southClerestoryWindows?.length ?? 0,
      structuralRidgeBeamCount: vMembers.filter((m) => m.role === 'structural-ridge-beam').length,
      archBeamCount: vMembers.filter((m) => m.role === 'vault-arch-beam').length,
      slopedHangerCount: vHw.filter((h) => h.sku === 'LSSU28').reduce((s, h) => s + h.quantity, 0),
      intrusionCount: intrusions.length,
      intrusions,
    }
    vaultAudits.push(audit)
    addEdge('CLEARS_VOLUME', `framing:${vault.nodeId}`, vault.nodeId, {
      clear: intrusions.length === 0,
      intrusionCount: intrusions.length,
      collarTies: audit.collarTieCount,
      cathedralRafters: audit.cathedralRafterCount,
    })
  }

  // =========================================================================
  // 7. EXACT QUANTITY ROLLUP (Unrounded accumulation -> single r2() per bucket!)
  // =========================================================================
  const byMaterial = emptyMaterialMap()
  const bySystemAndMaterial: Record<FramingSystemGroup, Record<FramingMaterialClass, FramingMaterialTally>> = {
    walls: emptyMaterialMap(),
    floor: emptyMaterialMap(),
    'standard-roof': emptyMaterialMap(),
    'vault-framing': emptyMaterialMap(),
  }
  const byRole: Record<string, FramingMaterialTally> = {}
  let studsAndRafters = 0
  let platesJoistsAndBracing = 0
  let headersAndBeams = 0
  let piersAndFootings = 0

  for (const m of members) {
    const lf = m.lengthM * M_TO_FT
    if (m.visualBucket === 'stud-rafter') studsAndRafters++
    else if (m.visualBucket === 'plate-joist-brace') platesJoistsAndBracing++
    else if (m.visualBucket === 'header-beam') headersAndBeams++
    else if (m.visualBucket === 'pier-footing') piersAndFootings++

    byMaterial[m.materialClass] = {
      count: byMaterial[m.materialClass].count + 1,
      linearFt: byMaterial[m.materialClass].linearFt + lf,
    }
    const sysMap = bySystemAndMaterial[m.system]
    sysMap[m.materialClass] = {
      count: sysMap[m.materialClass].count + 1,
      linearFt: sysMap[m.materialClass].linearFt + lf,
    }
    const prevRole = Object.hasOwn(byRole, m.role) ? byRole[m.role]! : { count: 0, linearFt: 0 }
    byRole[m.role] = {
      count: prevRole.count + 1,
      linearFt: prevRole.linearFt + lf,
    }
  }

  for (const k of Object.keys(byMaterial) as FramingMaterialClass[]) {
    byMaterial[k] = { count: byMaterial[k].count, linearFt: r2(byMaterial[k].linearFt) }
  }
  for (const sys of Object.keys(bySystemAndMaterial) as FramingSystemGroup[]) {
    const sysMap = bySystemAndMaterial[sys]
    for (const k of Object.keys(sysMap) as FramingMaterialClass[]) {
      sysMap[k] = { count: sysMap[k].count, linearFt: r2(sysMap[k].linearFt) }
    }
  }
  for (const role of Object.keys(byRole)) {
    byRole[role] = { count: byRole[role]!.count, linearFt: r2(byRole[role]!.linearFt) }
  }

  const hardwareBySku: Record<string, number> = {}
  let totalHardwareCount = 0
  let holdDowns = 0
  for (const h of hardware) {
    hardwareBySku[h.sku] = (hardwareBySku[h.sku] ?? 0) + h.quantity
    totalHardwareCount += h.quantity
    if (h.kind === 'hold-down') holdDowns += h.quantity
  }

  return {
    schemaVersion: 'structural-framing-graph/1.0',
    vaults,
    members,
    hardware,
    edges,
    vaultAudits,
    summary: {
      totalMembers: members.length,
      totalHardwareCount,
      byBucket: {
        studsAndRafters,
        platesJoistsAndBracing,
        headersAndBeams,
        piersAndFootings,
        holdDowns,
      },
      byMaterial,
      bySystemAndMaterial,
      byRole,
      hardwareBySku,
    },
  }
}

/**
 * Compute an exact cascading structural framing diff between two compiled Framing Graphs
 * (e.g., before vs. after toggling `ceiling.metadata.vaulted`, changing roof pitch, or resizing openings).
 */
export function diffStructuralFramingGraphs(
  before: StructuralFramingGraph,
  after: StructuralFramingGraph,
): FramingGraphDiff {
  const zeroTally: FramingMaterialTally = { count: 0, linearFt: 0 }
  const bRoleMap = before.summary.byRole ?? {}
  const aRoleMap = after.summary.byRole ?? {}
  const allRoles = new Set([...Object.keys(bRoleMap), ...Object.keys(aRoleMap)])
  const roleDeltas = [...allRoles]
    .sort()
    .map((role) => {
      const b = Object.hasOwn(bRoleMap, role) ? bRoleMap[role]! : zeroTally
      const a = Object.hasOwn(aRoleMap, role) ? aRoleMap[role]! : zeroTally
      return {
        role,
        beforeCount: b.count,
        afterCount: a.count,
        deltaCount: a.count - b.count,
        beforeLf: b.linearFt,
        afterLf: a.linearFt,
        deltaLf: r2(a.linearFt - b.linearFt),
      }
    })
    .filter((d) => d.deltaCount !== 0 || d.deltaLf !== 0)

  const bMatMap = before.summary.byMaterial ?? {}
  const aMatMap = after.summary.byMaterial ?? {}
  const matKeys = [...new Set([...Object.keys(bMatMap), ...Object.keys(aMatMap)])] as FramingMaterialClass[]
  const materialDeltas = matKeys
    .map((materialClass) => {
      const b = Object.hasOwn(bMatMap, materialClass) ? bMatMap[materialClass]! : zeroTally
      const a = Object.hasOwn(aMatMap, materialClass) ? aMatMap[materialClass]! : zeroTally
      return {
        materialClass,
        beforeCount: b.count,
        afterCount: a.count,
        deltaCount: a.count - b.count,
        beforeLf: b.linearFt,
        afterLf: a.linearFt,
        deltaLf: r2(a.linearFt - b.linearFt),
      }
    })
    .filter((d) => d.deltaCount !== 0 || d.deltaLf !== 0)

  const bHwMap = before.summary.hardwareBySku ?? {}
  const aHwMap = after.summary.hardwareBySku ?? {}
  const allHw = new Set([...Object.keys(bHwMap), ...Object.keys(aHwMap)])
  const hardwareDeltas = [...allHw]
    .sort()
    .map((sku) => {
      const beforeQty = Object.hasOwn(bHwMap, sku) ? bHwMap[sku]! : 0
      const afterQty = Object.hasOwn(aHwMap, sku) ? aHwMap[sku]! : 0
      return { sku, beforeQty, afterQty, deltaQty: afterQty - beforeQty }
    })
    .filter((d) => d.deltaQty !== 0)

  return {
    beforeMemberCount: before.summary.totalMembers,
    afterMemberCount: after.summary.totalMembers,
    deltaMemberCount: after.summary.totalMembers - before.summary.totalMembers,
    beforeVaultCount: before.vaults.length,
    afterVaultCount: after.vaults.length,
    roleDeltas,
    materialDeltas,
    hardwareDeltas,
  }
}

const VALID_FRAMING_EDGE_TYPES = new Set<FramingEdgeType>([
  'DRIVEN_BY',
  'BEARS_ON',
  'RESISTS_THRUST',
  'FASTENED_BY',
  'CLEARS_VOLUME',
])

function cypherStr(v: string): string {
  return `'${String(v)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\0/g, '')}'`
}

function cypherEdgeProps(props?: Record<string, string | number | boolean>): string {
  if (!props) return ''
  const entries: string[] = []
  for (const [k, v] of Object.entries(props)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) continue
    if (typeof v === 'string') entries.push(`${k}: ${cypherStr(v)}`)
    else if (typeof v === 'number' && Number.isFinite(v)) entries.push(`${k}: ${v}`)
    else if (typeof v === 'boolean') entries.push(`${k}: ${v}`)
  }
  return entries.length > 0 ? ` {${entries.join(', ')}}` : ''
}

/** Export the Structural Framing Graph as HydraDB-compatible OpenCypher statements. */
export function exportFramingGraphCypher(graph: StructuralFramingGraph): string {
  const safeSchema = String(graph.schemaVersion).replace(/[\r\n\0]+/g, ' ')
  const lines: string[] = [
    `// Structural Framing Graph (${safeSchema}) — ${graph.members.length} members, ${graph.hardware.length} hardware, ${graph.edges.length} edges`,
  ]
  const emittedIds = new Set<string>()
  for (const v of graph.vaults) {
    emittedIds.add(v.nodeId)
    lines.push(
      `MERGE (v:VaultedCeiling {id: ${cypherStr(v.nodeId)}, name: ${cypherStr(v.name)}, peakHeightM: ${r3(finiteOr(v.peakHeightM, 0))}, flatStripWidthM: ${r3(finiteOr(v.flatStripWidthM, 0))}});`,
    )
  }
  for (const m of graph.members) {
    emittedIds.add(m.id)
    lines.push(
      `MERGE (m:FramingMember {id: ${cypherStr(m.id)}, role: ${cypherStr(m.role)}, system: ${cypherStr(m.system)}, materialClass: ${cypherStr(m.materialClass)}, nominalSize: ${cypherStr(m.nominalSize)}, lengthM: ${r3(finiteOr(m.lengthM, 0))}, sourceNodeId: ${cypherStr(m.sourceNodeId)}${m.vaultId ? `, vaultId: ${cypherStr(m.vaultId)}` : ''}});`,
    )
  }
  for (const h of graph.hardware) {
    emittedIds.add(h.id)
    lines.push(
      `MERGE (h:FramingHardware {id: ${cypherStr(h.id)}, sku: ${cypherStr(h.sku)}, kind: ${cypherStr(h.kind)}, quantity: ${finiteOr(h.quantity, 0)}, sourceNodeId: ${cypherStr(h.sourceNodeId)}${h.vaultId ? `, vaultId: ${cypherStr(h.vaultId)}` : ''}});`,
    )
  }
  // Ensure every referenced scene/synthetic endpoint exists so DRIVEN_BY and CLEARS_VOLUME edges never silently drop!
  const refIds = new Set<string>()
  for (const e of graph.edges) {
    if (!VALID_FRAMING_EDGE_TYPES.has(e.type)) continue
    if (!emittedIds.has(e.from)) refIds.add(e.from)
    if (!emittedIds.has(e.to)) refIds.add(e.to)
  }
  for (const refId of [...refIds].sort()) {
    lines.push(`MERGE (r:SceneRef {id: ${cypherStr(refId)}});`)
  }
  for (const e of graph.edges) {
    if (!VALID_FRAMING_EDGE_TYPES.has(e.type)) continue
    lines.push(
      `MATCH (a {id: ${cypherStr(e.from)}}), (b {id: ${cypherStr(e.to)}}) MERGE (a)-[:${e.type}${cypherEdgeProps(e.props)}]->(b);`,
    )
  }
  return lines.join('\n') + '\n'
}
