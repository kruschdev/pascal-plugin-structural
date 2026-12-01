/**
 * Unified Structural Engineering Schedule Pack Generator:
 * - Beam & Header Schedule (with LVL/Glulam/PSL/Steel/Flitch designation & jack counts)
 * - Column & Pad Footing Schedule
 * - Simpson-Class Connector & Fastener Schedule
 * - IRC R302.11 / R302.12 Fire-Blocking & Draftstopping Schedule
 * - Braced Wall Line & Continuous Load-Path Summary
 * - Priced Material BOM
 *
 * Framework-free: zero React, Three.js, or `@pascal-app/*` imports.
 */

import { type StructuralAuditReport, auditStructuralScene } from './audit'
import { type LoadPathAnalysisReport, traceStructuralLoadPaths } from './load-path'
import { type StructuralBomSummary, generateStructuralBom } from './pricing'
import {
  DEFAULT_DESIGN_PARAMS,
  METERS_TO_FEET,
  SPECIES_PROPERTIES,
  type SceneNodeLike,
  type StructuralDesignParams,
  type Vec2,
  getConnectorBySku,
  sortAssembliesByLevel,
} from './tables'

export type BeamScheduleRow = {
  id: string
  mark: string
  role: string
  beamType: string
  designation: string
  spanFt: number
  plyCount: number
  sizeIn: string
  mountStyle: string
  bearingIn: number
  jackStudsEachEnd: number
  endReactionLbs: number
}

export type ColumnScheduleRow = {
  id: string
  mark: string
  columnType: string
  designation: string
  heightFt: number
  axialLoadLbs: number
  hasSquashBlocks: boolean
  footingCallout: string
}

export type ConnectorScheduleRow = {
  sku: string
  category: string
  name: string
  totalQuantity: number
  fastenerSpec: string
  upliftLbs: number
  downloadLbs: number
  codeRef: string
}

export type FirestopScheduleRow = {
  id: string
  firestopKind: string
  codeRef: string
  material: string
  lengthFt: number
  elevationFt: number
  label: string
}

export type StructuralSchedulePack = {
  designParams: StructuralDesignParams
  beams: BeamScheduleRow[]
  columns: ColumnScheduleRow[]
  connectors: ConnectorScheduleRow[]
  firestops: FirestopScheduleRow[]
  loadPath: LoadPathAnalysisReport
  audit: StructuralAuditReport
  bom: StructuralBomSummary
}

function finiteNum(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}

