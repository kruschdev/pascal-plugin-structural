/**
 * Priced Lumber, Engineered Wood, Steel, Simpson-Class Hardware, and Firestop BOM generator.
 * Hardened against unknown catalog keys, NaN/Infinity poisoning, colliding SKUs, and Markdown injection.
 * Framework-free: zero React, Three.js, or `@pascal-app/*` imports.
 */

import {
  type BomCostScope,
  type PascalBomFragment,
  type PascalBomLine,
  createBomLine,
  applyCallerInjectedPartsToFragment,
  type CallerInjectedPart,
} from '@kruschdev/pascal-mep-kernel/bom'
import type { DeepFoundationBomSummary } from './deep-foundation'
import {
  type ResidentialFoundationBomSummary,
  computeResidentialFoundationBom,
  sizeResidentialFoundation,
} from './foundation'
import { resolveWallHeightM } from './openings'
import { resolveBeamCatalogEntry, resolveColumnCatalogEntry } from './sizing'
import {
  type BeamMaterialFamily,
  type ColumnType,
  FIRESTOP_RULES,
  type FirestopKind,
  type FirestopMaterial,
  METERS_TO_FEET,
  SPECIES_PROPERTIES,
  type LumberSpecies,
  type SceneNodeLike,
  type Vec2,
  getConnectorBySku,
  isLowestWalledLevelInBuilding,
  resolveNodeLevelId,
} from './tables'

export type StructuralBomCategory =
  | 'Framing Lumber'
  | 'Engineered Wood & Steel Beams'
  | 'Columns & Concrete Footings'
  | 'Connectors & Fasteners'
  | 'Fire Blocking & Draftstopping'

export type StructuralBomLineItem = {
  category: StructuralBomCategory
  sku: string
  description: string
  quantity: number
  unit: 'ea' | 'lf' | 'sqft' | 'cy'
  unitCostUsd: number
  extendedCostUsd: number
  codeRef?: string
  nodeIds?: string[]
}

export type StructuralBomSummary = {
  items: StructuralBomLineItem[]
  subtotalByCategory: Record<StructuralBomCategory, number>
  totalMaterialCostUsd: number
  csv: string
  markdown: string
}

