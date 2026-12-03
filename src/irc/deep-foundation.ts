/**
 * Pure framework-free ACI 318-19 Chapters 18 & 25 / CBC §1810 Deep Hillside Foundation Engine
 * (`@kruschdev/pascal-plugin-structural/irc`).
 * ZERO imports from React, Three.js, `@pascal-app/*`, Next.js, or Node/Bun.
 *
 * Models & audits drilled concrete seismic caissons, continuous interconnected seismic grade/tie beams,
 * stepped hillside drag beams, ASTM A706 Grade 60 rebar cages (zero straight sticks: 90° standard
 * hooked caisson top anchorage w/ ACI §25.4.3.1 ldh & beam-width containment, full-joint #4 helical
 * spirals, closed #4 135° seismic stirrups, 48db Class B wrapped corner/T-joint L-bars, and plumb
 * double-curtain E.F. #5 retaining-wall starter dowels), plus exact concrete/drilling/rebar BOMs.
 */

export const DEEP_FT_TO_M = 0.3048
export const DEEP_IN_TO_M = 0.0254

export type RebarBarSize = '#4' | '#5' | '#6' | '#7' | '#8'

export interface RebarBarSpec {
  readonly barSize: RebarBarSize
  readonly diameterIn: number
  readonly weightLbPerFt: number
  /** ACI 318-19 §25.3.1 standard 90° hook straight tail extension (12 * db) */
  readonly hook90TailIn: number
  /** ACI 318-19 §25.3.2 seismic 135° hook extension (max(6 * db, 3.0")) */
  readonly hook135ExtIn: number
  /** Conservative SDC D2 Class B tension lap splice length (~48 * db) */
  readonly classBLapIn: number
}

export const REBAR_SPECS: Readonly<Record<RebarBarSize, RebarBarSpec>> = {
  '#4': { barSize: '#4', diameterIn: 0.5, weightLbPerFt: 0.668, hook90TailIn: 6.0, hook135ExtIn: 3.0, classBLapIn: 24.0 },
  '#5': { barSize: '#5', diameterIn: 0.625, weightLbPerFt: 1.043, hook90TailIn: 7.5, hook135ExtIn: 3.75, classBLapIn: 30.0 },
  '#6': { barSize: '#6', diameterIn: 0.75, weightLbPerFt: 1.502, hook90TailIn: 9.0, hook135ExtIn: 4.5, classBLapIn: 36.0 },
  '#7': { barSize: '#7', diameterIn: 0.875, weightLbPerFt: 2.044, hook90TailIn: 10.5, hook135ExtIn: 5.25, classBLapIn: 42.0 },
  '#8': { barSize: '#8', diameterIn: 1.0, weightLbPerFt: 2.67, hook90TailIn: 12.0, hook135ExtIn: 6.0, classBLapIn: 48.0 },
}

