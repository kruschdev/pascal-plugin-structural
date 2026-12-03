/**
 * Headless Pure Agent Operations (`@kruschdev/pascal-plugin-structural/agent-operations`).
 * Zero React, Three.js, `@pascal-app/viewer`, or `@pascal-app/editor` imports.
 * Runnable inside live Pascal Editor, detached Node/Bun CLI scripts, or MCP servers.
 */

import { auditStructuralScene } from './irc/audit'
import { type AutopopulateStructuralOptions, autopopulateStructuralScene } from './irc/autopopulate'
import {
  type DeepFoundationAuditOptions,
  type DeepFoundationUnitPricing,
  type DrilledCaissonSpec,
  type SeismicGradeBeamSpec,
  auditDeepFoundationRebar,
  computeDeepFoundationBom,
} from './irc/deep-foundation'
import { isApprovedFirestopMaterial } from './irc/fireblocking'
import { traceStructuralLoadPaths } from './irc/load-path'
import { generateStructuralSchedulePack } from './irc/schedule'
import {
  selectHoldDownSku,
  selectHurricaneTieSku,
  sizeBeamOrHeader,
  sizeColumnAndFooting,
  sizeFloorSystem,
  sizeRoofSystem,
} from './irc/sizing'
import {
  type BeamMaterialFamily,
  type BeamRole,
  type ColumnType,
  DEFAULT_DESIGN_PARAMS,
  FIRESTOP_RULES,
  type FirestopKind,
  type FirestopMaterial,
  type FloorSystemKind,
  INCHES_TO_METERS,
  METERS_TO_FEET,
  type RoofSystemKind,
  SPECIES_PROPERTIES,
  type SceneNodeLike,
  type StructuralDesignParams,
  type StudSpacingIn,
  type Vec2,
  type Vec3,
  belongsToLevel,
  getConnectorBySku,
  resolveNodeLevelId,
  sortAssembliesByLevel,
} from './irc/tables'

export type AgentOperationChanges = {
  delete?: string[]
  create?: Array<{ node: SceneNodeLike; parentId: string | null }>
}

export type AgentOperationResult = {
  ok: boolean
  tool: string
  text: string
  createdNodes?: SceneNodeLike[]
  changes?: AgentOperationChanges
  data: Record<string, unknown>
}

function toCreateChanges(
  createdNodes: ReadonlyArray<SceneNodeLike>,
  fallbackParentId: string | null = null,
): AgentOperationChanges {
  return {
    create: createdNodes.map((n) => ({
      node: n,
      parentId: (n.parentId as string | null) ?? fallbackParentId,
    })),
  }
}

function isFiniteVec2(v: unknown): v is Vec2 {
  return (
    Array.isArray(v) &&
    v.length >= 2 &&
    typeof v[0] === 'number' &&
    Number.isFinite(v[0]) &&
    typeof v[1] === 'number' &&
    Number.isFinite(v[1])
  )
}

function isFiniteVec3(v: unknown): v is Vec3 {
  return (
    Array.isArray(v) &&
    v.length >= 3 &&
    typeof v[0] === 'number' &&
    Number.isFinite(v[0]) &&
    typeof v[1] === 'number' &&
    Number.isFinite(v[1]) &&
    typeof v[2] === 'number' &&
    Number.isFinite(v[2])
  )
}

function resolveLevelDesignParams(
  nodes: Readonly<Record<string, SceneNodeLike>>,
  levelId?: string | null,
): StructuralDesignParams {
  const assemblies = sortAssembliesByLevel(
    nodes,
    Object.values(nodes).filter((n) => n.type === 'structural:assembly'),
  )
  const lvlAsm = levelId
    ? assemblies.find((a) => resolveNodeLevelId(nodes, a) === levelId)
    : assemblies.find((a) => resolveNodeLevelId(nodes, a) === null) ?? assemblies[0]
  const targetAsm = lvlAsm ?? assemblies[0]
  const asmDesign = (targetAsm?.designParams as Partial<StructuralDesignParams> | undefined) ?? {}
  const rawSpecies = targetAsm?.species
  const asmSpecies =
    typeof rawSpecies === 'string' && Object.prototype.hasOwnProperty.call(SPECIES_PROPERTIES, rawSpecies)
      ? (rawSpecies as StructuralDesignParams['species'])
      : undefined
  return {
    ...DEFAULT_DESIGN_PARAMS,
    ...asmDesign,
    ...(asmSpecies ? { species: asmSpecies } : {}),
  }
}