function safePosNum(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

function safeNonNegNum(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

function safeVec2(v: unknown, fallback: Vec2): Vec2 {
  if (Array.isArray(v) && v.length >= 2) {
    const x = Number(v[0])
    const z = Number(v[1])
    if (Number.isFinite(x) && Number.isFinite(z)) return [x, z]
  }
  return fallback
}

export function generateStructuralSchedulePack(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  designOverride?: Partial<StructuralDesignParams>,
): StructuralSchedulePack {
  const all = Object.values(nodes)
  const assemblies = sortAssembliesByLevel(
    nodes,
    all.filter((n) => n.type === 'structural:assembly'),
  )
  const firstDesign = (assemblies[0]?.designParams as Partial<StructuralDesignParams> | undefined) ?? {}
  const rawFirstSpecies = assemblies[0]?.species
  const firstSpecies =
    typeof rawFirstSpecies === 'string' && Object.prototype.hasOwnProperty.call(SPECIES_PROPERTIES, rawFirstSpecies)
      ? (rawFirstSpecies as StructuralDesignParams['species'])
      : undefined
  const designParams: StructuralDesignParams = {
    ...DEFAULT_DESIGN_PARAMS,
    ...firstDesign,
    ...(firstSpecies ? { species: firstSpecies } : {}),
    ...designOverride,
  }

  const beams: BeamScheduleRow[] = all
    .filter((n) => n.type === 'structural:beam')
    .map((b, idx) => {
      const s = safeVec2(b.start, [0, 0])
      const e = safeVec2(b.end, [1, 0])
      const rawSpan = Math.hypot(e[0] - s[0], e[1] - s[1]) * METERS_TO_FEET
      const spanFt = Number((Number.isFinite(rawSpan) ? rawSpan : 0).toFixed(2))
      const role = String(b.role ?? 'header')
      const prefix = role === 'header' ? 'H' : role === 'ridge-beam' ? 'RB' : 'B'
      const widthIn = safePosNum(b.widthIn, 3.5)
      const depthIn = safePosNum(b.depthIn, 11.875)
      return {
        id: b.id,
        mark: `${prefix}-${idx + 1}`,
        role,
        beamType: String(b.beamType ?? 'lvl'),
        designation: String(b.designation ?? 'Engineered Beam'),
        spanFt,
        plyCount: Math.max(1, Math.round(safePosNum(b.plyCount, 1))),
        sizeIn: `${widthIn}" x ${depthIn}"`,
        mountStyle: String(b.mountStyle ?? 'flush'),
        bearingIn: safeNonNegNum(b.bearingLengthIn, 1.5),
        jackStudsEachEnd: Math.max(0, Math.round(safeNonNegNum(b.jackStudsEachEnd, 1))),
        endReactionLbs: Math.round(safeNonNegNum(b.endReactionLbs, 0)),
      }
    })

  const columns: ColumnScheduleRow[] = all
    .filter((n) => n.type === 'structural:column')
    .map((c, idx) => {
      const fw =
        c.footingWidthIn === undefined
          ? 24
          : typeof c.footingWidthIn === 'number' && Number.isFinite(c.footingWidthIn)
            ? c.footingWidthIn
            : 0
      const fd =
        c.footingDepthIn === undefined
          ? 12
          : typeof c.footingDepthIn === 'number' && Number.isFinite(c.footingDepthIn)
            ? c.footingDepthIn
            : 0
      const rebar = String(c.footingRebar ?? '(4) #4 EW')
      const footingCallout =
        fw <= 0 || fd <= 0
          ? 'Transfers to lower column'
          : `${fw}"x${fw}"x${fd}" (${rebar})`
      const heightM = safePosNum(c.heightM, 2.74)
      return {
        id: c.id,
        mark: `C-${idx + 1}`,
        columnType: String(c.columnType ?? 'wood-solid'),
        designation: String(c.designation ?? '6x6 DF-L #2'),
        heightFt: Number((heightM * METERS_TO_FEET).toFixed(2)),
        axialLoadLbs: Math.round(safeNonNegNum(c.axialLoadLbs, 0)),
        hasSquashBlocks: Boolean(c.hasSquashBlocks),
        footingCallout,
      }
    })

  const conMap = new Map<string, number>()
  for (const c of all.filter((n) => n.type === 'structural:connector')) {
    const rawSku = typeof c.sku === 'string' && c.sku.trim() ? c.sku.trim() : 'H2.5A'
    const cat = getConnectorBySku(rawSku)
    const sku = cat?.sku ?? rawSku
    conMap.set(sku, (conMap.get(sku) ?? 0) + Math.max(1, Math.round(safePosNum(c.quantity, 1))))
  }
  const connectors: ConnectorScheduleRow[] = [...conMap.entries()].map(([sku, qty]) => {
    const cat = getConnectorBySku(sku)
    return {
      sku,
      category: cat?.category ?? 'hurricane-tie',
      name: cat?.name ?? sku,
      totalQuantity: qty,
      fastenerSpec: cat?.fastenerSpec ?? 'Per manufacturer spec',
      upliftLbs: cat?.upliftLbs ?? 0,
      downloadLbs: cat?.downloadLbs ?? 0,
      codeRef: cat?.codeRef ?? 'IRC R802.11',
    }
  })

  const firestops: FirestopScheduleRow[] = all
    .filter((n) => n.type === 'structural:firestop')
    .map((f) => {
      const s = safeVec2(f.start, [0, 0])
      const e = safeVec2(f.end, [1, 0])
      const rawLen = Math.hypot(e[0] - s[0], e[1] - s[1]) * METERS_TO_FEET
      const lenFt = Number((Number.isFinite(rawLen) ? rawLen : 0).toFixed(1))
      const dyOff =
        Array.isArray(f.position) && f.position.length >= 3 ? finiteNum(f.position[1], 0) : 0
      const elevFt = Number(((finiteNum(f.elevationY, 0) + dyOff) * METERS_TO_FEET).toFixed(1))
      return {
        id: f.id,
        firestopKind: String(f.firestopKind ?? 'wall-vertical-10ft'),
        codeRef: String(f.codeRef ?? 'IRC R302.11'),
        material: String(f.material ?? '2x-lumber'),
        lengthFt: lenFt,
        elevationFt: elevFt,
        label: String(f.name ?? f.firestopKind),
      }
    })

  const loadPath = traceStructuralLoadPaths({ nodes, design: designOverride })
  const audit = auditStructuralScene(nodes, designOverride)
  const bom = generateStructuralBom(nodes)

  return {
    designParams,
    beams,
    columns,
    connectors,
    firestops,
    loadPath,
    audit,
    bom,
  }
}
