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

export interface FramingCrawlspaceGirderSpec {
  readonly axis: 'x' | 'z'
  readonly coord: number
  readonly start: number
  readonly end: number
  readonly girderY?: number
  readonly pierSpacingM?: number
  readonly footingY?: number
}

export interface CompileFramingGraphOptions {
  readonly getLevelY?: (node: Record<string, any>) => number
  readonly crawlspaceGirders?: readonly FramingCrawlspaceGirderSpec[]
  readonly holdDownCorners?: readonly [number, number][]
  readonly isFramedFloorSlab?: (slab: Record<string, any>) => boolean
  readonly ocSpacingM?: number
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

function defaultGetLevelY(nodes: Record<string, any>): (node: Record<string, any>) => number {
  return (node: Record<string, any>) => {
    let cur: any = node
    let guard = 0
    while (cur && guard++ < 8) {
      if (cur.type === 'level') return finiteOr(cur.elevation, 0)
      cur = cur.parentId ? nodes[cur.parentId] : null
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

  const addEdge = (
    type: FramingEdgeType,
    from: string,
    to: string,
    props?: Record<string, string | number | boolean>,
  ) => {
    edges.push({ id: `fedge_${++eSeq}`, type, from, to, ...(props ? { props } : {}) })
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
    const id = `fhw_${++hSeq}`
    hardware.push({
      id,
      sku: params.sku,
      kind: params.kind,
      position: [r3(params.position[0]), r3(params.position[1]), r3(params.position[2])],
      quantity: params.quantity ?? 1,
      attachedMemberIds: [...params.attachedMemberIds],
      sourceNodeId: params.sourceNodeId,
      ...(params.vaultId ? { vaultId: params.vaultId } : {}),
      codeRef: params.codeRef,
    })
    for (const mid of params.attachedMemberIds) {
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
    const thick = Math.max(0.089, rawThick - 0.025)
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
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i]!
      const [bx, bz] = poly[(i + 1) % poly.length]!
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

  // Helper: find all vaults overlapping a world-space XZ box
  const findOverlappingVaults = (minX: number, maxX: number, minZ: number, maxZ: number): FramingVaultSpec[] =>
    vaults.filter(
      (v) =>
        Math.min(maxX, v.spanMax) - Math.max(minX, v.spanMin) > 0.25 &&
        Math.min(maxZ, v.runMax) - Math.max(minZ, v.runMin) > 0.25,
    )

  for (const seg of roofSegs) {
    const segId = String(seg.id)
    const parentRoof = seg.parentId ? nodes[seg.parentId] : null
    const yBase = (parentRoof ? getLevelY(parentRoof) : 0) + finiteOr(seg.position?.[1], 2.743)
    const [px, , pz] = (Array.isArray(seg.position) ? seg.position : [0, 2.743, 0]) as [number, number, number]
    const w = Math.max(0.2, finiteOr(seg.width, 4))
    const d = Math.max(0.2, finiteOr(seg.depth, 8))
    const pitchDeg = Math.max(0.5, Math.min(80, finiteOr(seg.pitch, 28.4)))
    const pitchRad = (pitchDeg * Math.PI) / 180
    const slope = Math.max(0.01, Math.tan(pitchRad))
    const wallH = Math.max(0, finiteOr(seg.wallHeight, 0.14))
    const ov = Math.max(0, finiteOr(seg.overhang, 0.30))
    const meta = (seg.metadata ?? {}) as Record<string, any>
    const segRot = finiteOr(seg.rotation, 0)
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
    ): string | null =>
      addSegMember({
        role,
        system,
        visualBucket,
        materialClass,
        nominalSize,
        start: rotPt(a),
        end: rotPt(b),
        widthM,
        depthM,
        sourceNodeId: segId,
        vaultId,
        codeRef,
      })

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
      const valleyZ = (absDx: number) => {
        const yC = peakY - absDx * slope
        const runToHost = Math.min(250, Math.max(0.02, (hostRidgeY - yC) / hostSlope))
        return hostRidgeZ + projSign * runToHost
      }
      const zPeakHit = valleyZ(0)
      const zMinCross = Math.min(zPeakHit, frontWallZ)
      const zMaxCross = Math.max(zPeakHit, frontWallZ)

      // Check if a vaulted ceiling lies directly beneath this cross-gable
      const matchedVault =
        findOverlappingVaults(px - halfSpan, px + halfSpan, zMinCross, zMaxCross).find(
          (v) => Math.abs(v.ridgeCenterCoord - px) <= 0.60,
        ) ?? null

      // When vaulted, seat cathedral & valley rafters strictly ABOVE the interior drywall plane
      // (clearing the flat collar-tie knee + 2x8 half-depth so zero rafters poke into the room!)
      let vaultRafterLiftM = 0
      if (matchedVault) {
        const halfFlat = matchedVault.flatStripWidthM / 2
        const yDrywallAtKnee = matchedVault.levelY + matchedVault.peakHeightM
        const yRequiredCenterAtKnee = yDrywallAtKnee + 0.025 + 0.115
        const yCurrentCenterAtKnee = peakY - halfFlat * slope - 0.05
        vaultRafterLiftM = Math.max(0, yRequiredCenterAtKnee - yCurrentCenterAtKnee)
      }
      const effPeakY = peakY + vaultRafterLiftM

      // Ridge Member: Structural LVL Ridge Beam when vaulted (IRC R802.3.1), else 2×10 Ridge Board
      const ridgeId = addSegMember({
        role: matchedVault ? 'structural-ridge-beam' : 'ridge-board',
        system: matchedVault ? 'vault-framing' : 'standard-roof',
        visualBucket: 'header-beam',
        materialClass: matchedVault ? 'lvl' : 'syp-2x10',
        nominalSize: matchedVault ? '(2) 1-3/4"x11-7/8" LVL' : '2x10',
        start: [px, effPeakY - (matchedVault ? 0.14 : 0.08), zPeakHit],
        end: [px, effPeakY - (matchedVault ? 0.14 : 0.08), frontTipZ],
        widthM: matchedVault ? 0.089 : 0.045,
        depthM: matchedVault ? 0.302 : 0.24,
        sourceNodeId: segId,
        vaultId: matchedVault?.nodeId,
        codeRef: matchedVault ? 'IRC R802.3.1' : 'IRC R802.3',
      })
      if (matchedVault && ridgeId) {
        const list = vaultStructuralRidgeIds.get(matchedVault.nodeId) ?? []
        list.push(ridgeId)
        vaultStructuralRidgeIds.set(matchedVault.nodeId, list)
      }

      // Twin 2×10 Valley Rafters
      for (const side of [-1, 1] as const) {
        const vEaveZ = valleyZ(halfSpan)
        const vId = addSegMember({
          role: 'valley-rafter',
          system: matchedVault ? 'vault-framing' : 'standard-roof',
          visualBucket: 'header-beam',
          materialClass: 'syp-2x10',
          nominalSize: '(2) 2x10',
          start: [px, effPeakY - 0.06, zPeakHit],
          end: [px + side * halfSpan, yBase + wallH + vaultRafterLiftM - 0.04, vEaveZ],
          widthM: 0.076,
          depthM: 0.24,
          sourceNodeId: segId,
          vaultId: matchedVault?.nodeId,
          codeRef: 'IRC R802.3',
        })
        if (vId && ridgeId) addEdge('BEARS_ON', vId, ridgeId)
      }

      const sideOv = Math.max(0, finiteOr(meta.sideOverhang, ov))
      const stepSign = projSign >= 0 ? 1 : -1
      const spanZ = Math.min(250, Math.abs(frontWallZ - zPeakHit))

      if (matchedVault) {
        const ranges = coveredVaultRafterRanges.get(matchedVault.nodeId) ?? []
        ranges.push({ zMin: Math.min(zPeakHit, frontWallZ), zMax: Math.max(zPeakHit, frontWallZ) })
        coveredVaultRafterRanges.set(matchedVault.nodeId, ranges)
      }

      let idx = 0
      for (let dist = 0.35; dist <= spanZ + 0.05; dist += OC) {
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
            start: [px, effPeakY - 0.05, rz],
            end: [px + side * maxDxAtZ, endY - 0.05, rz],
            widthM: 0.038,
            depthM: 0.184,
            sourceNodeId: segId,
            vaultId: matchedVault?.nodeId,
            codeRef: 'IRC R802.4',
          })
          if (rId) {
            pairIds.push(rId)
            if (ridgeId) addEdge('BEARS_ON', rId, ridgeId)
          }
        }

        if (matchedVault) {
          // Vaulted mode: Continuous 2×8 Collar Ties @ 16" OC locked strictly to exact vault peakHeightM + flatStripWidthM!
          const band = getVaultFlatBandAtZ(rz, matchedVault)
          const ctY = matchedVault.levelY + band.yPeakAtZ + 0.115
          const rafterHalfAtCt = Math.max(0.25, (effPeakY - ctY) / Math.max(0.1, slope))
          const ctLeftX = Math.max(px - maxDxAtZ + 0.04, Math.min(band.xLeft, px - rafterHalfAtCt))
          const ctRightX = Math.min(px + maxDxAtZ - 0.04, Math.max(band.xRight, px + rafterHalfAtCt))
          if (ctRightX - ctLeftX > 0.35 && ctY < effPeakY - 0.16) {
            const ctId = addSegMember({
              role: 'collar-tie',
              system: 'vault-framing',
              visualBucket: 'plate-joist-brace',
              materialClass: 'syp-2x8',
              nominalSize: '2x8',
              start: [ctLeftX, ctY, rz],
              end: [ctRightX, ctY, rz],
              widthM: 0.038,
              depthM: 0.184,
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
                attachedMemberIds: [ctId, ...(pairIds[0] ? [pairIds[0]] : [])],
                sourceNodeId: segId,
                vaultId: matchedVault.nodeId,
                codeRef: 'IRC R802.3.1 / ESR-1545',
              })
              addHardware({
                sku: 'LSSU28',
                kind: 'sloped-hanger',
                position: [ctRightX, ctY, rz],
                attachedMemberIds: [ctId, ...(pairIds[1] ? [pairIds[1]] : [])],
                sourceNodeId: segId,
                vaultId: matchedVault.nodeId,
                codeRef: 'IRC R802.3.1 / ESR-1545',
              })
            }
            // Short upper attic king post STRICTLY above collar tie (never below!)
            if (idx % 2 === 0 && effPeakY - 0.26 > ctY + 0.10) {
              addSegMember({
                role: 'king-post',
                system: 'vault-framing',
                visualBucket: 'plate-joist-brace',
                materialClass: 'spf-2x4',
                nominalSize: '2x4',
                start: [px, effPeakY - 0.26, rz],
                end: [px, ctY + 0.09, rz],
                widthM: 0.038,
                depthM: 0.089,
                sourceNodeId: segId,
                vaultId: matchedVault.nodeId,
              })
            }
          }
        } else if (idx % 2 === 0 && maxDxAtZ > 1.2) {
          // Non-vaulted standard cross-gable collar tie & king post
          const ctDx = Math.min(maxDxAtZ * 0.52, halfSpan * 0.45)
          const ctY = peakY - ctDx * slope - 0.06
          addSegMember({
            role: 'collar-tie',
            system: 'standard-roof',
            visualBucket: 'plate-joist-brace',
            materialClass: 'syp-2x8',
            nominalSize: '2x6',
            start: [px - ctDx, ctY, rz],
            end: [px + ctDx, ctY, rz],
            widthM: 0.038,
            depthM: 0.14,
            sourceNodeId: segId,
            codeRef: 'IRC R802.4.6',
          })
          addSegMember({
            role: 'king-post',
            system: 'standard-roof',
            visualBucket: 'plate-joist-brace',
            materialClass: 'spf-2x4',
            nominalSize: '2x4',
            start: [px, peakY - 0.10, rz],
            end: [px, ctY, rz],
            widthM: 0.038,
            depthM: 0.089,
            sourceNodeId: segId,
          })
        }
        idx++
      }