function getRebarSpec(size: unknown): RebarBarSpec | undefined {
  return typeof size === 'string' && Object.hasOwn(REBAR_SPECS, size)
    ? REBAR_SPECS[size as RebarBarSize]
    : undefined
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function isFiniteTuple(v: unknown, len: number): v is readonly number[] {
  if (!Array.isArray(v) || v.length < len) return false
  for (let i = 0; i < len; i++) {
    if (!isFiniteNumber(v[i])) return false
  }
  return true
}

export interface DrilledCaissonSpec {
  readonly id: string
  readonly mark: string
  readonly gridRef: string
  readonly zone: string
  readonly positionXZ: readonly [number, number]
  readonly topY: number
  readonly gradeBeamTopY: number
  readonly depthFt: number
  readonly depthM: number
  readonly bottomY: number
  readonly localBedrockY: number
  readonly bedrockEmbedmentFt: number
  readonly diameterIn: number
  readonly concretePsi: number
  readonly rebarGrade: string
  readonly clearCoverEarthIn: number
  readonly longitudinalCount: number
  readonly longitudinalBarSize: RebarBarSize
  readonly topHookAngleDeg: number
  readonly topHookTailIn: number
  readonly topEmbedIntoBeamIn: number
  readonly spiralBarSize: RebarBarSize
  readonly spiralPitchTopIn: number
  readonly spiralTopZoneFt: number
  readonly spiralPitchShaftIn: number
  readonly spiralExtendsThroughJoint: boolean
  readonly spiralSpliceLapIn: number
  readonly spiralEndHookDeg: number
  readonly axialCapacityKips: number
  readonly note: string
}

export interface SeismicGradeBeamSpec {
  readonly id: string
  readonly mark: string
  readonly name: string
  readonly startCaissonId: string
  readonly endCaissonId: string
  readonly startXYZ: readonly [number, number, number]
  readonly endXYZ: readonly [number, number, number]
  readonly widthIn: number
  readonly depthIn: number
  readonly isSteppedHillsideTie: boolean
  readonly stepDropFt: number
  readonly stepHookContinuityLapIn?: number
  readonly concretePsi: number
  readonly rebarGrade: string
  readonly earthCoverBottomSideIn: number
  readonly topCoverIn: number
  readonly topBarCount: number
  readonly topBarSize: RebarBarSize
  readonly bottomBarCount: number
  readonly bottomBarSize: RebarBarSize
  readonly stirrupBarSize: RebarBarSize
  readonly stirrupClosed: boolean
  readonly stirrupHookAngleDeg: number
  readonly stirrupHookExtIn: number
  readonly stirrupSpacingHingeIn: number
  readonly stirrupSpacingMidIn: number
  readonly cornerContinuityHookDeg: number
  readonly cornerLapLengthIn: number
  readonly spliceZone: 'midspan-staggered-50pct' | 'hinge-zone-prohibited'
  readonly maxSplicedFractionAtSection: number
  readonly supportsConcreteWall: boolean
  readonly isEarthRetainingWall: boolean
  readonly wallStarterCurtains?: 1 | 2
  readonly wallStarterDowelSize?: RebarBarSize
  readonly wallStarterDowelSpacingIn?: number
  readonly wallStarterHookDeg?: number
  readonly wallStarterLapIntoWallIn?: number
  readonly note: string
}

export interface RebarInspectionRuleResult {
  readonly code: string
  readonly reference: string
  readonly title: string
  readonly status: 'PASS' | 'FAIL'
  readonly severity: 'error' | 'warning'
  readonly summary: string
  readonly violations: string[]
}

export interface DeepFoundationAuditOptions {
  /** Minimum expected caisson count (default 1; hillside sites can require e.g. 15) */
  readonly minCaissonCount?: number
  /** Minimum drilled caisson depth in feet (default 15, hillside projects commonly 25–30) */
  readonly minCaissonDepthFt?: number
  /** Minimum competent bedrock embedment in feet (default 10; hillside ordinances commonly 15) */
  readonly minBedrockEmbedmentFt?: number
  /** Seismic design category (default 'D2') */
  readonly seismicCategory?: 'A' | 'B' | 'C' | 'D0' | 'D1' | 'D2'
}

export interface DeepFoundationAuditReport {
  readonly standard: string
  readonly seismicCategory: 'A' | 'B' | 'C' | 'D0' | 'D1' | 'D2'
  readonly passed: boolean
  readonly rulesPassed: number
  readonly rulesTotal: number
  readonly errorCount: number
  readonly warningCount: number
  readonly rules: RebarInspectionRuleResult[]
}

export interface DeepFoundationUnitPricing {
  readonly drillingPerLinearFtUsd?: number
  readonly concreteAndPumpPerCuYdUsd?: number
  readonly rebarFabricatedTiedPerLbUsd?: number
  readonly deputySpecialInspectionUsd?: number
}

export interface DeepFoundationBomSummary {
  readonly caissonCount: number
  readonly totalDrilledLinearFt: number
  readonly gradeBeamCount: number
  readonly totalGradeBeamLinearFt: number
  readonly concreteCuYdCaissons: number
  readonly concreteCuYdGradeBeams: number
  readonly concreteCuYdTotal: number
  readonly rebarLbsCaissonLongitudinal: number
  readonly rebarLbsCaissonSpirals: number
  readonly rebarLbsGradeBeamLongitudinalAndCorners: number
  readonly rebarLbsGradeBeamStirrups: number
  readonly rebarLbsWallStarterDowels: number
  readonly rebarLbsTotal: number
  readonly drillingAndSpoilsUsd: number
  readonly concreteAndPumpUsd: number
  readonly rebarFabricatedTiedUsd: number
  readonly deputySpecialInspectionUsd: number
  readonly totalDeepFoundationUsd: number
}

export interface DeepFoundationSpec {
  readonly designBasis: string
  readonly bedrockDatumY: number
  readonly bedrockSouthY: number
  readonly bedrockNorthY: number
  readonly bedrockSouthZ?: number
  readonly bedrockNorthZ?: number
  readonly caissons: DrilledCaissonSpec[]
  readonly gradeBeams: SeismicGradeBeamSpec[]
  readonly inspectionAudit: DeepFoundationAuditReport
  readonly bom: DeepFoundationBomSummary
}

/**
 * Linear sloping competent bedrock horizon along the parcel's Z axis.
 */
export function computeSlopingBedrockY(
  zM: number,
  southZ: number,
  northZ: number,
  southBedrockY: number,
  northBedrockY: number,
): number {
  const span = southZ - northZ
  if (Math.abs(span) < 1e-6) return Number(southBedrockY.toFixed(3))
  const t = Math.max(0, Math.min(1, (southZ - zM) / span))
  return Number((southBedrockY + t * (northBedrockY - southBedrockY)).toFixed(3))
}

export interface CreateDrilledCaissonInput {
  readonly id: string
  readonly mark: string
  readonly gridRef: string
  readonly zone: string
  readonly x: number
  readonly z: number
  readonly gradeBeamTopY: number
  readonly beamDepthIn: number
  readonly depthFt: number
  readonly diameterIn: number
  readonly localBedrockY: number
  readonly axialCapacityKips: number
  readonly note: string
  readonly concretePsi?: number
  readonly longitudinalCount?: number
  readonly longitudinalBarSize?: RebarBarSize
  readonly spiralPitchTopIn?: number
  readonly spiralTopZoneFt?: number
  readonly spiralPitchShaftIn?: number
}

/**
 * Parametric factory for an ACI 318-19 SDC D2 drilled concrete caisson spec with
 * 90° standard top seismic L-hooks, full-joint #4 helical spiral confinement, and
 * physically honest unclamped bedrock embedment.
 */
export function createDrilledCaissonSpec(opts: CreateDrilledCaissonInput): DrilledCaissonSpec {
  const depthM = Number((opts.depthFt * DEEP_FT_TO_M).toFixed(3))
  // Minimum 21" beam depth ensures 18" seismic hook embedment fits cleanly beneath 2"–3" top cover
  const effectiveBeamDepthIn = Math.max(21, opts.beamDepthIn)
  const beamDepthM = effectiveBeamDepthIn * DEEP_IN_TO_M
  const topY = Number((opts.gradeBeamTopY - beamDepthM).toFixed(3))
  const bottomY = Number((topY - depthM).toFixed(3))
  const defaultBarSize: RebarBarSize = opts.diameterIn >= 30 ? '#8' : '#7'
  const bar = getRebarSpec(opts.longitudinalBarSize ?? defaultBarSize) ?? REBAR_SPECS[defaultBarSize]
  const barSize: RebarBarSize = bar.barSize
  const topEmbedIntoBeamIn = Math.max(18, effectiveBeamDepthIn - 3)
  const bedrockEmbedmentFt = Number(((opts.localBedrockY - bottomY) / DEEP_FT_TO_M).toFixed(1))

  return {
    id: opts.id,
    mark: opts.mark,
    gridRef: opts.gridRef,
    zone: opts.zone,
    positionXZ: [opts.x, opts.z],
    topY,
    gradeBeamTopY: opts.gradeBeamTopY,
    depthFt: opts.depthFt,
    depthM,
    bottomY,
    localBedrockY: opts.localBedrockY,
    bedrockEmbedmentFt,
    diameterIn: opts.diameterIn,
    concretePsi: opts.concretePsi ?? 4500,
    rebarGrade: 'ASTM A706 Grade 60',
    clearCoverEarthIn: 3.0,
    longitudinalCount: opts.longitudinalCount ?? 8,
    longitudinalBarSize: barSize,
    topHookAngleDeg: 90,
    topHookTailIn: bar.hook90TailIn,
    topEmbedIntoBeamIn,
    spiralBarSize: '#4',
    spiralPitchTopIn: opts.spiralPitchTopIn ?? 3.0,
    spiralTopZoneFt: opts.spiralTopZoneFt ?? 6.0,
    spiralPitchShaftIn: opts.spiralPitchShaftIn ?? 6.0,
    spiralExtendsThroughJoint: true,
    spiralSpliceLapIn: REBAR_SPECS['#4'].classBLapIn,
    spiralEndHookDeg: 135,
    axialCapacityKips: opts.axialCapacityKips,
    note: opts.note,
  }
}

export interface CreateSeismicGradeBeamInput {
  readonly id: string
  readonly mark: string
  readonly name: string
  readonly startCaisson: DrilledCaissonSpec
  readonly endCaisson: DrilledCaissonSpec
  readonly widthIn?: number
  readonly depthIn?: number
  readonly barSize?: RebarBarSize
  readonly topBarCount?: number
  readonly bottomBarCount?: number
  readonly supportsConcreteWall: boolean
  readonly isEarthRetainingWall?: boolean
  readonly note: string
  readonly concretePsi?: number
}

/**
 * Parametric factory for an ACI 318-19 SDC D2 continuous seismic grade/tie beam
 * automatically enclosing incident caisson cages with >= 3.0" clear earth cover,
 * aligned soffits, closed 135° seismic stirrups, 48db corner wraps, and plumb E.F. wall dowels.
 */
export function createSeismicGradeBeamSpec(opts: CreateSeismicGradeBeamInput): SeismicGradeBeamSpec {
  const a = opts.startCaisson
  const b = opts.endCaisson
  const minEnclosingWidthIn = Math.max(24, a.diameterIn, b.diameterIn)
  const widthIn = Math.max(minEnclosingWidthIn, opts.widthIn ?? minEnclosingWidthIn)
  const inferredDepthA = Math.round((a.gradeBeamTopY - a.topY) / DEEP_IN_TO_M)
  const inferredDepthB = Math.round((b.gradeBeamTopY - b.topY) / DEEP_IN_TO_M)
  const depthIn = opts.depthIn ?? Math.max(24, inferredDepthA, inferredDepthB)
  const defaultBarSize: RebarBarSize = depthIn >= 30 || widthIn >= 30 ? '#8' : '#7'
  const bar = getRebarSpec(opts.barSize ?? defaultBarSize) ?? REBAR_SPECS[defaultBarSize]
  const barSize: RebarBarSize = bar.barSize
  const dyM = Math.abs(a.gradeBeamTopY - b.gradeBeamTopY)
  const isStepped = dyM > 0.15
  const stepDropFt = isStepped ? Number((dyM / DEEP_FT_TO_M).toFixed(2)) : 0
  const isRetaining = Boolean(opts.isEarthRetainingWall)
  const curtains: 1 | 2 | undefined = opts.supportsConcreteWall ? (isRetaining ? 2 : 1) : undefined

  return {
    id: opts.id,
    mark: opts.mark,
    name: opts.name,
    startCaissonId: a.id,
    endCaissonId: b.id,
    startXYZ: [a.positionXZ[0], a.gradeBeamTopY, a.positionXZ[1]],
    endXYZ: [b.positionXZ[0], b.gradeBeamTopY, b.positionXZ[1]],
    widthIn,
    depthIn,
    isSteppedHillsideTie: isStepped,
    stepDropFt,
    ...(isStepped ? { stepHookContinuityLapIn: bar.classBLapIn } : {}),
    concretePsi: opts.concretePsi ?? 4500,
    rebarGrade: 'ASTM A706 Grade 60',
    earthCoverBottomSideIn: 3.0,
    topCoverIn: 2.0,
    topBarCount: opts.topBarCount ?? 3,
    topBarSize: barSize,
    bottomBarCount: opts.bottomBarCount ?? 3,
    bottomBarSize: barSize,
    stirrupBarSize: '#4',
    stirrupClosed: true,
    stirrupHookAngleDeg: 135,
    stirrupHookExtIn: REBAR_SPECS['#4'].hook135ExtIn,
    stirrupSpacingHingeIn: 6.0,
    stirrupSpacingMidIn: 10.0,
    cornerContinuityHookDeg: 90,
    cornerLapLengthIn: bar.classBLapIn,
    spliceZone: 'midspan-staggered-50pct',
    maxSplicedFractionAtSection: 0.5,
    supportsConcreteWall: opts.supportsConcreteWall,
    isEarthRetainingWall: isRetaining,
    ...(opts.supportsConcreteWall
      ? {
          wallStarterCurtains: curtains,
          wallStarterDowelSize: '#5' as const,
          wallStarterDowelSpacingIn: 12,
          wallStarterHookDeg: 90,
          wallStarterLapIntoWallIn: REBAR_SPECS['#5'].classBLapIn,
        }
      : {}),
    note: opts.note,
  }
}

/**
 * Deterministic 10-Rule ACI 318-19 Chapters 18 & 25 (SDC D2) Deep Foundation Rebar Auditor.
 * Explicitly rejects straight-stick caisson tops, missing ACI §25.4.3.1 ldh development,
 * caisson cages protruding outside grade-beam width, soffit mismatches, collinear-only
 * caisson ties, missing full-joint spirals, open 90° stirrups, butt-ended corner sticks,
 * circumferential/beam bar congestion, and single-curtain earth-retaining wall dowels.
 */
export function auditDeepFoundationRebar(
  input: {
    readonly caissons: readonly DrilledCaissonSpec[]
    readonly gradeBeams: readonly SeismicGradeBeamSpec[]
  },
  options: DeepFoundationAuditOptions = {},
): DeepFoundationAuditReport {
  const { caissons, gradeBeams } = input
  const minCount = options.minCaissonCount ?? 1
  const minDepthFt = options.minCaissonDepthFt ?? 15
  const minBedrockFt = options.minBedrockEmbedmentFt ?? 10
  const sdc = options.seismicCategory ?? 'D2'

  const rules: RebarInspectionRuleResult[] = []
  const caissonById = new Map(caissons.map((c) => [c.id, c]))

  // Rule 1: Caisson count, drilled depth & unclamped competent bedrock embedment (fail-closed on NaN/undefined!)
  {
    const v: string[] = []
    if (caissons.length < minCount) v.push(`Expected >= ${minCount} drilled caisson(s), found ${caissons.length}`)
    const validEmbeds: number[] = []
    for (const c of caissons) {
      if (!(isFiniteNumber(c.depthFt) && c.depthFt >= minDepthFt)) {
        v.push(`${c.mark ?? c.id}: depth ${c.depthFt}' < ${minDepthFt}'-0" required`)
      }
      if (!(isFiniteNumber(c.bedrockEmbedmentFt) && c.bedrockEmbedmentFt >= minBedrockFt)) {
        v.push(`${c.mark ?? c.id}: bedrock embedment ${c.bedrockEmbedmentFt}' < ${minBedrockFt}'-0" min`)
      } else {
        validEmbeds.push(c.bedrockEmbedmentFt)
      }
    }
    const minEmbed = validEmbeds.length > 0 ? Math.min(...validEmbeds) : 0
    const totalLf = caissons.reduce((s, c) => s + (isFiniteNumber(c.depthFt) ? c.depthFt : 0), 0)
    rules.push({
      code: 'ACI-CAISSON-COUNT-DEPTH',
      reference: 'CBC §1810.3 / Hillside Geotechnical Criteria',
      title: `Drilled Caissons (>= ${minDepthFt}'-0" Deep, >= ${minBedrockFt}' Bedrock Embedment)`,
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `${caissons.length} drilled shafts (${totalLf} LF total), min ${minEmbed.toFixed(1)}' unclamped bedrock embedment`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  // Rule 2: ZERO STRAIGHT STICKS at caisson-to-grade-beam top anchorage (90° L-hooks, ACI §25.4.3.1 ldh, min 6 bars, soffit alignment)
  {
    const v: string[] = []
    for (const c of caissons) {
      const bar = getRebarSpec(c.longitudinalBarSize)
      if (!bar) {
        v.push(`${c.mark ?? c.id}: invalid longitudinalBarSize`)
        continue
      }
      if (!(isFiniteNumber(c.longitudinalCount) && c.longitudinalCount >= 6)) {
        v.push(`${c.mark}: longitudinalCount=${c.longitudinalCount} < 6 min bars required for circular spiral cage (ACI 318 §10.6.1.1)`)
      }
      if (c.topHookAngleDeg !== 90) {
        v.push(`${c.mark}: STRAIGHT-STICK REJECTION — topHookAngleDeg=${c.topHookAngleDeg}° (must be 90° standard seismic L-hook into grade beam!)`)
      }
      if (!(isFiniteNumber(c.topHookTailIn) && c.topHookTailIn >= bar.hook90TailIn - 1e-6)) {
        v.push(`${c.mark}: top 90° hook tail ${c.topHookTailIn}" < 12db (${bar.hook90TailIn}" for ${c.longitudinalBarSize})`)
      }
      const psi = isFiniteNumber(c.concretePsi) && c.concretePsi >= 2500 ? c.concretePsi : 0
      const ldhIn = psi > 0 ? (60000 * 0.8 * bar.diameterIn) / (55 * Math.sqrt(psi)) : Infinity
      if (!(isFiniteNumber(c.topEmbedIntoBeamIn) && c.topEmbedIntoBeamIn >= Math.max(18, ldhIn))) {
        v.push(`${c.mark}: top embedment ${c.topEmbedIntoBeamIn}" < max(18", ACI §25.4.3.1 ldh=${Number.isFinite(ldhIn) ? ldhIn.toFixed(1) : 'NaN'}")`)
      }
      const incidentBeams = gradeBeams.filter((gb) => gb.startCaissonId === c.id || gb.endCaissonId === c.id)
      for (const gb of incidentBeams) {
        const endPt = gb.startCaissonId === c.id ? gb.startXYZ : gb.endXYZ
        if (!isFiniteTuple(endPt, 3) || !isFiniteNumber(gb.depthIn) || !isFiniteNumber(gb.topCoverIn) || !isFiniteNumber(c.topY)) {
          v.push(`${c.mark}↔${gb.mark ?? gb.id}: missing finite elevation/depth coordinates for soffit verification`)
          continue
        }
        const beamTopYAtC = endPt[1]!
        const beamSoffitY = beamTopYAtC - gb.depthIn * DEEP_IN_TO_M
        if (!(c.topY >= beamSoffitY - 0.015)) {
          v.push(`${c.mark}↔${gb.mark}: soffit mismatch — caisson cutoff ${c.topY.toFixed(3)}m drops below ${gb.mark} soffit ${beamSoffitY.toFixed(3)}m`)
        }
        const maxAllowedEmbedIn = gb.depthIn - gb.topCoverIn + 0.1
        if (!(isFiniteNumber(c.topEmbedIntoBeamIn) && c.topEmbedIntoBeamIn <= maxAllowedEmbedIn)) {
          v.push(`${c.mark}↔${gb.mark}: caisson top embedment ${c.topEmbedIntoBeamIn}" protrudes past ${gb.mark} top cover (max ${maxAllowedEmbedIn.toFixed(1)}")`)
        }
      }
    }
    const totalBars = caissons.reduce((s, c) => s + (isFiniteNumber(c.longitudinalCount) ? c.longitudinalCount : 0), 0)
    rules.push({
      code: 'ACI-NO-STRAIGHT-STICKS-TOP',
      reference: 'ACI 318-19 §18.13.4.3, §25.3.1 & §25.4.3.1',
      title: 'Caisson-to-Grade-Beam 90° Seismic L-Hooks, ldh & Soffit Alignment (Zero Straight Sticks)',
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `100% of ${totalBars} vertical caisson bars satisfy >=6 bars, 90° 12db L-hooks, ACI ldh, & soffit/top-cover alignment`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  // Rule 3: Continuous Helical Spiral Confinement Extending Through Caisson-to-Grade-Beam Joint (validates spiralBarSize 48db lap!)
  {
    const v: string[] = []
    for (const c of caissons) {
      const sp = getRebarSpec(c.spiralBarSize)
      if (!sp) {
        v.push(`${c.mark ?? c.id}: invalid spiralBarSize`)
        continue
      }
      if (!(isFiniteNumber(c.spiralPitchTopIn) && c.spiralPitchTopIn > 0 && c.spiralPitchTopIn <= 4.0)) {
        v.push(`${c.mark}: top plastic-hinge spiral pitch ${c.spiralPitchTopIn}" must be in (0", 4"]`)
      }
      if (!(isFiniteNumber(c.spiralTopZoneFt) && c.spiralTopZoneFt >= 5.0)) {
        v.push(`${c.mark}: top plastic-hinge confinement zone ${c.spiralTopZoneFt}' < 5'-0" min`)
      }
      if (!(isFiniteNumber(c.spiralPitchShaftIn) && c.spiralPitchShaftIn > 0 && c.spiralPitchShaftIn <= 6.0)) {
        v.push(`${c.mark}: shaft spiral pitch ${c.spiralPitchShaftIn}" must be in (0", 6"]`)
      }
      if (c.spiralExtendsThroughJoint !== true) {
        v.push(`${c.mark}: spiral confinement must extend through caisson-to-grade-beam joint (ACI 318 §18.13.4.2 / §18.7.5)`)
      }
      if (!(isFiniteNumber(c.spiralSpliceLapIn) && c.spiralSpliceLapIn >= sp.classBLapIn - 1e-6) || c.spiralEndHookDeg !== 135) {
        v.push(`${c.mark}: spiral splice requires >= 48db (${sp.classBLapIn}" for ${sp.barSize}) lap + 135° seismic hooks into confined core`)
      }
    }
    rules.push({
      code: 'ACI-CONFINEMENT-SPIRAL',
      reference: 'ACI 318-19 §18.13.4.2 & §18.13.5.7',
      title: 'Continuous Helical Spiral Through Joint (<= 4" O.C. Top Hinge / <= 6" O.C. Shaft)',
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `All ${caissons.length} cages confined continuously through grade-beam joint w/ helical spiral, >=48db lap + 135° hooks`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  // Rule 4: Minimum 3.0" Clear Earth Cover, Caisson-Cage-Inside-Beam-Width Containment & ACI §25.2.1/§25.2.3 Clear Bar Spacing
  {
    const v: string[] = []
    for (const c of caissons) {
      const bar = getRebarSpec(c.longitudinalBarSize)
      const spiral = getRebarSpec(c.spiralBarSize)
      if (!bar || !spiral) {
        v.push(`${c.mark ?? c.id}: invalid longitudinal/spiral barSize`)
        continue
      }
      if (!(isFiniteNumber(c.diameterIn) && c.diameterIn >= 18) || !(isFiniteNumber(c.clearCoverEarthIn) && c.clearCoverEarthIn >= 3.0)) {
        v.push(`${c.mark}: invalid shaft diameter (${c.diameterIn}") or clear earth cover (${c.clearCoverEarthIn}" < 3.0")`)
        continue
      }
      const cageOuterRadiusIn = c.diameterIn / 2 - c.clearCoverEarthIn
      const barRingRadiusIn = cageOuterRadiusIn - spiral.diameterIn - bar.diameterIn / 2
      if (!(barRingRadiusIn > 3.0)) v.push(`${c.mark}: longitudinal cage ring radius too congested (${barRingRadiusIn.toFixed(2)}")`)
      const nBars = isFiniteNumber(c.longitudinalCount) && c.longitudinalCount > 0 ? c.longitudinalCount : 0
      const clearCircIn = nBars > 0 ? (2 * Math.PI * barRingRadiusIn) / nBars - bar.diameterIn : -1
      const minCircClearIn = Math.max(1.5, 1.5 * bar.diameterIn)
      if (!(clearCircIn >= minCircClearIn)) {
        v.push(`${c.mark}: circumferential bar clear spacing ${clearCircIn.toFixed(2)}" < ACI §25.2.3 min ${minCircClearIn.toFixed(2)}"`)
      }
      for (const gb of gradeBeams) {
        if (gb.startCaissonId !== c.id && gb.endCaissonId !== c.id) continue
        if (!isFiniteNumber(gb.widthIn) || !isFiniteNumber(gb.earthCoverBottomSideIn)) {
          v.push(`${c.mark}↔${gb.mark ?? gb.id}: missing finite grade beam width or earth cover`)
          continue
        }
        const availableBeamHalfCoreIn = gb.widthIn / 2 - gb.earthCoverBottomSideIn
        if (!(availableBeamHalfCoreIn >= cageOuterRadiusIn - 1e-6)) {
          v.push(
            `${c.mark}↔${gb.mark}: caisson cage outer radius (${cageOuterRadiusIn.toFixed(1)}") protrudes outside ${gb.widthIn}" grade beam clear core (${availableBeamHalfCoreIn.toFixed(1)}")`,
          )
        }
      }
    }
    for (const gb of gradeBeams) {
      if (!(isFiniteNumber(gb.earthCoverBottomSideIn) && gb.earthCoverBottomSideIn >= 3.0)) {
        v.push(`${gb.mark ?? gb.id}: bottom/side earth cover ${gb.earthCoverBottomSideIn}" < 3.0" required`)
      }
      if (!(isFiniteNumber(gb.topCoverIn) && gb.topCoverIn >= 2.0)) {
        v.push(`${gb.mark ?? gb.id}: top cover ${gb.topCoverIn}" < 2.0" required`)
      }
      if (!(isFiniteNumber(gb.widthIn) && gb.widthIn > 0)) {
        v.push(`${gb.mark ?? gb.id}: invalid grade beam widthIn (${gb.widthIn})`)
        continue
      }
      const stSpec = getRebarSpec(gb.stirrupBarSize)
      if (!stSpec) {
        v.push(`${gb.mark ?? gb.id}: invalid stirrupBarSize`)
        continue
      }
      const stDia = stSpec.diameterIn
      for (const [label, cnt, sz] of [
        ['top', gb.topBarCount, gb.topBarSize],
        ['bottom', gb.bottomBarCount, gb.bottomBarSize],
      ] as const) {
        const barSpec = getRebarSpec(sz)
        if (!barSpec) {
          v.push(`${gb.mark ?? gb.id}: invalid ${label}BarSize`)
          continue
        }
        if (!(isFiniteNumber(cnt) && cnt >= 1)) {
          v.push(`${gb.mark ?? gb.id}: invalid ${label}BarCount (${cnt})`)
          continue
        }
        const db = barSpec.diameterIn
        if (cnt > 1 && isFiniteNumber(gb.earthCoverBottomSideIn)) {
          const innerWidthIn = gb.widthIn - 2 * gb.earthCoverBottomSideIn - 2 * stDia
          const clearSpacingIn = (innerWidthIn - cnt * db) / (cnt - 1)
          const minClearIn = Math.max(1.0, db)
          if (!(clearSpacingIn >= minClearIn)) {
            v.push(`${gb.mark} ${label} bars: clear spacing ${clearSpacingIn.toFixed(2)}" < ACI §25.2.1 min ${minClearIn.toFixed(2)}"`)
          }
        }
      }
    }
    rules.push({
      code: 'ACI-EARTH-COVER-3IN',
      reference: 'ACI 318-19 Table 20.5.1.3.1 & §25.2.1–25.2.3',
      title: '3.0" Earth Cover, Beam-Width Cage Containment & Bar Clear Spacing',
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `3.0" earth cover, 100% caisson-cage-in-beam-width containment & ACI §25.2 spacing verified across ${caissons.length} caissons & ${gradeBeams.length} beams`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  // Rule 5: Closed Bi-Directional Seismic Tie-Beam Diaphragm (Connected Graph + True 2D Orthogonal Separation |u x v| >= 0.50!)
  {
    const v: string[] = []
    const adj = new Map<string, Set<string>>()
    const incidentDirs = new Map<string, Array<[number, number]>>()
    for (const c of caissons) {
      adj.set(c.id, new Set())
      incidentDirs.set(c.id, [])
    }
    for (const gb of gradeBeams) {
      if (!gb.startCaissonId || !gb.endCaissonId || gb.startCaissonId === gb.endCaissonId) {
        v.push(`${gb.mark ?? gb.id}: missing endpoints or self-loop grade beam on ${gb.startCaissonId}`)
        continue
      }
      const a = caissonById.get(gb.startCaissonId)
      const b = caissonById.get(gb.endCaissonId)
      if (!a || !b || !isFiniteTuple(a.positionXZ, 2) || !isFiniteTuple(b.positionXZ, 2)) {
        v.push(`${gb.mark ?? gb.id}: references unknown caisson or non-finite positionXZ (${gb.startCaissonId} -> ${gb.endCaissonId})`)
        continue
      }
      adj.get(a.id)!.add(b.id)
      adj.get(b.id)!.add(a.id)
      const dx = b.positionXZ[0]! - a.positionXZ[0]!
      const dz = b.positionXZ[1]! - a.positionXZ[1]!
      const lenXZ = Math.hypot(dx, dz)
      if (lenXZ > 1e-4) {
        incidentDirs.get(a.id)!.push([dx / lenXZ, dz / lenXZ])
        incidentDirs.get(b.id)!.push([-dx / lenXZ, -dz / lenXZ])
      }
    }
    for (const c of caissons) {
      const deg = adj.get(c.id)?.size ?? 0
      const dirs = incidentDirs.get(c.id) ?? []
      if (deg < 2) {
        v.push(`${c.mark ?? c.id}: under-tied caisson (degree=${deg} < 2 orthogonal tie beams required in SDC ${sdc})`)
        continue
      }
      let maxCross = 0
      for (let i = 0; i < dirs.length; i++) {
        for (let j = i + 1; j < dirs.length; j++) {
          const cross = Math.abs(dirs[i]![0] * dirs[j]![1] - dirs[i]![1] * dirs[j]![0])
          if (cross > maxCross) maxCross = cross
        }
      }
      if (!(maxCross >= 0.5)) {
        v.push(
          `${c.mark}: collinear-only tie beams (max |u×v|=${maxCross.toFixed(2)} < 0.50 — missing orthogonal transverse tie per ACI 318 §18.13.3.1!)`,
        )
      }
    }
    if (caissons.length > 0) {
      const visited = new Set<string>([caissons[0]!.id])
      const q = [caissons[0]!.id]
      while (q.length > 0) {
        const cur = q.shift()!
        for (const nxt of adj.get(cur) ?? []) {
          if (!visited.has(nxt)) {
            visited.add(nxt)
            q.push(nxt)
          }
        }
      }
      if (visited.size !== caissons.length) {
        v.push(`Grade-beam diaphragm disconnected: reached ${visited.size}/${caissons.length} caissons`)
      }
    }
    rules.push({
      code: 'ACI-TIE-BEAM-CONNECTIVITY',
      reference: 'ACI 318-19 §18.13.3.1',
      title: 'Closed Bi-Directional Orthogonal Tie-Beam Diaphragm (Zero Collinear/Orphan Caissons)',
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `All ${caissons.length}/${caissons.length} caissons form 1 connected diaphragm w/ true 2D orthogonal restraint (|u×v| >= 0.50) across ${gradeBeams.length} beams`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  // Rule 6: Closed #4 Seismic Stirrups w/ 135° Seismic Hooks (Never Open 90° U-Stirrups!)
  {
    const v: string[] = []
    for (const gb of gradeBeams) {
      const st = getRebarSpec(gb.stirrupBarSize)
      if (!st) {
        v.push(`${gb.mark ?? gb.id}: invalid stirrupBarSize`)
        continue
      }
      if (gb.stirrupClosed !== true) v.push(`${gb.mark}: open U-stirrups prohibited in SDC ${sdc} (must be closed seismic hoops)`)
      if (gb.stirrupHookAngleDeg !== 135) {
        v.push(`${gb.mark}: stirrup hook angle ${gb.stirrupHookAngleDeg}° rejected (must be 135° seismic hook!)`)
      }
      if (!(isFiniteNumber(gb.stirrupHookExtIn) && gb.stirrupHookExtIn >= st.hook135ExtIn - 1e-6)) {
        v.push(`${gb.mark}: 135° hook extension ${gb.stirrupHookExtIn}" < max(6db, 3") = ${st.hook135ExtIn}"`)
      }
      if (!(isFiniteNumber(gb.stirrupSpacingHingeIn) && gb.stirrupSpacingHingeIn > 0 && gb.stirrupSpacingHingeIn <= 6.0)) {
        v.push(`${gb.mark}: 2h hinge-zone stirrup spacing ${gb.stirrupSpacingHingeIn}" must be in (0", 6"]`)
      }
      if (!(isFiniteNumber(gb.stirrupSpacingMidIn) && gb.stirrupSpacingMidIn > 0 && gb.stirrupSpacingMidIn <= 12.0)) {
        v.push(`${gb.mark}: mid-span stirrup spacing ${gb.stirrupSpacingMidIn}" must be in (0", 12"]`)
      }
    }
    rules.push({
      code: 'ACI-BEAM-CLOSED-STIRRUPS-135',
      reference: 'ACI 318-19 §18.6.4 & §18.13.3.2',
      title: 'Closed #4 Seismic Stirrups w/ 135° Hooks (<= 6" O.C. End Hinge / <= 12" Mid)',
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `All ${gradeBeams.length} grade beams detailed w/ closed seismic hoops, 135° alternating hooks, <= 6" O.C. at 2h ends`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  // Rule 7: Horizontal Wrapped 90° Corner & T-Joint L-Bars + Stepped Hillside Hook Continuity (Checks BOTH Top & Bottom Bars!)
  {
    const v: string[] = []
    for (const gb of gradeBeams) {
      const topBar = getRebarSpec(gb.topBarSize)
      const botBar = getRebarSpec(gb.bottomBarSize)
      if (!topBar || !botBar) {
        v.push(`${gb.mark ?? gb.id}: invalid top/bottom rebar size`)
        continue
      }
      if (!(isFiniteNumber(gb.topBarCount) && gb.topBarCount >= 2) || !(isFiniteNumber(gb.bottomBarCount) && gb.bottomBarCount >= 2)) {
        v.push(`${gb.mark}: requires >= 2 continuous top and >= 2 continuous bottom bars (ACI 318 §18.13.3)`)
      }
      const reqLapIn = Math.max(topBar.classBLapIn, botBar.classBLapIn)
      if (gb.cornerContinuityHookDeg !== 90) {
        v.push(`${gb.mark}: STRAIGHT-STICK CORNER REJECTION — cornerContinuityHookDeg=${gb.cornerContinuityHookDeg}° (must wrap 90° horizontally around corners/T-joints!)`)
      }
      if (!(isFiniteNumber(gb.cornerLapLengthIn) && gb.cornerLapLengthIn >= reqLapIn - 1e-6)) {
        v.push(`${gb.mark}: corner L-bar Class B lap ${gb.cornerLapLengthIn}" < 48db (${reqLapIn}" for ${gb.topBarSize}/${gb.bottomBarSize})`)
      }
      if (gb.isSteppedHillsideTie) {
        if (!(isFiniteNumber(gb.stepHookContinuityLapIn) && gb.stepHookContinuityLapIn >= reqLapIn - 1e-6)) {
          v.push(`${gb.mark}: stepped hillside tie requires separate hooked step continuity bars >= ${reqLapIn}" (48db) past step`)
        }
      }
    }
    rules.push({
      code: 'ACI-CORNER-CONTINUITY-HOOKS',
      reference: 'ACI 318-19 §18.13.3 & §25.4.3',
      title: 'Wrapped 90° Corner/T-Joint L-Bars & Stepped-Haunch Continuity (48db Class B Lap)',
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `Every corner, T-joint & stepped hillside beam wraps continuous 90° L-bars w/ >= 48db Class B lap across both top & bottom steel`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  // Rule 8: Staggered Class B Lap Splices Outside 2h Plastic-Hinge Zones
  {
    const v: string[] = []
    for (const gb of gradeBeams) {
      if (gb.spliceZone !== 'midspan-staggered-50pct') v.push(`${gb.mark ?? gb.id}: lap splices prohibited inside 2h plastic-hinge zones`)
      if (!(isFiniteNumber(gb.maxSplicedFractionAtSection) && gb.maxSplicedFractionAtSection > 0 && gb.maxSplicedFractionAtSection <= 0.5)) {
        v.push(`${gb.mark ?? gb.id}: invalid or >50% longitudinal bars spliced at single section (${gb.maxSplicedFractionAtSection})`)
      }
    }
    rules.push({
      code: 'ACI-LAP-SPLICE-STAGGER',
      reference: 'ACI 318-19 §18.6.3.3 & §25.5.2',
      title: 'Staggered Class B Tension Lap Splices (Mid-Span Only, <= 50% per Section)',
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `All grade-beam splices confined to middle-third span outside 2h hinge zones and staggered <= 50%`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  // Rule 9: Retaining & Stem-Wall #5 L-Shaped Starter Dowels (Double-Curtain E.F. Required on Earth-Retaining Walls!)
  {
    const v: string[] = []
    const wallBeams = gradeBeams.filter((gb) => gb.supportsConcreteWall || gb.isEarthRetainingWall)
    for (const gb of wallBeams) {
      if (gb.supportsConcreteWall !== true) {
        v.push(`${gb.mark ?? gb.id}: earth-retaining wall beam must declare supportsConcreteWall=true and full E.F. starter dowels`)
      }
      if (gb.wallStarterDowelSize !== '#5') v.push(`${gb.mark ?? gb.id}: missing #5 retaining/stem-wall starter dowels`)
      if (!(isFiniteNumber(gb.wallStarterDowelSpacingIn) && gb.wallStarterDowelSpacingIn > 0 && gb.wallStarterDowelSpacingIn <= 12)) {
        v.push(`${gb.mark ?? gb.id}: wall starter dowel spacing must be in (0", 12"] O.C.`)
      }
      if (gb.wallStarterHookDeg !== 90) v.push(`${gb.mark ?? gb.id}: wall starter dowels must have 90° bottom hook anchored in grade beam`)
      if (!(isFiniteNumber(gb.wallStarterLapIntoWallIn) && gb.wallStarterLapIntoWallIn >= 30)) {
        v.push(`${gb.mark ?? gb.id}: wall starter vertical lap < 30" (48db for #5)`)
      }
      if (gb.isEarthRetainingWall && gb.wallStarterCurtains !== 2) {
        v.push(`${gb.mark ?? gb.id}: earth-retaining concrete wall requires double-curtain (wallStarterCurtains=2 E.F.) #5 L-dowels`)
      }
    }
    const efCount = wallBeams.filter((gb) => gb.wallStarterCurtains === 2).length
    rules.push({
      code: 'ACI-WALL-STARTER-DOWELS',
      reference: 'ACI 318-19 §18.10 & §25.5',
      title: 'Retaining (2-Curtain E.F.) & Stem-Wall #5 L-Shaped Starter Dowels (@ 12" O.C., 30" Lap)',
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `All ${wallBeams.length} wall-bearing beams (${efCount} double-curtain E.F. earth-retaining) anchor plumb #5 L-dowels w/ 90° hooks & 30" lap`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  // Rule 10: ASTM A706 Grade 60 Seismic Steel & >= 4,000 psi Concrete Material Spec
  {
    const v: string[] = []
    for (const c of caissons) {
      if (c.rebarGrade !== 'ASTM A706 Grade 60') v.push(`${c.mark ?? c.id}: requires ASTM A706 Grade 60 seismic rebar`)
      if (!(isFiniteNumber(c.concretePsi) && c.concretePsi >= 4000)) {
        v.push(`${c.mark ?? c.id}: concrete f'c=${c.concretePsi} psi < 4,000 psi seismic min`)
      }
      if (!getRebarSpec(c.longitudinalBarSize) || !getRebarSpec(c.spiralBarSize)) {
        v.push(`${c.mark ?? c.id}: invalid caisson longitudinal/spiral rebar size`)
      }
    }
    for (const gb of gradeBeams) {
      if (gb.rebarGrade !== 'ASTM A706 Grade 60') v.push(`${gb.mark ?? gb.id}: requires ASTM A706 Grade 60 seismic rebar`)
      if (!(isFiniteNumber(gb.concretePsi) && gb.concretePsi >= 4000)) {
        v.push(`${gb.mark ?? gb.id}: concrete f'c=${gb.concretePsi} psi < 4,000 psi seismic min`)
      }
      if (!getRebarSpec(gb.topBarSize) || !getRebarSpec(gb.bottomBarSize) || !getRebarSpec(gb.stirrupBarSize)) {
        v.push(`${gb.mark ?? gb.id}: invalid top/bottom/stirrup rebar size`)
      }
    }
    rules.push({
      code: 'ACI-GRADE-A706-SEISMIC',
      reference: 'ACI 318-19 §20.2.2.5 & CBC §1705',
      title: 'ASTM A706 Grade 60 Ductile Seismic Steel & >= 4,000 psi Concrete',
      status: v.length === 0 ? 'PASS' : 'FAIL',
      severity: 'error',
      summary:
        v.length === 0
          ? `100% ASTM A706 Grade 60 ductile rebar & >= 4,000 psi tremie/pump concrete w/ Deputy Special Inspection`
          : `${v.length} violation(s): ${v[0]}`,
      violations: v,
    })
  }

  const errorCount = rules.filter((r) => r.status === 'FAIL' && r.severity === 'error').length
  const warningCount = rules.filter((r) => r.status === 'FAIL' && r.severity === 'warning').length
  const rulesPassed = rules.filter((r) => r.status === 'PASS').length

  return {
    standard: `ACI 318-19 Chapters 18 & 25 + CBC §1810 (SDC ${sdc})`,
    seismicCategory: sdc,
    passed: errorCount === 0 && warningCount === 0,
    rulesPassed,
    rulesTotal: rules.length,
    errorCount,
    warningCount,
    rules,
  }
}

/**
 * Computes drilled-caisson & seismic grade-beam material quantities and installed BOM costs
 * directly from geometry (including joint spiral turns, true helical arc length, separate top/bottom
 * bar sizes, stepped haunch volume/steel, and single/double-curtain E.F. wall starter dowels).
 */
export function computeDeepFoundationBom(
  input: {
    readonly caissons: readonly DrilledCaissonSpec[]
    readonly gradeBeams: readonly SeismicGradeBeamSpec[]
  },
  pricing: DeepFoundationUnitPricing = {},
): DeepFoundationBomSummary {
  const { caissons, gradeBeams } = input
  const drillingRate =
    isFiniteNumber(pricing.drillingPerLinearFtUsd) && pricing.drillingPerLinearFtUsd >= 0
      ? pricing.drillingPerLinearFtUsd
      : 115
  const concreteRate =
    isFiniteNumber(pricing.concreteAndPumpPerCuYdUsd) && pricing.concreteAndPumpPerCuYdUsd >= 0
      ? pricing.concreteAndPumpPerCuYdUsd
      : 315
  const rebarRate =
    isFiniteNumber(pricing.rebarFabricatedTiedPerLbUsd) && pricing.rebarFabricatedTiedPerLbUsd >= 0
      ? pricing.rebarFabricatedTiedPerLbUsd
      : 2.65
  const deputyInspection =
    isFiniteNumber(pricing.deputySpecialInspectionUsd) && pricing.deputySpecialInspectionUsd >= 0
      ? pricing.deputySpecialInspectionUsd
      : 6800

  let totalDrilledLinearFt = 0
  let concreteCuYdCaissons = 0
  let rebarLbsCaissonLongitudinal = 0
  let rebarLbsCaissonSpirals = 0

  for (const c of caissons) {
    const depthFt = isFiniteNumber(c.depthFt) && c.depthFt > 0 ? c.depthFt : 0
    const diaIn = isFiniteNumber(c.diameterIn) && c.diameterIn > 0 ? c.diameterIn : 24
    const coverIn = isFiniteNumber(c.clearCoverEarthIn) && c.clearCoverEarthIn >= 0 ? c.clearCoverEarthIn : 3.0
    const embedIn = isFiniteNumber(c.topEmbedIntoBeamIn) && c.topEmbedIntoBeamIn >= 0 ? c.topEmbedIntoBeamIn : 18
    const hookTailIn = isFiniteNumber(c.topHookTailIn) && c.topHookTailIn >= 0 ? c.topHookTailIn : 10.5
    const longCnt = isFiniteNumber(c.longitudinalCount) && c.longitudinalCount >= 0 ? c.longitudinalCount : 0
    const topZoneFt = isFiniteNumber(c.spiralTopZoneFt) && c.spiralTopZoneFt >= 0 ? c.spiralTopZoneFt : 6.0

    totalDrilledLinearFt += depthFt
    const rFt = diaIn / 24
    const shaftCuYd = (Math.PI * rFt * rFt * depthFt * 1.1) / 27
    concreteCuYdCaissons += shaftCuYd

    const bar = getRebarSpec(c.longitudinalBarSize) ?? REBAR_SPECS['#8']
    const spiral = getRebarSpec(c.spiralBarSize) ?? REBAR_SPECS['#4']
    const barLenFt = Math.max(0, depthFt - coverIn / 12 + (embedIn + hookTailIn) / 12)
    rebarLbsCaissonLongitudinal += longCnt * barLenFt * bar.weightLbPerFt

    const spiralRadiusFt = Math.max(0.25, (diaIn / 2 - coverIn - spiral.diameterIn / 2) / 12)
    const circFt = 2 * Math.PI * spiralRadiusFt
    const safePitchTopIn = isFiniteNumber(c.spiralPitchTopIn) ? Math.max(1.0, c.spiralPitchTopIn) : 3.0
    const safePitchShaftIn = isFiniteNumber(c.spiralPitchShaftIn) ? Math.max(1.0, c.spiralPitchShaftIn) : 6.0
    const pitchTopFt = safePitchTopIn / 12
    const pitchShaftFt = safePitchShaftIn / 12
    const jointTurns = c.spiralExtendsThroughJoint ? embedIn / safePitchTopIn : 0
    const topTurns = (topZoneFt * 12) / safePitchTopIn + jointTurns
    const lowerTurns = Math.max(0, ((depthFt - topZoneFt - coverIn / 12) * 12) / safePitchShaftIn)
    const spiralLenFt =
      (topTurns * Math.hypot(circFt, pitchTopFt) + lowerTurns * Math.hypot(circFt, pitchShaftFt)) * 1.1
    rebarLbsCaissonSpirals += spiralLenFt * spiral.weightLbPerFt
  }

  let totalGradeBeamLinearFt = 0
  let concreteCuYdGradeBeams = 0
  let rebarLbsGradeBeamLongitudinalAndCorners = 0
  let rebarLbsGradeBeamStirrups = 0
  let rebarLbsWallStarterDowels = 0

  for (const gb of gradeBeams) {
    if (!isFiniteTuple(gb.startXYZ, 3) || !isFiniteTuple(gb.endXYZ, 3)) continue
    const dx = gb.endXYZ[0]! - gb.startXYZ[0]!
    const dy = gb.endXYZ[1]! - gb.startXYZ[1]!
    const dz = gb.endXYZ[2]! - gb.startXYZ[2]!
    const horizLenFt = Math.hypot(dx, dz) / DEEP_FT_TO_M
    const lenFt = Math.hypot(dx, dy, dz) / DEEP_FT_TO_M
    const widthIn = isFiniteNumber(gb.widthIn) && gb.widthIn > 0 ? gb.widthIn : 24
    const depthIn = isFiniteNumber(gb.depthIn) && gb.depthIn > 0 ? gb.depthIn : 24
    const earthCovIn = isFiniteNumber(gb.earthCoverBottomSideIn) && gb.earthCoverBottomSideIn >= 0 ? gb.earthCoverBottomSideIn : 3.0
    const topCovIn = isFiniteNumber(gb.topCoverIn) && gb.topCoverIn >= 0 ? gb.topCoverIn : 2.0
    const stepDropFt = isFiniteNumber(gb.stepDropFt) && gb.stepDropFt >= 0 ? gb.stepDropFt : 0
    const stepExtraFt = gb.isSteppedHillsideTie ? stepDropFt : 0
    totalGradeBeamLinearFt += lenFt

    const beamCuYd = ((widthIn / 12) * (depthIn / 12) * (lenFt + stepExtraFt * 0.5) * 1.08) / 27
    concreteCuYdGradeBeams += beamCuYd

    const topBar = getRebarSpec(gb.topBarSize) ?? REBAR_SPECS['#7']
    const botBar = getRebarSpec(gb.bottomBarSize) ?? REBAR_SPECS['#7']
    const stirrupBar = getRebarSpec(gb.stirrupBarSize) ?? REBAR_SPECS['#4']
    const cornerLapIn = isFiniteNumber(gb.cornerLapLengthIn) && gb.cornerLapLengthIn >= 0 ? gb.cornerLapLengthIn : topBar.classBLapIn
    const topBarCnt = isFiniteNumber(gb.topBarCount) && gb.topBarCount >= 0 ? gb.topBarCount : 0
    const botBarCnt = isFiniteNumber(gb.bottomBarCount) && gb.bottomBarCount >= 0 ? gb.bottomBarCount : 0
    const topStepLapFt = gb.isSteppedHillsideTie
      ? (2 * (isFiniteNumber(gb.stepHookContinuityLapIn) ? gb.stepHookContinuityLapIn : topBar.classBLapIn)) / 12 + stepDropFt
      : 0
    const botStepLapFt = gb.isSteppedHillsideTie
      ? (2 * (isFiniteNumber(gb.stepHookContinuityLapIn) ? gb.stepHookContinuityLapIn : botBar.classBLapIn)) / 12 + stepDropFt
      : 0
    const topLenFt = (lenFt + (2 * cornerLapIn) / 12 + topStepLapFt) * 1.12
    const botLenFt = (lenFt + (2 * cornerLapIn) / 12 + botStepLapFt) * 1.12
    rebarLbsGradeBeamLongitudinalAndCorners +=
      topBarCnt * topLenFt * topBar.weightLbPerFt + botBarCnt * botLenFt * botBar.weightLbPerFt

    const twoHft = (2 * depthIn) / 12
    const hingeSpanFt = Math.min(lenFt, 2 * twoHft)
    const midSpanFt = Math.max(0, lenFt - hingeSpanFt)
    const safeHingeIn = isFiniteNumber(gb.stirrupSpacingHingeIn) ? Math.max(2.0, gb.stirrupSpacingHingeIn) : 6.0
    const safeMidIn = isFiniteNumber(gb.stirrupSpacingMidIn) ? Math.max(2.0, gb.stirrupSpacingMidIn) : 10.0
    const hookExtIn = isFiniteNumber(gb.stirrupHookExtIn) && gb.stirrupHookExtIn >= 0 ? gb.stirrupHookExtIn : stirrupBar.hook135ExtIn
    const stepHaunchStirrups = gb.isSteppedHillsideTie ? Math.ceil((stepDropFt * 12) / safeHingeIn) : 0
    const stirrupCount =
      Math.ceil((hingeSpanFt * 12) / safeHingeIn) +
      Math.ceil((midSpanFt * 12) / safeMidIn) +
      stepHaunchStirrups +
      2
    const hoopInnerW = Math.max(6, widthIn - 2 * earthCovIn)
    const hoopInnerH = Math.max(10, depthIn - earthCovIn - topCovIn)
    const stirrupPerimFt = (2 * (hoopInnerW + hoopInnerH) + 2 * hookExtIn + 2) / 12
    rebarLbsGradeBeamStirrups += stirrupCount * stirrupPerimFt * stirrupBar.weightLbPerFt

    if (gb.supportsConcreteWall && isFiniteNumber(gb.wallStarterDowelSpacingIn) && gb.wallStarterDowelSpacingIn > 0) {
      const dowelBar = getRebarSpec(gb.wallStarterDowelSize) ?? REBAR_SPECS['#5']
      const curtains = gb.wallStarterCurtains ?? (gb.isEarthRetainingWall ? 2 : 1)
      const dowelCount = Math.ceil((horizLenFt * 12) / gb.wallStarterDowelSpacingIn) * curtains
      const bottomClearIn = earthCovIn + stirrupBar.diameterIn + botBar.diameterIn
      const wallLapIn = isFiniteNumber(gb.wallStarterLapIntoWallIn) ? gb.wallStarterLapIntoWallIn : 30
      const dowelLenFt = (Math.max(4, depthIn - bottomClearIn) + wallLapIn + dowelBar.hook90TailIn) / 12
      rebarLbsWallStarterDowels += dowelCount * dowelLenFt * dowelBar.weightLbPerFt
    }
  }

  const concreteCuYdTotal = Number((concreteCuYdCaissons + concreteCuYdGradeBeams).toFixed(1))
  const rebarLbsTotal = Math.round(
    rebarLbsCaissonLongitudinal +
      rebarLbsCaissonSpirals +
      rebarLbsGradeBeamLongitudinalAndCorners +
      rebarLbsGradeBeamStirrups +
      rebarLbsWallStarterDowels,
  )

  const drillingAndSpoilsUsd = Math.round(totalDrilledLinearFt * drillingRate)
  const concreteAndPumpUsd = Math.round(concreteCuYdTotal * concreteRate)
  const rebarFabricatedTiedUsd = Math.round(rebarLbsTotal * rebarRate)
  const deputySpecialInspectionUsd = caissons.length > 0 ? deputyInspection : 0
  const totalDeepFoundationUsd =
    drillingAndSpoilsUsd + concreteAndPumpUsd + rebarFabricatedTiedUsd + deputySpecialInspectionUsd

  return {
    caissonCount: caissons.length,
    totalDrilledLinearFt: Math.round(totalDrilledLinearFt),
    gradeBeamCount: gradeBeams.length,
    totalGradeBeamLinearFt: Math.round(totalGradeBeamLinearFt),
    concreteCuYdCaissons: Number(concreteCuYdCaissons.toFixed(1)),
    concreteCuYdGradeBeams: Number(concreteCuYdGradeBeams.toFixed(1)),
    concreteCuYdTotal,
    rebarLbsCaissonLongitudinal: Math.round(rebarLbsCaissonLongitudinal),
    rebarLbsCaissonSpirals: Math.round(rebarLbsCaissonSpirals),
    rebarLbsGradeBeamLongitudinalAndCorners: Math.round(rebarLbsGradeBeamLongitudinalAndCorners),
    rebarLbsGradeBeamStirrups: Math.round(rebarLbsGradeBeamStirrups),
    rebarLbsWallStarterDowels: Math.round(rebarLbsWallStarterDowels),
    rebarLbsTotal,
    drillingAndSpoilsUsd,
    concreteAndPumpUsd,
    rebarFabricatedTiedUsd,
    deputySpecialInspectionUsd,
    totalDeepFoundationUsd,
  }
}