function round2(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

function safePosNum(val: unknown, fallback: number): number {
  const n = Number(val)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

function slugSku(label: string): string {
  return label
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
}

function fnv1aHex4(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return ((h >>> 0) & 0xffff).toString(16).padStart(4, '0').toUpperCase()
}

function makeMemberSkuSuffix(resolvedId: string, resolvedDes: string, normDes: string, bucketKey: string): string {
  if (normDes === resolvedDes) return slugSku(resolvedId || normDes)
  const raw = `${slugSku(resolvedId)}-${slugSku(normDes)}`
  return raw.length <= 28 ? raw : `${raw.slice(0, 23)}-${fnv1aHex4(bucketKey)}`
}

function escapeMd(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function csvCell(text: string): string {
  const safe = /^[\s]*[=+\-@\t\r\n|]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

const hasOwn = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key)

function resolveSpecies(raw: unknown): LumberSpecies {
  if (typeof raw === 'string' && hasOwn(SPECIES_PROPERTIES, raw)) {
    return raw as LumberSpecies
  }
  return 'df-l-2'
}

function stockStudLengthFt(heightM: number): 8 | 9 | 10 | 12 | 14 | 16 {
  const ft = safePosNum(heightM, 2.7432) * METERS_TO_FEET
  if (ft <= 8.15) return 8
  if (ft <= 9.15) return 9
  if (ft <= 10.15) return 10
  if (ft <= 12.15) return 12
  if (ft <= 14.15) return 14
  return 16
}

const FIRESTOP_MATERIAL_MULTIPLIER: Record<FirestopMaterial, number> = {
  '2x-lumber': 1.0,
  'double-1x': 1.15,
  '23/32-osb': 1.05,
  '1/2-gypsum': 0.9,
  'mineral-wool-batt': 1.45,
  'intumescent-collar': 1.8,
}

function appendNodeId(existing: string[] | undefined, rawId: unknown): string[] {
  const list = existing ? [...existing] : []
  if (typeof rawId === 'string' && rawId.length > 0 && !list.includes(rawId)) {
    list.push(rawId)
  }
  return list
}

export function generateStructuralBom(
  nodes: Readonly<Record<string, SceneNodeLike>>,
): StructuralBomSummary {
  const all = Object.values(nodes)
  const items: StructuralBomLineItem[] = []

  const assemblies = all.filter((n) => n.type === 'structural:assembly')
  const walls = all.filter((n) => n.type === 'wall' && Array.isArray(n.start) && Array.isArray(n.end))
  const beams = all.filter((n) => n.type === 'structural:beam')
  const columns = all.filter((n) => n.type === 'structural:column')
  const connectors = all.filter((n) => n.type === 'structural:connector')
  const firestops = all.filter((n) => n.type === 'structural:firestop')

  // Index assemblies by resolved level so multi-storey / nested-room walls use each level's own species & wallOverrides
  const assemblyForNode = (node: SceneNodeLike): SceneNodeLike | undefined => {
    const lvl = resolveNodeLevelId(nodes, node)
    if (lvl) {
      const matched = assemblies.find((a) => resolveNodeLevelId(nodes, a) === lvl)
      if (matched) return matched
    }
    return assemblies.find((a) => a.parentId && node.parentId && a.parentId === node.parentId) ?? assemblies[0]
  }

  // 1. Wall Framing Lumber (Studs grouped by size + stock length + species; 2x4 vs 2x6 plates separated)
  const studBuckets = new Map<string, { size: '2x4' | '2x6'; stockFt: 8 | 9 | 10 | 12 | 14 | 16; species: LumberSpecies; spacingIn: number; qty: number; nodeIds: string[] }>()
  const plateBuckets = new Map<string, { size: '2x4' | '2x6'; species: LumberSpecies; lf: number; nodeIds: string[] }>()

  for (const w of walls) {
    const asm = assemblyForNode(w)
    const species = resolveSpecies(asm?.species)
    const overrides = (asm?.wallOverrides as Record<string, { studSize?: string; studSpacingIn?: number; construction?: string }> | undefined) ?? {}
    const rule = hasOwn(overrides, w.id) ? overrides[w.id] : undefined
    if (rule?.construction === 'cmu' || rule?.construction === 'skip') continue

    const spacingIn = safePosNum(rule?.studSpacingIn ?? asm?.studSpacingIn, 16)
    const lenFt = Math.hypot(w.end![0] - w.start![0], w.end![1] - w.start![1]) * METERS_TO_FEET
    if (!Number.isFinite(lenFt) || lenFt <= 0) continue

    const studCount = Math.ceil((lenFt * 12) / spacingIn) + 3
    const sz: '2x4' | '2x6' =
      rule?.studSize === '2x4' || rule?.studSize === '2x6'
        ? rule.studSize
        : safePosNum(w.thickness, 0.14) >= 0.13
          ? '2x6'
          : '2x4'
    const stockFt = stockStudLengthFt(resolveWallHeightM(nodes, w, 2.7432))

    const sKey = `${sz}|${stockFt}|${species}|${spacingIn}`
    const prevS = studBuckets.get(sKey)
    studBuckets.set(sKey, {
      size: sz,
      stockFt,
      species,
      spacingIn,
      qty: (prevS?.qty ?? 0) + studCount,
      nodeIds: appendNodeId(prevS?.nodeIds, w.id),
    })

    const pKey = `${sz}|${species}`
    const prevP = plateBuckets.get(pKey)
    plateBuckets.set(pKey, {
      size: sz,
      species,
      lf: (prevP?.lf ?? 0) + lenFt * 3.1, // 3 plates + 10% lap/waste
      nodeIds: appendNodeId(prevP?.nodeIds, w.id),
    })
  }

  for (const b of studBuckets.values()) {
    const mult = SPECIES_PROPERTIES[b.species].priceMultiplier
    const basePerFt = b.size === '2x6' ? 0.92 : 0.54
    const unitCost = round2(basePerFt * b.stockFt * mult)
    items.push({
      category: 'Framing Lumber',
      sku: `${b.size.toUpperCase()}-${b.stockFt}FT-${b.species.toUpperCase()}`,
      description: `${b.size}x${b.stockFt}' ${SPECIES_PROPERTIES[b.species].label} Wall Studs (@ ${b.spacingIn}" OC)`,
      quantity: b.qty,
      unit: 'ea',
      unitCostUsd: unitCost,
      extendedCostUsd: round2(b.qty * unitCost),
      codeRef: 'IRC R602.3(5)',
      ...(b.nodeIds.length > 0 ? { nodeIds: b.nodeIds } : {}),
    })
  }
  for (const p of plateBuckets.values()) {
    const mult = SPECIES_PROPERTIES[p.species].priceMultiplier
    const lf = Math.ceil(p.lf)
    const unitCost = round2((p.size === '2x6' ? 1.48 : 0.92) * mult)
    items.push({
      category: 'Framing Lumber',
      sku: `PLATE-${p.size.toUpperCase()}-${p.species.toUpperCase()}`,
      description: `${p.size} Bottom (PT) + Double Top Plates w/ Lap Allowance (${SPECIES_PROPERTIES[p.species].label})`,
      quantity: lf,
      unit: 'lf',
      unitCostUsd: unitCost,
      extendedCostUsd: round2(lf * unitCost),
      codeRef: 'IRC R602.3.2 / R317.1',
      ...(p.nodeIds.length > 0 ? { nodeIds: p.nodeIds } : {}),
    })
  }

  // 2. Engineered Wood, Glulam, PSL, Flitch & Steel Beams (unique SKU per resolved catalog entry + designation)
  const beamTotals = new Map<string, { des: string; sku: string; lf: number; costPerLf: number; nodeIds: string[] }>()
  for (const b of beams) {
    const hasCoords = Array.isArray(b.start) && b.start.length >= 2 && Array.isArray(b.end) && b.end.length >= 2
    const rawLenM = safePosNum(
      hasCoords
        ? Math.hypot((b.end as Vec2)[0] - (b.start as Vec2)[0], (b.end as Vec2)[1] - (b.start as Vec2)[1])
        : b.lengthM,
      2.4384,
    )
    const lf = Math.max(2, Math.ceil(rawLenM * METERS_TO_FEET))
    const resolved = resolveBeamCatalogEntry({
      designation: typeof b.designation === 'string' ? b.designation : undefined,
      family: b.beamType as BeamMaterialFamily | undefined,
      widthIn: typeof b.widthIn === 'number' ? b.widthIn : undefined,
      depthIn: typeof b.depthIn === 'number' ? b.depthIn : undefined,
      plyCount: typeof b.plyCount === 'number' ? b.plyCount : undefined,
    })
    const des = typeof b.designation === 'string' && b.designation.trim() ? b.designation : resolved.designation
    const bucketKey = `${resolved.id}|${des}`
    const normDes = des.trim()
    const skuSuffix = makeMemberSkuSuffix(resolved.id, resolved.designation, normDes, bucketKey)
    const prev = beamTotals.get(bucketKey)
    beamTotals.set(bucketKey, {
      des,
      sku: `BEAM-${skuSuffix}`,
      lf: (prev?.lf ?? 0) + lf,
      costPerLf: resolved.costPerLfUsd,
      nodeIds: appendNodeId(prev?.nodeIds, b.id),
    })
  }
  for (const [, info] of beamTotals.entries()) {
    items.push({
      category: 'Engineered Wood & Steel Beams',
      sku: info.sku,
      description: info.des,
      quantity: info.lf,
      unit: 'lf',
      unitCostUsd: info.costPerLf,
      extendedCostUsd: round2(info.lf * info.costPerLf),
      codeRef: 'AWC NDS / IRC R602.7',
      ...(info.nodeIds.length > 0 ? { nodeIds: info.nodeIds } : {}),
    })
  }

  // 3. Columns & Concrete Pad Footings (unique SKU per resolved catalog entry + designation)
  let totalConcreteCy = 0
  let concreteFootingNodeIds: string[] = []
  const colTotals = new Map<string, { des: string; sku: string; lf: number; costPerLf: number; nodeIds: string[] }>()
  for (const c of columns) {
    const lf = Math.max(4, Math.ceil(safePosNum(c.heightM, 2.7432) * METERS_TO_FEET))
    const resolved = resolveColumnCatalogEntry({
      designation: typeof c.designation === 'string' ? c.designation : undefined,
      columnType: c.columnType as ColumnType | undefined,
      widthIn: typeof c.widthIn === 'number' ? c.widthIn : undefined,
      depthIn: typeof c.depthIn === 'number' ? c.depthIn : undefined,
    })
    const des = typeof c.designation === 'string' && c.designation.trim() ? c.designation : resolved.designation
    const bucketKey = `${resolved.id}|${des}`
    const normDes = des.trim()
    const skuSuffix = makeMemberSkuSuffix(resolved.id, resolved.designation, normDes, bucketKey)
    const prev = colTotals.get(bucketKey)
    colTotals.set(bucketKey, {
      des,
      sku: `COL-${skuSuffix}`,
      lf: (prev?.lf ?? 0) + lf,
      costPerLf: resolved.costPerLfUsd,
      nodeIds: appendNodeId(prev?.nodeIds, c.id),
    })

    const fw = safePosNum(c.footingWidthIn, 0)
    const fd = safePosNum(c.footingDepthIn, 0)
    if (fw > 0 && fd > 0) {
      totalConcreteCy += ((fw / 12) * (fw / 12) * (fd / 12)) / 27
      concreteFootingNodeIds = appendNodeId(concreteFootingNodeIds, c.id)
    }
  }
  for (const [, info] of colTotals.entries()) {
    items.push({
      category: 'Columns & Concrete Footings',
      sku: info.sku,
      description: info.des,
      quantity: info.lf,
      unit: 'lf',
      unitCostUsd: info.costPerLf,
      extendedCostUsd: round2(info.lf * info.costPerLf),
      codeRef: 'AWC NDS 3.7',
      ...(info.nodeIds.length > 0 ? { nodeIds: info.nodeIds } : {}),
    })
  }
  if (totalConcreteCy > 0) {
    const cy = round2(Math.max(0.5, totalConcreteCy * 1.1))
    items.push({
      category: 'Columns & Concrete Footings',
      sku: 'CONC-3000PSI-PAD',
      description: '3,000 PSI Spread Pad Footing Concrete + #4 Rebar Mats (incl. 10% waste)',
      quantity: cy,
      unit: 'cy',
      unitCostUsd: 185.0,
      extendedCostUsd: round2(cy * 185.0),
      codeRef: 'IRC R403.1',
      ...(concreteFootingNodeIds.length > 0 ? { nodeIds: concreteFootingNodeIds } : {}),
    })
  }

  // 4. Simpson-Class Connectors & Hardware (grouped by exact SKU, NaN-safe)
  const conTotals = new Map<string, { qty: number; nodeIds: string[] }>()
  for (const c of connectors) {
    const rawSku = typeof c.sku === 'string' && c.sku.trim() ? c.sku.trim() : 'H2.5A'
    const cat = getConnectorBySku(rawSku)
    const sku = cat?.sku ?? rawSku
    const qty = Math.max(1, Math.round(safePosNum(c.quantity, 1)))
    const prev = conTotals.get(sku)
    conTotals.set(sku, {
      qty: (prev?.qty ?? 0) + qty,
      nodeIds: appendNodeId(prev?.nodeIds, c.id),
    })
  }
  for (const [sku, info] of conTotals.entries()) {
    const cat = getConnectorBySku(sku)
    const unitCost = cat?.unitCostUsd ?? 5.0
    items.push({
      category: 'Connectors & Fasteners',
      sku,
      description: cat ? `${cat.name} [${cat.fastenerSpec}]` : sku,
      quantity: info.qty,
      unit: 'ea',
      unitCostUsd: unitCost,
      extendedCostUsd: round2(info.qty * unitCost),
      codeRef: cat?.codeRef ?? 'IRC R802.11',
      ...(info.nodeIds.length > 0 ? { nodeIds: info.nodeIds } : {}),
    })
  }

  // 5. Fire Blocking & Draftstopping (guarded kind lookup, material-specific pricing, honors f.quantity on 'ea')
  const fsTotals = new Map<string, { kind: FirestopKind; mat: FirestopMaterial; qty: number; nodeIds: string[] }>()
  for (const f of firestops) {
    const rawKind = typeof f.firestopKind === 'string' && hasOwn(FIRESTOP_RULES, f.firestopKind)
      ? (f.firestopKind as FirestopKind)
      : 'wall-vertical-10ft'
    const rule = FIRESTOP_RULES[rawKind]
    const mat: FirestopMaterial =
      typeof f.material === 'string' && hasOwn(FIRESTOP_MATERIAL_MULTIPLIER, f.material)
        ? (f.material as FirestopMaterial)
        : rule.defaultMaterial
    const hasCoords = Array.isArray(f.start) && f.start.length >= 2 && Array.isArray(f.end) && f.end.length >= 2
    const rawLenM = safePosNum(
      hasCoords
        ? Math.hypot((f.end as Vec2)[0] - (f.start as Vec2)[0], (f.end as Vec2)[1] - (f.start as Vec2)[1])
        : f.lengthM,
      2.4384,
    )
    const lenFt = Math.max(1, rawLenM * METERS_TO_FEET)
    const hFt = Math.max(0.5, safePosNum(f.heightM, 0.3) * METERS_TO_FEET)
    const qty =
      rule.unitKind === 'ea'
        ? Math.max(1, Math.round(safePosNum(f.quantity, 1)))
        : rule.unitKind === 'sqft'
          ? Math.ceil(lenFt * hFt)
          : Math.ceil(lenFt)
    const key = `${rawKind}|${mat}`
    const prev = fsTotals.get(key)
    fsTotals.set(key, {
      kind: rawKind,
      mat,
      qty: (prev?.qty ?? 0) + qty,
      nodeIds: appendNodeId(prev?.nodeIds, f.id),
    })
  }
  for (const info of fsTotals.values()) {
    const rule = FIRESTOP_RULES[info.kind]
    const unitCost = round2(rule.unitCostPerLfOrEaUsd * FIRESTOP_MATERIAL_MULTIPLIER[info.mat])
    items.push({
      category: 'Fire Blocking & Draftstopping',
      sku: `FS-${slugSku(info.kind)}-${slugSku(info.mat)}`,
      description: `${rule.title} (${info.mat})`,
      quantity: info.qty,
      unit: rule.unitKind,
      unitCostUsd: unitCost,
      extendedCostUsd: round2(info.qty * unitCost),
      codeRef: rule.codeRef,
      ...(info.nodeIds.length > 0 ? { nodeIds: info.nodeIds } : {}),
    })
  }

  const subtotalByCategory: Record<StructuralBomCategory, number> = {
    'Framing Lumber': 0,
    'Engineered Wood & Steel Beams': 0,
    'Columns & Concrete Footings': 0,
    'Connectors & Fasteners': 0,
    'Fire Blocking & Draftstopping': 0,
  }
  for (const item of items) {
    subtotalByCategory[item.category] = round2(subtotalByCategory[item.category] + item.extendedCostUsd)
  }
  const totalMaterialCostUsd = round2(
    Object.values(subtotalByCategory).reduce((a, b) => a + b, 0),
  )

  const csvLines = [
    'Category,SKU,Description,Quantity,Unit,UnitCostUSD,ExtendedCostUSD,CodeRef',
    ...items.map(
      (i) =>
        `${csvCell(i.category)},${csvCell(i.sku)},${csvCell(i.description)},${i.quantity},${i.unit},${i.unitCostUsd.toFixed(2)},${i.extendedCostUsd.toFixed(2)},${csvCell(i.codeRef ?? '')}`,
    ),
    `"TOTAL","","",0,"",0.00,${totalMaterialCostUsd.toFixed(2)},""`,
  ]

  const mdLines = [
    '| Category | SKU | Description | Qty | Unit | Unit Cost | Extended | Code |',
    '|---|---|---|---:|---|---:|---:|---|',
    ...items.map(
      (i) =>
        `| ${escapeMd(i.category)} | \`${escapeMd(i.sku)}\` | ${escapeMd(i.description)} | ${i.quantity} | ${i.unit} | $${i.unitCostUsd.toFixed(2)} | $${i.extendedCostUsd.toFixed(2)} | ${escapeMd(i.codeRef ?? '')} |`,
    ),
    `| **TOTAL** | | | | | | **$${totalMaterialCostUsd.toFixed(2)}** | |`,
  ]

  return {
    items,
    subtotalByCategory,
    totalMaterialCostUsd,
    csv: csvLines.join('\n'),
    markdown: mdLines.join('\n'),
  }
}

function resolveStructuralScopeAndCsi(item: StructuralBomLineItem): {
  readonly costScope: BomCostScope
  readonly csiMasterFormat?: string
} {
  if (item.category === 'Framing Lumber') return { costScope: 'rough-in', csiMasterFormat: '06 11 00' }
  if (item.category === 'Engineered Wood & Steel Beams') {
    const isSteel = /\b(?:w\d+x\d+(?:\.\d+)?|steel|hss(?:\b|\d)|wide[\s-]*flange)\b/i.test(
      `${item.sku} ${item.description}`,
    )
    return { costScope: 'assembly', csiMasterFormat: isSteel ? '05 12 00' : '06 17 00' }
  }
  if (item.category === 'Columns & Concrete Footings') {
    const text = `${item.sku} ${item.description}`
    if (/\b(?:concrete|footing|pier|sonotube)\b/i.test(text)) return { costScope: 'assembly', csiMasterFormat: '03 30 00' }
    if (/\b(?:w\d+x\d+(?:\.\d+)?|steel|hss(?:\b|\d)|pipe|lally|wide[\s-]*flange)\b/i.test(text)) {
      return { costScope: 'assembly', csiMasterFormat: '05 12 00' }
    }
    const isEngineeredWood = /\b(?:psl|lvl|lsl|glulam|parallam)\b/i.test(text)
    return { costScope: 'assembly', csiMasterFormat: isEngineeredWood ? '06 17 00' : '06 11 00' }
  }
  if (item.category === 'Connectors & Fasteners') return { costScope: 'consumable', csiMasterFormat: '06 05 23' }
  return { costScope: 'rough-in', csiMasterFormat: '07 84 00' }
}

/**
 * Convert a `StructuralBomSummary` (and optional `DeepFoundationBomSummary`) into a canonical
 * `@kruschdev/pascal-mep-kernel/bom` fragment (`pascal-bom/1.x`).
 */
export function toStructuralPascalBom(
  bom: StructuralBomSummary,
  deepFoundation?: DeepFoundationBomSummary,
  residentialFoundation?: ResidentialFoundationBomSummary,
): PascalBomFragment {
  const lines: PascalBomLine[] = bom.items.map((item) => {
    const meta = resolveStructuralScopeAndCsi(item)
    return createBomLine({
      sourcePlugin: 'pascal-plugin-structural',
      trade: 'structural',
      category: item.category,
      costScope: meta.costScope,
      ...(meta.csiMasterFormat ? { csiMasterFormat: meta.csiMasterFormat } : {}),
      sku: item.sku,
      name: item.description,
      codeRef: item.codeRef,
      quantity: item.quantity,
      unit: item.unit,
      unitMaterialUsd: item.unitCostUsd,
      extendedMaterialUsd: item.extendedCostUsd,
      ...(item.nodeIds && item.nodeIds.length > 0 ? { nodeIds: item.nodeIds } : {}),
    })
  })

  if (deepFoundation && deepFoundation.totalDeepFoundationUsd > 0) {
    if (deepFoundation.drillingAndSpoilsUsd > 0 && deepFoundation.totalDrilledLinearFt > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Deep Foundation Caissons',
          costScope: 'service',
          csiMasterFormat: '31 63 29',
          uniFormat: 'A1020',
          sku: 'STR-DF-CAISSON-DRILL',
          name: `Drilled Friction Caissons & Spoils Removal (${deepFoundation.caissonCount} shafts)`,
          quantity: deepFoundation.totalDrilledLinearFt,
          unit: 'lf',
          unitEquipmentUsd: round2(deepFoundation.drillingAndSpoilsUsd / deepFoundation.totalDrilledLinearFt),
          extendedEquipmentUsd: deepFoundation.drillingAndSpoilsUsd,
        }),
      )
    }
    if (deepFoundation.concreteAndPumpUsd > 0 && deepFoundation.concreteCuYdTotal > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Deep Foundation Concrete',
          costScope: 'assembly',
          csiMasterFormat: '03 30 00',
          uniFormat: 'A1020',
          sku: 'STR-DF-CONCRETE',
          name: `Structural Caisson & Grade-Beam Concrete + Pump (${deepFoundation.gradeBeamCount} beams)`,
          quantity: deepFoundation.concreteCuYdTotal,
          unit: 'cy',
          unitMaterialUsd: round2(deepFoundation.concreteAndPumpUsd / deepFoundation.concreteCuYdTotal),
          extendedMaterialUsd: deepFoundation.concreteAndPumpUsd,
        }),
      )
    }
    if (deepFoundation.rebarFabricatedTiedUsd > 0 && deepFoundation.rebarLbsTotal > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Deep Foundation Rebar',
          costScope: 'assembly',
          csiMasterFormat: '03 21 00',
          uniFormat: 'A1020',
          sku: 'STR-DF-REBAR',
          name: 'Fabricated & Tied ASTM A706 Rebar Cages, Stirrups & Dowels',
          quantity: deepFoundation.rebarLbsTotal,
          unit: 'lb',
          unitMaterialUsd: round2(deepFoundation.rebarFabricatedTiedUsd / deepFoundation.rebarLbsTotal),
          extendedMaterialUsd: deepFoundation.rebarFabricatedTiedUsd,
        }),
      )
    }
    if (deepFoundation.deputySpecialInspectionUsd > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Special Inspection',
          costScope: 'service',
          csiMasterFormat: '01 45 29',
          uniFormat: 'A1020',
          sku: 'STR-DF-INSPECTION',
          name: 'Deputy Special Inspection (Caissons, Rebar & Concrete Cylinders)',
          quantity: 1,
          unit: 'ls',
          unitEquipmentUsd: round2(deepFoundation.deputySpecialInspectionUsd),
          extendedEquipmentUsd: deepFoundation.deputySpecialInspectionUsd,
        }),
      )
    }
  }

  if (residentialFoundation && residentialFoundation.totalFoundationUsd > 0) {
    const stdConcreteCy = round2(
      residentialFoundation.stripFootingConcreteCuYd + residentialFoundation.stemOrBasementWallConcreteCuYd,
    )
    if (stdConcreteCy > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Standard Foundations Concrete',
          costScope: 'assembly',
          csiMasterFormat: '03 30 00',
          uniFormat: 'A1010',
          sku: 'STR-FDN-STD-CONCRETE',
          name: `Continuous Strip Footings & Stem/Basement Walls Concrete (${residentialFoundation.system})`,
          codeRef: 'IRC R403.1 / R404.1',
          quantity: stdConcreteCy,
          unit: 'cy',
          unitMaterialUsd: 185,
          extendedMaterialUsd: round2(stdConcreteCy * 185),
        }),
      )
    }
    if (residentialFoundation.footingAndWallRebarLbs > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Standard Foundations Rebar',
          costScope: 'assembly',
          csiMasterFormat: '03 21 00',
          uniFormat: 'A1010',
          sku: 'STR-FDN-STD-REBAR',
          name: 'Foundation Footing & Stem/Basement Wall Rebar (ASTM A615/A706)',
          codeRef: 'IRC R403.1 / R404.1.2',
          quantity: residentialFoundation.footingAndWallRebarLbs,
          unit: 'lb',
          unitMaterialUsd: 1.45,
          extendedMaterialUsd: round2(residentialFoundation.footingAndWallRebarLbs * 1.45),
        }),
      )
    }
    if (residentialFoundation.waterproofingAndDrainLf > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Foundation Waterproofing & Drainage',
          costScope: 'assembly',
          csiMasterFormat: '07 11 00',
          uniFormat: 'A1010',
          sku: 'STR-FDN-WP-DRAIN',
          name: 'Basement Wall Dampproofing/Waterproofing & Perimeter Footing Drain Tile',
          codeRef: 'IRC R405.1 / R406',
          quantity: residentialFoundation.waterproofingAndDrainLf,
          unit: 'lf',
          unitMaterialUsd: 24,
          extendedMaterialUsd: round2(residentialFoundation.waterproofingAndDrainLf * 24),
        }),
      )
    }
    if (residentialFoundation.system === 'pier-and-beam' && residentialFoundation.pierCount > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Pier-and-Beam Concrete Piers & Pads',
          costScope: 'assembly',
          csiMasterFormat: '03 30 00',
          uniFormat: 'A1010',
          sku: 'STR-FDN-PIER-FOOTING',
          name: 'Concrete Pier & Spread Pad Footing Assembly (Sonotube + Anchor Hardware)',
          codeRef: 'IRC R403.1 / R404.1.9',
          quantity: residentialFoundation.pierCount,
          unit: 'ea',
          unitMaterialUsd: 240,
          extendedMaterialUsd: round2(residentialFoundation.pierCount * 240),
        }),
      )
    }
    if (residentialFoundation.slabConcreteCuYd > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Slab on Grade Concrete',
          costScope: 'assembly',
          csiMasterFormat: '03 30 00',
          uniFormat: 'A1030',
          sku: 'STR-FDN-SLAB-CONCRETE',
          name: `Concrete Floor Slab & Thickened Edge (${residentialFoundation.system})`,
          codeRef: 'IRC R506.1',
          quantity: residentialFoundation.slabConcreteCuYd,
          unit: 'cy',
          unitMaterialUsd: 185,
          extendedMaterialUsd: round2(residentialFoundation.slabConcreteCuYd * 185),
        }),
      )
    }
    if (residentialFoundation.slabReinforcementLbs > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Slab on Grade Reinforcement',
          costScope: 'assembly',
          csiMasterFormat: '03 21 00',
          uniFormat: 'A1030',
          sku: 'STR-FDN-SLAB-REBAR',
          name: 'Slab-on-Grade Welded Wire Mesh / #4 Thickened-Edge Rebar',
          codeRef: 'IRC R506 / R403.1.1',
          quantity: residentialFoundation.slabReinforcementLbs,
          unit: 'lb',
          unitMaterialUsd: 1.45,
          extendedMaterialUsd: round2(residentialFoundation.slabReinforcementLbs * 1.45),
        }),
      )
    }
    if (residentialFoundation.capillaryGravelCuYd > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Slab Capillary Aggregate Base',
          costScope: 'assembly',
          csiMasterFormat: '31 23 23',
          uniFormat: 'A1030',
          sku: 'STR-FDN-GRAVEL-BASE',
          name: '4" Washed Crushed-Stone Capillary Break Base',
          codeRef: 'IRC R506.2.2',
          quantity: residentialFoundation.capillaryGravelCuYd,
          unit: 'cy',
          unitMaterialUsd: 52,
          extendedMaterialUsd: round2(residentialFoundation.capillaryGravelCuYd * 52),
        }),
      )
    }
    if (residentialFoundation.vaporRetarderSqFt > 0) {
      const isCrawl = residentialFoundation.system === 'stem-wall-crawlspace'
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: isCrawl ? 'Crawlspace Vapor Retarder' : 'Sub-Slab Vapor Retarder',
          costScope: 'assembly',
          csiMasterFormat: '07 26 00',
          uniFormat: isCrawl ? 'A1010' : 'A1030',
          sku: 'STR-FDN-VAPOR-10MIL',
          name: '10-mil Class I Polyethylene Vapor Retarder (ASTM E1745)',
          codeRef: isCrawl ? 'IRC R408.2' : 'IRC R506.2.3',
          quantity: residentialFoundation.vaporRetarderSqFt,
          unit: 'sqft',
          unitMaterialUsd: 0.35,
          extendedMaterialUsd: round2(residentialFoundation.vaporRetarderSqFt * 0.35),
        }),
      )
    }
    if (residentialFoundation.perimeterRigidXpsSqFt > 0) {
      lines.push(
        createBomLine({
          sourcePlugin: 'pascal-plugin-structural',
          trade: 'structural',
          category: 'Slab-Edge Rigid Insulation',
          costScope: 'assembly',
          csiMasterFormat: '07 21 13',
          uniFormat: 'A1030',
          sku: 'STR-FDN-XPS-R10',
          name: '2" R-10 Extruded Polystyrene (XPS) Perimeter Slab-Edge Insulation',
          codeRef: 'IECC R402.2.10',
          quantity: residentialFoundation.perimeterRigidXpsSqFt,
          unit: 'sqft',
          unitMaterialUsd: 1.85,
          extendedMaterialUsd: round2(residentialFoundation.perimeterRigidXpsSqFt * 1.85),
        }),
      )
    }
  }

  return {
    plugin: 'pascal-plugin-structural',
    pluginVersion: '0.3.0',
    laborIncluded: false,
    lines,
  }
}