      // Front Cross-Gable End Wall Framing — WITH TRUE CLERESTORY WINDOW ROUGH OPENINGS when vaulted!
      const clerestoryWins = matchedVault?.southClerestoryWindows ?? []
      const wallBotY = matchedVault ? matchedVault.levelY + matchedVault.baseWallHeightM + 0.04 : yBase + 0.04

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
          start: [wMinX - 0.038, wTopY + hdrDepth / 2, frontWallZ],
          end: [wMaxX + 0.038, wTopY + hdrDepth / 2, frontWallZ],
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
          start: [wMinX, wBotY - 0.038, frontWallZ],
          end: [wMaxX, wBotY - 0.038, frontWallZ],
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
            start: [jx, wallBotY, frontWallZ],
            end: [jx, wTopY, frontWallZ],
            widthM: 0.038,
            depthM: 0.14,
            sourceNodeId: segId,
            vaultId: matchedVault!.nodeId,
          })
          if (hdrId && jackId) addEdge('BEARS_ON', hdrId, jackId)
          const kTopY = effPeakY - Math.abs(kx - px) * slope - 0.08
          if (kTopY > wallBotY + 0.15) {
            addSegMember({
              role: 'vault-clerestory-king',
              system: 'vault-framing',
              visualBucket: 'stud-rafter',
              materialClass: 'spf-2x6',
              nominalSize: '2x6',
              start: [kx, wallBotY, frontWallZ],
              end: [kx, kTopY, frontWallZ],
              widthM: 0.038,
              depthM: 0.14,
              sourceNodeId: segId,
              vaultId: matchedVault!.nodeId,
            })
          }
        }
      }

      // Center Structural Ridge Bearing Post at front gable peak (between twin clerestory windows -> down to wall/transfer header!)
      if (matchedVault && ridgeId) {
        const postTopY = effPeakY - 0.29
        if (postTopY > wallBotY + 0.2) {
          const ridgePostId = addSegMember({
            role: 'vault-ridge-post',
            system: 'vault-framing',
            visualBucket: 'header-beam',
            materialClass: 'spf-2x6',
            nominalSize: '(3) 2x6 King Post',
            start: [px, wallBotY, frontWallZ],
            end: [px, postTopY, frontWallZ],
            widthM: 0.114,
            depthM: 0.14,
            sourceNodeId: segId,
            vaultId: matchedVault.nodeId,
            codeRef: 'IRC R802.3.1 / R502.6',
          })
          if (ridgePostId) addEdge('BEARS_ON', ridgeId, ridgePostId)
        }
      }

      // 16" OC Front Cross-Gable End Studs (automatically split into top/bottom cripples around clerestory windows!)
      for (let dx = -halfSpan + 0.25; dx <= halfSpan - 0.25; dx += OC) {
        const wx = px + dx
        const topY = effPeakY - Math.abs(dx) * slope - 0.08
        if (topY <= wallBotY + 0.14) continue

        // Skip center ridge post footprint if vaulted
        if (matchedVault && Math.abs(dx) < 0.07) continue

        const hitWin = clerestoryWins.find(
          (cw) => wx >= cw.x - cw.width / 2 - 0.075 && wx <= cw.x + cw.width / 2 + 0.075,
        )
        if (!hitWin) {
          addSegMember({
            role: 'gable-stud',
            system: matchedVault ? 'vault-framing' : 'standard-roof',
            visualBucket: 'stud-rafter',
            materialClass: matchedVault ? 'spf-2x6' : 'spf-2x4',
            nominalSize: matchedVault ? '2x6' : '2x4',
            start: [wx, wallBotY, frontWallZ],
            end: [wx, topY, frontWallZ],
            widthM: 0.038,
            depthM: matchedVault ? 0.14 : 0.089,
            sourceNodeId: segId,
            vaultId: matchedVault?.nodeId,
          })
        } else if (wx > hitWin.x - hitWin.width / 2 + 0.03 && wx < hitWin.x + hitWin.width / 2 - 0.03) {
          // Bottom cripple below sill + top cripple above header
          const sillBotY = matchedVault!.levelY + hitWin.yMin - 0.076
          if (sillBotY > wallBotY + 0.08) {
            addSegMember({
              role: 'gable-stud',
              system: 'vault-framing',
              visualBucket: 'stud-rafter',
              materialClass: 'spf-2x6',
              nominalSize: '2x6',
              start: [wx, wallBotY, frontWallZ],
              end: [wx, sillBotY, frontWallZ],
              widthM: 0.038,
              depthM: 0.14,
              sourceNodeId: segId,
              vaultId: matchedVault!.nodeId,
            })
          }
          const hdrTopY = matchedVault!.levelY + hitWin.yMax + 0.184
          if (topY > hdrTopY + 0.08) {
            addSegMember({
              role: 'gable-stud',
              system: 'vault-framing',
              visualBucket: 'stud-rafter',
              materialClass: 'spf-2x6',
              nominalSize: '2x6',
              start: [wx, hdrTopY, frontWallZ],
              end: [wx, topY, frontWallZ],
              widthM: 0.038,
              depthM: 0.14,
              sourceNodeId: segId,
              vaultId: matchedVault!.nodeId,
            })
          }
        }
      }

      // Front Cross-Gable Barge / Fly Rafters
      for (const side of [-1, 1] as const) {
        addSegMember({
          role: 'barge-rafter',
          system: matchedVault ? 'vault-framing' : 'standard-roof',
          visualBucket: 'plate-joist-brace',
          materialClass: 'syp-2x8',
          nominalSize: '2x8',
          start: [px, effPeakY - 0.04, frontTipZ],
          end: [px + side * (halfSpan + sideOv), effPeakY - (halfSpan + sideOv) * slope - 0.04, frontTipZ],
          widthM: 0.038,
          depthM: 0.184,
          sourceNodeId: segId,
          vaultId: matchedVault?.nodeId,
        })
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
      pushRoofSeg(
        ridgeVault ? 'structural-ridge-beam' : 'ridge-board',
        ridgeVault ? 'vault-framing' : 'standard-roof',
        'header-beam',
        ridgeVault ? 'lvl' : 'syp-2x10',
        ridgeVault ? '(2) 1-3/4"x11-7/8" LVL' : '2x10',
        [xMinOut, peakY - 0.08, pz],
        [xMaxOut, peakY - 0.08, pz],
        ridgeVault ? 0.089 : 0.045,
        ridgeVault ? 0.302 : 0.26,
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
          [xStart, breakY - 0.14, breakZ],
          [xEnd, breakY - 0.14, breakZ],
          0.095,
          0.235,
        )
      }

      let idx = 0
      const collarY = yBase + wallH + rise * 0.66
      const collarHalfRun = ((peakY - collarY) / Math.max(0.05, slope)) * 0.96
      const webFootSouthZ = pz + actualSouth * 0.45
      const webFootNorthZ = pz - actualNorth * 0.45
      const webMidSouthY = peakY - actualSouth * 0.50 * slope - 0.06
      const webMidNorthY = peakY - actualNorth * 0.50 * slope - 0.06

      for (let rx = xStart; rx <= xEnd + 0.05; rx += OC) {
        const cx = Math.min(rx, xEnd)

        // Ceiling Joist / Truss Bottom Chord — clipped cleanly outside every vaulted ceiling (axis-aligned & rotated!)
        const worldJoistA = rotPt([cx, yBase + 0.08, pz - actualNorth])
        const worldJoistB = rotPt([cx, yBase + 0.08, pz + actualSouth])
        for (const [ja, jb] of clipWorldSegOutsideVaults(worldJoistA, worldJoistB, overlappingVaults, 0.25)) {
          addSegMember({
            role: 'ceiling-joist',
            system: 'standard-roof',
            visualBucket: 'plate-joist-brace',
            materialClass: 'syp-2x8',
            nominalSize: '2x8',
            start: ja,
            end: jb,
            widthM: 0.038,
            depthM: 0.184,
            sourceNodeId: segId,
            codeRef: 'IRC R802.5.1',
          })
        }

        // South Rafter — analytically clipped against `southValleyCutout` so zero host rafters pierce cross-gable!
        let southRunEff = actualSouth + southOv
        let isSouthJack = false
        if (southCut && slope > 0.01) {
          const yCrossAtCx = southCut.crossPeakWorldY - Math.abs(cx - southCut.crossRidgeWorldX) * southCut.crossSlope
          // Account for vaulted rafter lift so 7:12 valley jack tips seat cleanly above the vaulted ceiling drywall
          const tipLift = overlappingVaults.length > 0 ? 0.12 : 0
          const zValleyAtCx = pz + (peakY - (yCrossAtCx + tipLift)) / slope
          const valleyRun = zValleyAtCx - pz
          if (valleyRun < southRunEff - 0.05) {
            southRunEff = Math.max(0, valleyRun)
            isSouthJack = true
          }
        }
        if (southRunEff > 0.18) {
          pushRoofSeg(
            isSouthJack ? 'jack-rafter' : 'common-rafter',
            'standard-roof',
            'stud-rafter',
            'syp-2x8',
            '2x8',
            [cx, peakY - 0.06, pz],
            [cx, peakY - southRunEff * slope - 0.06, pz + southRunEff],
            0.038,
            0.184,
            undefined,
            'IRC R802.4',
          )
        }

        // North Rafter (always above vault north-clip clearance)
        pushRoofSeg(
          'common-rafter',
          'standard-roof',
          'stud-rafter',
          'syp-2x8',
          '2x8',
          [cx, peakY - 0.06, pz],
          [cx, peakY - (actualNorth + northOv) * slope - 0.06, pz - actualNorth - northOv],
          0.038,
          0.184,
          undefined,
          'IRC R802.4',
        )

        // Engineered Truss Bracing on every 2nd truss — strictly skipped/clipped wherever a vault exists below!
        if (idx % 2 === 0 && cx > xStart + 0.25 && cx < xEnd - 0.25) {
          const ctA: FramingVec3 = [cx, collarY, pz - Math.min(actualNorth, collarHalfRun)]
          const ctB: FramingVec3 = [cx, collarY, pz + Math.min(southRunEff, collarHalfRun)]
          if (isWorldSegClearOfVaults(ctA, ctB, 0.14)) {
            pushRoofSeg('collar-tie', 'standard-roof', 'plate-joist-brace', 'syp-2x8', '2x6', ctA, ctB, 0.038, 0.14, undefined, 'IRC R802.4.6')
          }

          const kpA: FramingVec3 = [cx, peakY - 0.14, pz]
          const kpB: FramingVec3 = [cx, yBase + 0.14, pz]
          if (isWorldSegClearOfVaults(kpA, kpB, 0.089)) {
            pushRoofSeg('king-post', 'standard-roof', 'plate-joist-brace', 'spf-2x4', '2x4', kpA, kpB, 0.038, 0.089)
          }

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
            if (isWorldSegClearOfVaults(wa, wb, 0.089)) {
              pushRoofSeg('truss-web', 'standard-roof', 'plate-joist-brace', 'spf-2x4', '2x4', wa, wb, 0.038, 0.089)
            }
          }

          if (northClipped) {
            const breakY = peakY - actualNorth * slope
            const strutA: FramingVec3 = [cx, yBase + 0.14, pz - actualNorth]
            const strutB: FramingVec3 = [cx, breakY - 0.16, pz - actualNorth]
            if (isWorldSegClearOfVaults(strutA, strutB, 0.089)) {
              pushRoofSeg('truss-web', 'standard-roof', 'plate-joist-brace', 'spf-2x4', '2x4', strutA, strutB, 0.038, 0.089)
            }
          }
        }
        idx++
      }

      // Continuous Lateral Strongback / Purlin Bracing (only outside vaulted volumes!)
      const lateralY = yBase + 0.14 + rise * 0.44
      const lateralRuns: Array<{ role: FramingMemberRole; bucket: FramingVisualBucket; mat: FramingMaterialClass; nom: string; a: FramingVec3; b: FramingVec3; w: number; d: number }> = [
        { role: 'lateral-strongback', bucket: 'header-beam', mat: 'syp-2x8', nom: '2x6', a: [xStart, lateralY, pz], b: [xEnd, lateralY, pz], w: 0.045, d: 0.14 },
        { role: 'lateral-strongback', bucket: 'plate-joist-brace', mat: 'spf-2x4', nom: '2x4', a: [xStart, webMidSouthY - 0.08, pz + actualSouth * 0.50], b: [xEnd, webMidSouthY - 0.08, pz + actualSouth * 0.50], w: 0.038, d: 0.089 },
        { role: 'lateral-strongback', bucket: 'plate-joist-brace', mat: 'spf-2x4', nom: '2x4', a: [xStart, webMidNorthY - 0.08, pz - actualNorth * 0.50], b: [xEnd, webMidNorthY - 0.08, pz - actualNorth * 0.50], w: 0.038, d: 0.089 },
      ]
      for (const lr of lateralRuns) {
        if (isWorldSegClearOfVaults(lr.a, lr.b, lr.d)) {
          pushRoofSeg(lr.role, 'standard-roof', lr.bucket, lr.mat, lr.nom, lr.a, lr.b, lr.w, lr.d)
        }
      }

      // IRC R802.10.3 45° Diagonal Wind / Sway Bracing (only outside vaulted volumes!)
      const braceSpan = Math.min(3.2, (xEnd - xStart) * 0.42)
      const sway1A: FramingVec3 = [xStart + 0.3, yBase + 0.18, pz]
      const sway1B: FramingVec3 = [xStart + 0.3 + braceSpan, peakY - 0.25, pz]
      if (isWorldSegClearOfVaults(sway1A, sway1B, 0.089)) {
        pushRoofSeg('wind-brace', 'standard-roof', 'header-beam', 'spf-2x4', '2x4', sway1A, sway1B, 0.038, 0.089, undefined, 'IRC R802.10.3')
      }
      const sway2A: FramingVec3 = [xEnd - 0.3, yBase + 0.18, pz]
      const sway2B: FramingVec3 = [xEnd - 0.3 - braceSpan, peakY - 0.25, pz]
      if (isWorldSegClearOfVaults(sway2A, sway2B, 0.089)) {
        pushRoofSeg('wind-brace', 'standard-roof', 'header-beam', 'spf-2x4', '2x4', sway2A, sway2B, 0.038, 0.089, undefined, 'IRC R802.10.3')
      }

      // Gable-End Vertical Stud Framing @ 16" OC on Exposed Gable Ends
      const gableEndXs: number[] = []
      if (!meta.westFlushToWall) gableEndXs.push(px - w / 2 + 0.06)
      if (!meta.eastFlushToWall) gableEndXs.push(px + w / 2 - 0.06)
      for (const gx of gableEndXs) {
        for (let gz = pz - actualNorth + 0.25; gz <= pz + actualSouth - 0.25; gz += OC) {
          let topY = peakY - Math.abs(gz - pz) * slope - 0.08
          if (southCut && gz > pz) {
            const yCrossAtGx = southCut.crossPeakWorldY - Math.abs(gx - southCut.crossRidgeWorldX) * southCut.crossSlope
            if (yCrossAtGx > topY + 0.08) {
              // Inside cross-gable roof overhang zone: still stay below host gable ridge line
              topY = Math.min(topY, yCrossAtGx - 0.08)
            }
          }
          if (topY > yBase + 0.18) {
            pushRoofSeg('gable-stud', 'standard-roof', 'stud-rafter', 'spf-2x4', '2x4', [gx, yBase + 0.08, gz], [gx, topY, gz], 0.038, 0.089)
          }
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

      pushRoofSeg('purlin-beam', 'standard-roof', 'header-beam', 'syp-2x10', '(2) 2x10', [xStart, yHigh - 0.12, zHigh], [xEnd, yHigh - 0.12, zHigh], 0.076, 0.235)
      pushRoofSeg('purlin-beam', 'standard-roof', 'header-beam', 'syp-2x10', '(2) 2x10', [xStart, yBase + 0.04, zLowWall], [xEnd, yBase + 0.04, zLowWall], 0.095, 0.235)
      pushRoofSeg('sub-fascia', 'standard-roof', 'plate-joist-brace', 'syp-2x8', '2x6', [xStart - ov * 0.5, yLowEave - 0.04, zLowEave], [xEnd + ov * 0.5, yLowEave - 0.04, zLowEave], 0.038, 0.14)

      const zMid = (zHigh + zLowWall) / 2
      const yMid = (yHigh + yLowWall) / 2
      if (isShedSegClear([xStart, yMid - 0.14, zMid], [xEnd, yMid - 0.14, zMid], 0.089)) {
        pushRoofSeg('lateral-strongback', 'standard-roof', 'plate-joist-brace', 'spf-2x4', '2x4', [xStart, yMid - 0.14, zMid], [xEnd, yMid - 0.14, zMid], 0.038, 0.089)
      }

      let idx = 0
      for (let rx = xStart; rx <= xEnd + 0.05; rx += OC) {
        const cx = Math.min(rx, xEnd)
        // Clip shed ceiling joists cleanly outside any overlapping vaulted ceiling
        const wJoistA = rotPt([cx, yBase + 0.06, zHigh])
        const wJoistB = rotPt([cx, yBase + 0.06, zLowWall])
        for (const [ja, jb] of clipWorldSegOutsideVaults(wJoistA, wJoistB, shedVaults, 0.25)) {
          addSegMember({
            role: 'ceiling-joist',
            system: 'standard-roof',
            visualBucket: 'plate-joist-brace',
            materialClass: 'syp-2x8',
            nominalSize: '2x6',
            start: ja,
            end: jb,
            widthM: 0.038,
            depthM: 0.16,
            sourceNodeId: segId,
          })
        }
        pushRoofSeg('common-rafter', 'standard-roof', 'stud-rafter', 'syp-2x8', '2x6', [cx, yHigh - 0.05, zHigh], [cx, yLowEave - 0.05, zLowEave], 0.038, 0.16)
        if (!meta.openSides && idx % 3 === 0 && cx > xStart + 0.25 && cx < xEnd - 0.25) {
          if (isShedSegClear([cx, yBase + 0.12, zMid], [cx, yHigh - 0.14, zHigh], 0.089)) {
            pushRoofSeg('truss-web', 'standard-roof', 'plate-joist-brace', 'spf-2x4', '2x4', [cx, yBase + 0.12, zMid], [cx, yHigh - 0.14, zHigh], 0.038, 0.089)
          }
        }
        idx++
      }

      if (!meta.openSides) {
        for (const gx of [xStart, xEnd]) {
          for (let frac = 0.15; frac <= 0.85; frac += 0.18) {
            const gz = zLowWall + (zHigh - zLowWall) * frac
            const topY = yLowWall + rise * frac - 0.08
            if (topY > yBase + 0.18) {
              pushRoofSeg('gable-stud', 'standard-roof', 'stud-rafter', 'spf-2x4', '2x4', [gx, yBase + 0.08, gz], [gx, topY, gz], 0.038, 0.089)
            }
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
    const coveredZs = coveredVaultCollarZs.get(vault.nodeId) ?? []
    const crossRanges = coveredVaultRafterRanges.get(vault.nodeId) ?? []

    // 4A. Cathedral Ceiling Rafters & Collar Ties @ 16" OC for every vault bay not already framed by a cross-gable
    for (let vz = vault.runMin + 0.16; vz <= vault.runMax - 0.12; vz += OC) {
      const band = getVaultFlatBandAtZ(vz, vault)
      const ctY = y0 + band.yPeakAtZ + 0.115
      const alreadyHasCollar = coveredZs.some((cz) => Math.abs(cz - vz) < OC * 0.55)
      const insideCrossGable = crossRanges.some((r) => vz >= r.zMin - 0.08 && vz <= r.zMax + 0.08)

      let westRafId: string | null = null
      let eastRafId: string | null = null
      if (!insideCrossGable) {
        // Sloped 2×8 cathedral ceiling rafters bearing on West & East 10'-5.5" side plates up to collar-tie breaks!
        westRafId = addSegMember({
          role: 'cathedral-rafter',
          system: 'vault-framing',
          visualBucket: 'stud-rafter',
          materialClass: 'syp-2x8',
          nominalSize: '2x8',
          start: [vault.spanMin, ySpring + 0.115, vz],
          end: [band.xLeft, ctY, vz],
          widthM: 0.038,
          depthM: 0.184,
          sourceNodeId: vault.nodeId,
          vaultId: vault.nodeId,
          codeRef: 'IRC R802.4',
        })
        eastRafId = addSegMember({
          role: 'cathedral-rafter',
          system: 'vault-framing',
          visualBucket: 'stud-rafter',
          materialClass: 'syp-2x8',
          nominalSize: '2x8',
          start: [vault.spanMax, ySpring + 0.115, vz],
          end: [band.xRight, ctY, vz],
          widthM: 0.038,
          depthM: 0.184,
          sourceNodeId: vault.nodeId,
          vaultId: vault.nodeId,
          codeRef: 'IRC R802.4',
        })
      }

      if (!alreadyHasCollar && band.xRight - band.xLeft > 0.25) {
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
          if (westRafId) addEdge('RESISTS_THRUST', ctId, westRafId)
          if (eastRafId) addEdge('RESISTS_THRUST', ctId, eastRafId)
          addHardware({
            sku: 'LSSU28',
            kind: 'sloped-hanger',
            position: [band.xLeft, ctY, vz],
            attachedMemberIds: [ctId, ...(westRafId ? [westRafId] : [])],
            sourceNodeId: vault.nodeId,
            vaultId: vault.nodeId,
            codeRef: 'IRC R802.3.1 / ESR-1545',
          })
          addHardware({
            sku: 'LSSU28',
            kind: 'sloped-hanger',
            position: [band.xRight, ctY, vz],
            attachedMemberIds: [ctId, ...(eastRafId ? [eastRafId] : [])],
            sourceNodeId: vault.nodeId,
            vaultId: vault.nodeId,
            codeRef: 'IRC R802.3.1 / ESR-1545',
          })
        }
      }
    }

    // 4B. West & East Clerestory Spandrel Walls (from 9'-0" base wall plate up to 10'-5.5" vaulted springline plate!)
    if (yPlate - yBase > 0.06) {
      const spandrelH = yPlate - yBase
      const studH = Math.max(0.08, spandrelH - 0.114)
      for (const sx of [vault.spanMin, vault.spanMax]) {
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
        addSegMember({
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
  // 5. SIMPSON HDU5 SHEAR-WALL HOLD-DOWNS AT PERIMETER CORNERS
  // =========================================================================
  const firstWallId = wallNodes[0]?.id ? String(wallNodes[0].id) : 'perimeter_shear'
  for (const [hx, hz] of opts.holdDownCorners ?? []) {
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