let opSeq = 1
function makeOpId(prefix: string): string {
  return `${prefix}_op_${Date.now().toString(36)}_${opSeq++}`
}

export const structuralAgentOperations = {
  structural_autopopulate_irc(
    nodes: Readonly<Record<string, SceneNodeLike>>,
    args: AutopopulateStructuralOptions & { clearExisting?: boolean } = {},
  ): AgentOperationResult {
    const targetLevelId = args.levelId ?? null
    const deletedIds: string[] = []
    const baseNodes: Record<string, SceneNodeLike> = { ...nodes }
    if (args.clearExisting !== false) {
      for (const [id, n] of Object.entries(nodes)) {
        if (!String(n.type ?? '').startsWith('structural:')) continue
        if (!targetLevelId || belongsToLevel(nodes, n, targetLevelId)) {
          deletedIds.push(id)
          delete baseNodes[id]
        }
      }
    }
    const res = autopopulateStructuralScene(baseNodes, args)
    return {
      ok: true,
      tool: 'structural_autopopulate_irc',
      text: `Synthesized ${res.createdNodes.length} structural node(s): ${res.summary.assemblies} assembly, ${res.summary.beams} engineered beam(s)/header(s), ${res.summary.columns} column(s), ${res.summary.connectors} connector schedule node(s), and ${res.summary.firestops} IRC R302.11/R302.12 firestop zone(s).`,
      createdNodes: res.createdNodes,
      changes: {
        ...(deletedIds.length > 0 ? { delete: deletedIds } : {}),
        ...toCreateChanges(res.createdNodes, targetLevelId),
      },
      data: {
        summary: res.summary,
        nodeIds: res.createdNodes.map((n) => n.id),
        deletedIds,
      },
    }
  },

  structural_place_beam(
    nodes: Readonly<Record<string, SceneNodeLike>>,
    args: {
      levelId?: string | null
      name?: string
      start: Vec2
      end: Vec2
      elevationY?: number
      role?: BeamRole
      preferredFamily?: BeamMaterialFamily
      mountStyle?: 'flush' | 'dropped'
      tributaryWidthFt?: number
      liveLoadPsf?: number
      deadLoadPsf?: number
      snowLoadPsf?: number
      pointLoadLbs?: number
      species?: StructuralDesignParams['species']
      storiesSupported?: 0 | 1 | 2
      autoPlaceHangers?: boolean
    },
  ): AgentOperationResult {
    if (
      !isFiniteVec2(args.start) ||
      !isFiniteVec2(args.end) ||
      (args.elevationY !== undefined && (typeof args.elevationY !== 'number' || !Number.isFinite(args.elevationY)))
    ) {
      return {
        ok: false,
        tool: 'structural_place_beam',
        text: 'Invalid non-finite beam start, end, or elevationY coordinates.',
        data: { start: args.start, end: args.end, elevationY: args.elevationY },
      }
    }
    const rawSpanM = Math.hypot(args.end[0] - args.start[0], args.end[1] - args.start[1])
    if (!Number.isFinite(rawSpanM) || rawSpanM < 0.05) {
      return {
        ok: false,
        tool: 'structural_place_beam',
        text: 'Beam start and end points are degenerate (< 0.05 m span).',
        data: { start: args.start, end: args.end, spanM: rawSpanM },
      }
    }
    const spanFt = Math.max(1, rawSpanM * METERS_TO_FEET)
    const role = args.role ?? 'floor-girder'
    const isRoofRole =
      role === 'ridge-beam' ||
      role === 'hip-beam' ||
      role === 'valley-beam' ||
      role === 'porch-beam'
    const levelDesign = resolveLevelDesignParams(nodes, args.levelId)
    const effectiveLivePsf =
      args.liveLoadPsf ??
      (isRoofRole ? levelDesign.roofLiveLoadPsf : levelDesign.floorLiveLoadPsf)
    const effectiveDeadPsf =
      args.deadLoadPsf ??
      (isRoofRole ? levelDesign.roofDeadLoadPsf : levelDesign.floorDeadLoadPsf)
    const effectiveSnowPsf =
      args.snowLoadPsf ?? (isRoofRole || role === 'header' ? levelDesign.groundSnowPsf : 0)
    const effectiveSpecies = args.species ?? levelDesign.species
    const effectiveStoriesSupported = args.storiesSupported ?? (isRoofRole ? 0 : levelDesign.storiesAbove)
    const check = sizeBeamOrHeader({
      spanFt,
      tributaryWidthFt: args.tributaryWidthFt ?? 12,
      role,
      preferredFamily: args.preferredFamily,
      liveLoadPsf: effectiveLivePsf,
      deadLoadPsf: effectiveDeadPsf,
      snowLoadPsf: effectiveSnowPsf,
      pointLoadLbs: args.pointLoadLbs,
      species: effectiveSpecies,
      storiesSupported: effectiveStoriesSupported,
    })

    const beamId = makeOpId('strbm')
    const elev = args.elevationY ?? 2.4
    const createdNodes: SceneNodeLike[] = [
      {
        id: beamId,
        type: 'structural:beam',
        name: args.name ?? `${check.entry.designation} (${role})`,
        parentId: args.levelId ?? null,
        start: args.start,
        end: args.end,
        elevationY: elev,
        role,
        beamType: check.entry.family,
        designation: check.entry.designation,
        plyCount: check.entry.plyCount,
        widthIn: check.entry.widthIn,
        depthIn: check.entry.depthIn,
        species: effectiveSpecies,
        mountStyle: args.mountStyle ?? 'flush',
        tributaryWidthFt: args.tributaryWidthFt ?? 12,
        liveLoadPsf: effectiveLivePsf,
        deadLoadPsf: effectiveDeadPsf,
        snowLoadPsf: effectiveSnowPsf,
        ...(typeof args.pointLoadLbs === 'number' && Number.isFinite(args.pointLoadLbs) && args.pointLoadLbs >= 0
          ? { pointLoadLbs: args.pointLoadLbs }
          : {}),
        ...(args.storiesSupported !== undefined ? { storiesSupported: args.storiesSupported } : {}),
        bearingLengthIn: check.requiredBearingIn,
        jackStudsEachEnd: check.jackStudsEachEnd,
        endReactionLbs: check.shearLbs,
      },
    ]

    if (args.autoPlaceHangers !== false) {
      const cat = getConnectorBySku(check.recommendedHangerSku)
      if (cat) {
        const beamSoffitY = Number((elev - (check.entry.depthIn * INCHES_TO_METERS) / 2).toFixed(4))
        createdNodes.push({
          id: makeOpId('strcon'),
          type: 'structural:connector',
          name: `${cat.sku} End Hangers for ${beamId} (x2)`,
          parentId: args.levelId ?? null,
          position: [args.start[0], beamSoffitY, args.start[1]],
          rotation: 0,
          category: cat.category,
          sku: cat.sku,
          quantity: 2,
          fastenerSpec: cat.fastenerSpec,
          upliftCapacityLbs: cat.upliftLbs,
          downloadCapacityLbs: cat.downloadLbs,
          lateralCapacityLbs: cat.lateralLbs,
          attachedNodeIds: [beamId],
        })
      }
    }

    return {
      ok: check.passes,
      tool: 'structural_place_beam',
      text: `Placed ${check.entry.designation} (${spanFt.toFixed(1)} ft span, bending ${Math.round(check.bendingUtilization * 100)}%, L/${check.liveDeflectionRatio}, ${check.jackStudsEachEnd} jack(s)/end, hanger ${check.recommendedHangerSku}).`,
      createdNodes,
      changes: toCreateChanges(createdNodes, args.levelId ?? null),
      data: { beamId, sizing: check },
    }
  },

  structural_place_column(
    nodes: Readonly<Record<string, SceneNodeLike>>,
    args: {
      levelId?: string | null
      name?: string
      position: Vec3
      heightM?: number
      axialLoadLbs?: number
      preferredType?: ColumnType
      soilBearingPsf?: number
      frostDepthIn?: number
      hasSquashBlocks?: boolean
      transfersFromNodeId?: string
      transfersToNodeId?: string
      autoPlaceBaseAndCap?: boolean
    },
  ): AgentOperationResult {
    if (
      !isFiniteVec3(args.position) ||
      (args.heightM !== undefined && (typeof args.heightM !== 'number' || !Number.isFinite(args.heightM) || args.heightM <= 0)) ||
      (args.axialLoadLbs !== undefined && (typeof args.axialLoadLbs !== 'number' || !Number.isFinite(args.axialLoadLbs) || args.axialLoadLbs < 0))
    ) {
      return {
        ok: false,
        tool: 'structural_place_column',
        text: 'Invalid non-finite column position, heightM, or axialLoadLbs.',
        data: { position: args.position, heightM: args.heightM, axialLoadLbs: args.axialLoadLbs },
      }
    }
    const levelDesign = resolveLevelDesignParams(nodes, args.levelId)
    const heightM = args.heightM ?? 2.7432
    const axialLoadLbs = args.axialLoadLbs ?? 6000
    const sizing = sizeColumnAndFooting({
      axialLoadLbs,
      unbracedHeightFt: heightM * METERS_TO_FEET,
      preferredType: args.preferredType,
      soilBearingPsf: args.soilBearingPsf ?? levelDesign.soilBearingPsf,
      frostDepthIn: args.frostDepthIn ?? levelDesign.frostDepthIn,
    })

    const colId = makeOpId('strcol')
    const createdNodes: SceneNodeLike[] = [
      {
        id: colId,
        type: 'structural:column',
        name: args.name ?? `${sizing.entry.designation} (${axialLoadLbs} lbs)`,
        parentId: args.levelId ?? null,
        position: args.position,
        heightM,
        columnType: sizing.entry.columnType,
        designation: sizing.entry.designation,
        widthIn: sizing.entry.widthIn,
        depthIn: sizing.entry.depthIn,
        axialLoadLbs,
        transfersFromNodeId: args.transfersFromNodeId,
        transfersToNodeId: args.transfersToNodeId ?? `footing_${colId}`,
        hasSquashBlocks: Boolean(args.hasSquashBlocks),
        footingWidthIn: sizing.footingWidthIn,
        footingDepthIn: sizing.footingDepthIn,
        footingRebar: sizing.footingRebar,
      },
    ]

    if (args.autoPlaceBaseAndCap !== false) {
      const baseCat = getConnectorBySku(sizing.recommendedBaseSku)
      const capCat = getConnectorBySku(sizing.recommendedCapSku)
      if (baseCat) {
        createdNodes.push({
          id: makeOpId('strcon'),
          type: 'structural:connector',
          name: `${baseCat.sku} Post Base (${colId})`,
          parentId: args.levelId ?? null,
          position: args.position,
          rotation: 0,
          category: baseCat.category,
          sku: baseCat.sku,
          quantity: 1,
          fastenerSpec: baseCat.fastenerSpec,
          upliftCapacityLbs: baseCat.upliftLbs,
          downloadCapacityLbs: baseCat.downloadLbs,
          lateralCapacityLbs: baseCat.lateralLbs,
          attachedNodeIds: [colId],
        })
      }
      if (capCat) {
        createdNodes.push({
          id: makeOpId('strcon'),
          type: 'structural:connector',
          name: `${capCat.sku} Post Cap (${colId})`,
          parentId: args.levelId ?? null,
          position: [args.position[0], args.position[1] + heightM, args.position[2]],
          rotation: 0,
          category: capCat.category,
          sku: capCat.sku,
          quantity: 1,
          fastenerSpec: capCat.fastenerSpec,
          upliftCapacityLbs: capCat.upliftLbs,
          downloadCapacityLbs: capCat.downloadLbs,
          lateralCapacityLbs: capCat.lateralLbs,
          attachedNodeIds: [colId],
        })
      }
    }

    return {
      ok: sizing.passes,
      tool: 'structural_place_column',
      text: `Placed ${sizing.entry.designation} (${Math.round(sizing.utilization * 100)}% axial capacity) on ${sizing.footingWidthIn}"x${sizing.footingWidthIn}"x${sizing.footingDepthIn}" footing with ${sizing.recommendedBaseSku} base + ${sizing.recommendedCapSku} cap.`,
      createdNodes,
      changes: toCreateChanges(createdNodes, args.levelId ?? null),
      data: { columnId: colId, sizing },
    }
  },

  structural_place_connector(
    _nodes: Readonly<Record<string, SceneNodeLike>>,
    args: {
      levelId?: string | null
      name?: string
      sku: string
      position: Vec3
      rotation?: number
      quantity?: number
      attachedNodeIds?: string[]
    },
  ): AgentOperationResult {
    if (
      !isFiniteVec3(args.position) ||
      (args.rotation !== undefined && (typeof args.rotation !== 'number' || !Number.isFinite(args.rotation))) ||
      (args.quantity !== undefined && (typeof args.quantity !== 'number' || !Number.isFinite(args.quantity) || args.quantity < 1))
    ) {
      return {
        ok: false,
        tool: 'structural_place_connector',
        text: 'Invalid non-finite connector position, rotation, or quantity.',
        data: { position: args.position, rotation: args.rotation, quantity: args.quantity },
      }
    }
    const cat = getConnectorBySku(args.sku)
    if (!cat) {
      return {
        ok: false,
        tool: 'structural_place_connector',
        text: `Unknown connector SKU "${args.sku}". Check CONNECTOR_CATALOG for valid Simpson-class SKUs.`,
        data: { sku: args.sku },
      }
    }
    const id = makeOpId('strcon')
    const node: SceneNodeLike = {
      id,
      type: 'structural:connector',
      name: args.name ?? `${cat.sku} (${cat.name})`,
      parentId: args.levelId ?? null,
      position: args.position,
      rotation: args.rotation ?? 0,
      category: cat.category,
      sku: cat.sku,
      quantity: Math.max(1, Math.round(args.quantity ?? 1)),
      fastenerSpec: cat.fastenerSpec,
      upliftCapacityLbs: cat.upliftLbs,
      downloadCapacityLbs: cat.downloadLbs,
      lateralCapacityLbs: cat.lateralLbs,
      attachedNodeIds: args.attachedNodeIds ?? [],
    }
    return {
      ok: true,
      tool: 'structural_place_connector',
      text: `Placed ${cat.sku} (${cat.name}, qty ${node.quantity}, ${cat.fastenerSpec}).`,
      createdNodes: [node],
      changes: toCreateChanges([node], args.levelId ?? null),
      data: { connectorId: id, spec: cat },
    }
  },

  structural_place_firestop(
    _nodes: Readonly<Record<string, SceneNodeLike>>,
    args: {
      levelId?: string | null
      name?: string
      firestopKind: FirestopKind
      material?: FirestopMaterial
      quantity?: number
      start: Vec2
      end: Vec2
      elevationY?: number
      heightM?: number
      thicknessM?: number
      hostWallId?: string
      penetratingNodeId?: string
      compartmentAreaSqFt?: number
    },
  ): AgentOperationResult {
    if (!Object.prototype.hasOwnProperty.call(FIRESTOP_RULES, args.firestopKind)) {
      return {
        ok: false,
        tool: 'structural_place_firestop',
        text: `Unknown firestopKind "${String(args.firestopKind)}". Valid kinds: ${Object.keys(FIRESTOP_RULES).join(', ')}.`,
        data: { firestopKind: args.firestopKind },
      }
    }
    if (
      !isFiniteVec2(args.start) ||
      !isFiniteVec2(args.end) ||
      (args.elevationY !== undefined && (typeof args.elevationY !== 'number' || !Number.isFinite(args.elevationY))) ||
      (args.heightM !== undefined && (typeof args.heightM !== 'number' || !Number.isFinite(args.heightM) || args.heightM <= 0)) ||
      (args.thicknessM !== undefined && (typeof args.thicknessM !== 'number' || !Number.isFinite(args.thicknessM) || args.thicknessM <= 0)) ||
      (args.quantity !== undefined && (typeof args.quantity !== 'number' || !Number.isFinite(args.quantity) || args.quantity < 1))
    ) {
      return {
        ok: false,
        tool: 'structural_place_firestop',
        text: 'Invalid non-finite firestop coordinates, dimensions, or quantity.',
        data: { start: args.start, end: args.end, elevationY: args.elevationY },
      }
    }
    const rawSpanM = Math.hypot(args.end[0] - args.start[0], args.end[1] - args.start[1])
    if (args.firestopKind !== 'penetration-firestop' && (!Number.isFinite(rawSpanM) || rawSpanM < 0.05)) {
      return {
        ok: false,
        tool: 'structural_place_firestop',
        text: `Firestop (${args.firestopKind}) start and end points are degenerate (< 0.05 m span).`,
        data: { start: args.start, end: args.end, spanM: rawSpanM },
      }
    }
    const rule = FIRESTOP_RULES[args.firestopKind]
    const material = args.material ?? rule.defaultMaterial
    if (!isApprovedFirestopMaterial(args.firestopKind, material)) {
      return {
        ok: false,
        tool: 'structural_place_firestop',
        text: `Material "${material}" is not code-approved for ${args.firestopKind} (${rule.codeRef}). Approved materials: ${rule.approvedMaterials.join(', ')}.`,
        data: {
          firestopKind: args.firestopKind,
          material,
          approvedMaterials: rule.approvedMaterials,
          codeRef: rule.codeRef,
        },
      }
    }
    const id = makeOpId('strfs')
    const qty = Math.max(1, Math.round(args.quantity ?? 1))
    const node: SceneNodeLike = {
      id,
      type: 'structural:firestop',
      name: args.name ?? `${rule.codeRef} ${rule.title}`,
      parentId: args.levelId ?? null,
      start: args.start,
      end: args.end,
      elevationY: args.elevationY ?? 2.4,
      heightM: args.heightM ?? 0.3,
      thicknessM: args.thicknessM ?? 1.5 * INCHES_TO_METERS,
      firestopKind: args.firestopKind,
      material,
      quantity: qty,
      codeRef: rule.codeRef,
      hostWallId: args.hostWallId,
      penetratingNodeId: args.penetratingNodeId,
      compartmentAreaSqFt: args.compartmentAreaSqFt,
    }
    return {
      ok: true,
      tool: 'structural_place_firestop',
      text: `Placed ${rule.codeRef} firestop (${args.firestopKind}, ${material}).`,
      createdNodes: [node],
      changes: toCreateChanges([node], args.levelId ?? null),
      data: { firestopId: id, rule },
    }
  },

  structural_size_member(
    _nodes: Readonly<Record<string, SceneNodeLike>>,
    args: {
      memberKind: 'beam' | 'floor' | 'roof' | 'column' | 'hurricane-tie' | 'hold-down'
      spanFt?: number
      tributaryWidthFt?: number
      role?: BeamRole
      preferredBeamFamily?: BeamMaterialFamily
      preferredColumnType?: ColumnType
      floorSystem?: FloorSystemKind
      roofSystem?: RoofSystemKind
      pitchRiseOver12?: number
      pointLoadLbs?: number
      axialLoadLbs?: number
      unbracedHeightFt?: number
      upliftDemandLbs?: number
      species?: StructuralDesignParams['species']
      spacingIn?: StudSpacingIn
      design?: Partial<StructuralDesignParams>
    },
  ): AgentOperationResult {
    const design = { ...DEFAULT_DESIGN_PARAMS, ...args.design }
    if (args.memberKind === 'beam') {
      const role = args.role ?? 'floor-girder'
      const isRoofRole =
        role === 'ridge-beam' ||
        role === 'hip-beam' ||
        role === 'valley-beam' ||
        role === 'porch-beam'
      const res = sizeBeamOrHeader({
        spanFt: args.spanFt ?? 12,
        tributaryWidthFt: args.tributaryWidthFt ?? 12,
        role,
        preferredFamily: args.preferredBeamFamily,
        liveLoadPsf: isRoofRole ? design.roofLiveLoadPsf : design.floorLiveLoadPsf,
        deadLoadPsf: isRoofRole ? design.roofDeadLoadPsf : design.floorDeadLoadPsf,
        snowLoadPsf: design.groundSnowPsf,
        pointLoadLbs: args.pointLoadLbs,
        species: args.species ?? design.species,
        storiesSupported: isRoofRole ? 0 : design.storiesAbove,
      })
      return {
        ok: res.passes,
        tool: 'structural_size_member',
        text: `Sized beam: ${res.entry.designation} (bending ${Math.round(res.bendingUtilization * 100)}%, shear ${Math.round(res.shearUtilization * 100)}%, L/${res.liveDeflectionRatio}, ${res.jackStudsEachEnd} jack(s)/end, hanger ${res.recommendedHangerSku}).`,
        data: { result: res },
      }
    }
    if (args.memberKind === 'floor') {
      const res = sizeFloorSystem({
        clearSpanFt: args.spanFt ?? 16,
        crossLengthFt: args.tributaryWidthFt ?? 24,
        system: args.floorSystem ?? 'tji-ijoist',
        species: args.species ?? design.species,
        spacingIn: args.spacingIn ?? 16,
        liveLoadPsf: design.floorLiveLoadPsf,
        deadLoadPsf: design.floorDeadLoadPsf,
      })
      const floorOk =
        Number.isFinite(res.clearSpanFt) &&
        res.clearSpanFt > 0 &&
        res.effectiveSpanFt <= res.maxAllowableSpanFt + 1e-6 &&
        (!res.recommendedGirder || res.recommendedGirder.passes)
      return {
        ok: floorOk,
        tool: 'structural_size_member',
        text: `Sized floor: ${res.memberLabel} (girders needed: ${res.girderLinesNeeded}, hanger ${res.joistHangerSku}).`,
        data: { result: res },
      }
    }
    if (args.memberKind === 'roof') {
      const res = sizeRoofSystem({
        buildingSpanFt: args.spanFt ?? 28,
        ridgeLengthFt: args.tributaryWidthFt ?? 32,
        pitchRiseOver12: args.pitchRiseOver12 ?? 6,
        system: args.roofSystem ?? 'stick-rafter',
        design,
        spacingIn: args.spacingIn,
      })
      const roofOk =
        Number.isFinite(res.actualHorizontalRunFt) &&
        res.actualHorizontalRunFt > 0 &&
        res.actualHorizontalRunFt <= res.maxHorizontalRunFt + 1e-6 &&
        (!res.recommendedRidgeBeam || res.recommendedRidgeBeam.passes)
      return {
        ok: roofOk,
        tool: 'structural_size_member',
        text: `Sized roof: ${res.memberLabel} (hurricane tie ${res.hurricaneTieSku}, structural ridge beam: ${res.needsStructuralRidgeBeam}).`,
        data: { result: res },
      }
    }
    if (args.memberKind === 'column') {
      const res = sizeColumnAndFooting({
        axialLoadLbs: args.axialLoadLbs ?? 8000,
        unbracedHeightFt: args.unbracedHeightFt ?? 9,
        preferredType: args.preferredColumnType,
        soilBearingPsf: design.soilBearingPsf,
        frostDepthIn: design.frostDepthIn,
      })
      return {
        ok: res.passes,
        tool: 'structural_size_member',
        text: `Sized column: ${res.entry.designation} (${Math.round(res.utilization * 100)}% capacity) + ${res.footingWidthIn}"x${res.footingWidthIn}"x${res.footingDepthIn}" footing (${res.recommendedBaseSku} / ${res.recommendedCapSku}).`,
        data: { result: res },
      }
    }
    if (args.memberKind === 'hurricane-tie') {
      const demand = args.upliftDemandLbs ?? 0
      const sku = selectHurricaneTieSku({
        windMph: design.windMph,
        exposure: design.exposure,
        seismicCategory: design.seismicCategory,
        upliftDemandLbs: demand,
      })
      const cat = getConnectorBySku(sku)
      const tieOk =
        Boolean(cat) &&
        Number.isFinite(demand) &&
        demand >= 0 &&
        (cat?.upliftLbs ?? 0) >= demand
      return {
        ok: tieOk,
        tool: 'structural_size_member',
        text: `Recommended hurricane tie: ${sku} (${cat?.name ?? sku}, uplift ${cat?.upliftLbs ?? 0} lbs).`,
        data: { sku, spec: cat },
      }
    }
    const demand = args.upliftDemandLbs ?? 4500
    const hd = selectHoldDownSku(demand)
    const hdOk = Number.isFinite(demand) && demand >= 0 && hd.upliftLbs >= demand
    return {
      ok: hdOk,
      tool: 'structural_size_member',
      text: `Recommended hold-down: ${hd.sku} (${hd.name}, uplift ${hd.upliftLbs} lbs, ${hd.fastenerSpec}).`,
      data: { spec: hd },
    }
  },

  structural_trace_load_path(
    nodes: Readonly<Record<string, SceneNodeLike>>,
    args: { design?: Partial<StructuralDesignParams> } = {},
  ): AgentOperationResult {
    const report = traceStructuralLoadPaths({ nodes, design: args.design })
    return {
      ok: report.brokenLoadPaths === 0 && report.upliftContinuous,
      tool: 'structural_trace_load_path',
      text: `Load path trace: ${report.gravityLinks.length} gravity link(s) (${report.brokenLoadPaths} broken), uplift continuous: ${report.upliftContinuous}, ${report.bracedWallLines.length} braced wall line(s).`,
      data: { report },
    }
  },

  structural_audit_irc(
    nodes: Readonly<Record<string, SceneNodeLike>>,
    args: { design?: Partial<StructuralDesignParams> } = {},
  ): AgentOperationResult {
    const report = auditStructuralScene(nodes, args.design)
    return {
      ok: report.passed,
      tool: 'structural_audit_irc',
      text: report.passed
        ? `IRC/NDS Structural Audit PASSED (0 errors, ${report.warningCount} warning(s)).`
        : `IRC/NDS Structural Audit FAILED (${report.errorCount} error(s), ${report.warningCount} warning(s)).`,
      data: { ...report },
    }
  },

  structural_generate_schedule(
    nodes: Readonly<Record<string, SceneNodeLike>>,
    args: { design?: Partial<StructuralDesignParams> } = {},
  ): AgentOperationResult {
    const pack = generateStructuralSchedulePack(nodes, args.design)
    return {
      ok: pack.audit.passed,
      tool: 'structural_generate_schedule',
      text: `Generated Structural Schedule Pack: ${pack.beams.length} beam(s), ${pack.columns.length} column(s), ${pack.connectors.length} connector SKU line(s), ${pack.firestops.length} firestop(s), BOM total $${pack.bom.totalMaterialCostUsd.toFixed(2)}.`,
      data: { schedule: pack },
    }
  },

  structural_audit_deep_foundation(
    _nodes: Readonly<Record<string, SceneNodeLike>>,
    args: {
      caissons?: readonly DrilledCaissonSpec[]
      gradeBeams?: readonly SeismicGradeBeamSpec[]
      pricing?: DeepFoundationUnitPricing
    } & DeepFoundationAuditOptions = {},
  ): AgentOperationResult {
    const caissons = Array.isArray(args.caissons) ? args.caissons : []
    const gradeBeams = Array.isArray(args.gradeBeams) ? args.gradeBeams : []
    const audit = auditDeepFoundationRebar(
      { caissons, gradeBeams },
      {
        minCaissonCount: args.minCaissonCount,
        minCaissonDepthFt: args.minCaissonDepthFt,
        minBedrockEmbedmentFt: args.minBedrockEmbedmentFt,
        seismicCategory: args.seismicCategory,
      },
    )
    const bom = computeDeepFoundationBom({ caissons, gradeBeams }, args.pricing)
    return {
      ok: audit.passed,
      tool: 'structural_audit_deep_foundation',
      text: audit.passed
        ? `ACI 318-19 Deep Foundation Rebar Audit PASSED (${audit.rulesPassed}/${audit.rulesTotal}): ${caissons.length} caisson(s) (${bom.totalDrilledLinearFt} LF), ${gradeBeams.length} grade beam(s), BOM $${bom.totalDeepFoundationUsd.toLocaleString()}.`
        : `ACI 318-19 Deep Foundation Rebar Audit FAILED (${audit.rulesPassed}/${audit.rulesTotal}, ${audit.errorCount} error(s)).`,
      data: { audit, bom },
    }
  },
}