export interface PascalBomBuildOptions {
  readonly injectedParts?: readonly CallerInjectedPart[]
  /** Explicitly include standard residential foundation BOM lines (A1010/A1030) even if assembly uses `foundationSystem: 'auto'`. */
  readonly includeResidentialFoundation?: boolean
  readonly residentialFoundation?: ResidentialFoundationBomSummary
}

export function buildStructuralPascalBom(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  deepFoundation?: DeepFoundationBomSummary,
  bomOptions: PascalBomBuildOptions = {},
): PascalBomFragment {
  let resFdn = bomOptions.residentialFoundation
  if (!resFdn && !deepFoundation) {
    const explicitFdnAsms = Object.values(nodes).filter((n) => {
      if (n.type !== 'structural:assembly' || n.visible === false) return false
      if (n.foundationSystem === 'deep-caisson') return false
      const hasExplicit =
        (typeof n.foundationSystem === 'string' && n.foundationSystem !== 'auto') ||
        (n.foundationConfig !== undefined && n.foundationConfig !== null && typeof n.foundationConfig === 'object')
      if (!hasExplicit) return false
      const lvlId = resolveNodeLevelId(nodes, n)
      return !lvlId || isLowestWalledLevelInBuilding(nodes, lvlId)
    })
    if (explicitFdnAsms.length > 0) {
      let combined: ResidentialFoundationBomSummary | undefined
      for (const asm of explicitFdnAsms) {
        const targetLvlId = resolveNodeLevelId(nodes, asm)
        const fdnDesign = sizeResidentialFoundation(nodes, {
          ...(targetLvlId !== undefined ? { levelId: targetLvlId } : {}),
          assembly: asm,
        })
        if (fdnDesign.walls.length === 0 || fdnDesign.system === 'deep-caisson') continue
        const part = computeResidentialFoundationBom(fdnDesign)
        if (!combined) {
          combined = part
        } else {
          combined = {
            system: combined.system,
            stripFootingConcreteCuYd: round2(combined.stripFootingConcreteCuYd + part.stripFootingConcreteCuYd),
            stemOrBasementWallConcreteCuYd: round2(
              combined.stemOrBasementWallConcreteCuYd + part.stemOrBasementWallConcreteCuYd,
            ),
            slabConcreteCuYd: round2(combined.slabConcreteCuYd + part.slabConcreteCuYd),
            totalConcreteCuYd: round2(combined.totalConcreteCuYd + part.totalConcreteCuYd),
            footingAndWallRebarLbs: round2(combined.footingAndWallRebarLbs + part.footingAndWallRebarLbs),
            slabReinforcementLbs: round2(combined.slabReinforcementLbs + part.slabReinforcementLbs),
            totalRebarLbs: round2(combined.totalRebarLbs + part.totalRebarLbs),
            capillaryGravelCuYd: round2(combined.capillaryGravelCuYd + part.capillaryGravelCuYd),
            vaporRetarderSqFt: round2(combined.vaporRetarderSqFt + part.vaporRetarderSqFt),
            perimeterRigidXpsSqFt: round2(combined.perimeterRigidXpsSqFt + part.perimeterRigidXpsSqFt),
            waterproofingAndDrainLf: round2(combined.waterproofingAndDrainLf + part.waterproofingAndDrainLf),
            pierCount: combined.pierCount + part.pierCount,
            standardFoundationUsd: round2(combined.standardFoundationUsd + part.standardFoundationUsd),
            slabOnGradeUsd: round2(combined.slabOnGradeUsd + part.slabOnGradeUsd),
            totalFoundationUsd: round2(combined.totalFoundationUsd + part.totalFoundationUsd),
          }
        }
      }
      resFdn = combined
    } else if (bomOptions.includeResidentialFoundation === true) {
      const fdnDesign = sizeResidentialFoundation(nodes)
      if (fdnDesign.walls.length > 0 && fdnDesign.system !== 'deep-caisson') {
        resFdn = computeResidentialFoundationBom(fdnDesign)
      }
    }
  }
  const fragment = toStructuralPascalBom(generateStructuralBom(nodes), deepFoundation, resFdn)
  return Array.isArray(bomOptions.injectedParts) && bomOptions.injectedParts.length > 0
    ? applyCallerInjectedPartsToFragment(fragment, bomOptions.injectedParts)
    : fragment
}
