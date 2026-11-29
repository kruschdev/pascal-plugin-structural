import { describe, expect, test } from 'bun:test'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { structuralAgentOperations } from '../agent-operations'
import { structuralAgentTools } from '../agent-tools'
import { buildFirestopCad } from '../cad/assemblies'
import {
  beamMaterialForFamily,
  createStructuralMaterialPool,
  firestopMaterialForKind,
  lumberMaterialForSpecies,
} from '../cad/materials'
import { auditStructuralScene } from '../irc/audit'
import { autopopulateStructuralScene } from '../irc/autopopulate'
import { deriveRequiredFirestops, isApprovedFirestopMaterial } from '../irc/fireblocking'
import {
  evaluateBracedWallLines,
  resolvesToValidLowerColumn,
  traceStructuralLoadPaths,
} from '../irc/load-path'
import { generateStructuralBom } from '../irc/pricing'
import { generateStructuralSchedulePack } from '../irc/schedule'
import {
  checkBeamEntry,
  checkColumnEntry,
  resolveBeamCatalogEntry,
  resolveColumnCatalogEntry,
  sizeBeamOrHeader,
} from '../irc/sizing'
import {
  BEAM_CATALOG,
  type BeamMaterialFamily,
  type FirestopKind,
  type FirestopMaterial,
  type LumberSpecies,
  type SceneNodeLike,
} from '../irc/tables'
import { structuralFirestopParametrics } from '../nodes/parametrics'
import { buildAuditRecord, useStructuralUi } from '../ui/store'

describe('Round 4 /audit-fix regression suite (STR-A4-BUG-01..08, OPT-01..04, CON-01..04)', () => {
  test('STR-A4-BUG-01: structural_place_beam + auditStructuralScene use roof loads (not 40 psf floor loads / storiesAbove) for ridge beams', () => {
    const res = structuralAgentOperations.structural_place_beam(
      {},
      {
        levelId: 'lvl1',
        start: [0, 0],
        end: [4.2, 0],
        role: 'ridge-beam',
        tributaryWidthFt: 12,
        snowLoadPsf: 20,
      },
    )
    expect(res.ok).toBe(true)
    const beam = res.createdNodes?.find((n) => n.type === 'structural:beam')
    expect(beam).toBeDefined()
    expect(beam!.liveLoadPsf).toBe(20)
    expect(beam!.deadLoadPsf).toBe(10)

    // Auditing a ridge beam without explicit liveLoadPsf/deadLoadPsf on a 2-story building (storiesAbove=1)
    // must use roofLiveLoadPsf/roofDeadLoadPsf and storiesSupported=0, not 40 psf floor load + 1.85x multiplier.
    const nodes: Record<string, SceneNodeLike> = {
      lvl1: { id: 'lvl1', type: 'level', level: 0 },
      asm1: {
        id: 'asm1',
        type: 'structural:assembly',
        parentId: 'lvl1',
        designParams: { storiesAbove: 1, floorLiveLoadPsf: 40, roofLiveLoadPsf: 20, roofDeadLoadPsf: 10, groundSnowPsf: 20 },
      },
      wL: { id: 'wL', type: 'wall', parentId: 'lvl1', start: [0, -1], end: [0, 1], height: 2.74 },
      wR: { id: 'wR', type: 'wall', parentId: 'lvl1', start: [4.2, -1], end: [4.2, 1], height: 2.74 },
      rb: {
        ...beam!,
        liveLoadPsf: undefined,
        deadLoadPsf: undefined,
      },
    }
    const audit = auditStructuralScene(nodes)
    const beamSizingErrors = audit.findings.filter(
      (f) => f.nodeId === beam!.id && f.category === 'beam-sizing',
    )
    expect(beamSizingErrors).toHaveLength(0)
  })

  test('STR-A4-BUG-02: NaN / non-finite inputs cannot bypass audit checks or poison schedule/store', () => {
    // 1. UI store rejects NaN without clobbering valid values
    useStructuralUi.getState().resetDesignDefaults()
    useStructuralUi.getState().setGroundSnowPsf(55)
    useStructuralUi.getState().setGroundSnowPsf(Number.NaN)
    useStructuralUi.getState().setWindMph(Number.POSITIVE_INFINITY)
    useStructuralUi.getState().setFrostDepthIn(Number.NaN)
    useStructuralUi.getState().setSoilBearingPsf(Number.NaN)
    const st = useStructuralUi.getState()
    expect(st.groundSnowPsf).toBe(55)
    expect(Number.isFinite(st.windMph)).toBe(true)
    expect(Number.isFinite(st.frostDepthIn)).toBe(true)
    expect(Number.isFinite(st.soilBearingPsf)).toBe(true)
    useStructuralUi.getState().resetDesignDefaults()

    // 2. Audit catches NaN bearing, NaN jack studs, NaN footing, and NaN column height/load
    const poisonedNodes: Record<string, SceneNodeLike> = {
      lvl1: { id: 'lvl1', type: 'level', level: 0 },
      b1: {
        id: 'b1',
        type: 'structural:beam',
        parentId: 'lvl1',
        start: [0, 0],
        end: [3.6, 0],
        role: 'header',
        bearingLengthIn: Number.NaN,
        jackStudsEachEnd: Number.NaN,
        liveLoadPsf: Number.NaN,
      },
      c1: {
        id: 'c1',
        type: 'structural:column',
        parentId: 'lvl1',
        position: [0, 0, 0],
        heightM: Number.NaN,
        axialLoadLbs: Number.NaN,
        footingWidthIn: Number.NaN,
        footingDepthIn: Number.NaN,
      },
      con1: {
        id: 'con1',
        type: 'structural:connector',
        parentId: 'lvl1',
        sku: 'H2.5A',
        quantity: Number.NaN,
        position: [0, 2.7, 0],
      },
      fs1: {
        id: 'fs1',
        type: 'structural:firestop',
        parentId: 'lvl1',
        firestopKind: 'wall-vertical-10ft',
        material: '2x-lumber',
        start: [Number.NaN, 0],
        end: [2, 0],
        elevationY: Number.NaN,
      },
    }
    const audit = auditStructuralScene(poisonedNodes)
    expect(audit.findings.some((f) => f.nodeId === 'b1' && f.codeRef === 'IRC R502.6')).toBe(true)
    expect(audit.findings.some((f) => f.nodeId === 'b1' && f.codeRef.includes('R602.7'))).toBe(true)
    expect(audit.findings.some((f) => f.nodeId === 'c1' && f.category === 'column-footing')).toBe(true)

    const pack = generateStructuralSchedulePack(poisonedNodes)
    expect(Number.isFinite(pack.beams[0]!.bearingIn)).toBe(true)
    expect(Number.isFinite(pack.beams[0]!.jackStudsEachEnd)).toBe(true)
    expect(Number.isFinite(pack.columns[0]!.heightFt)).toBe(true)
    expect(pack.columns[0]!.footingCallout).toBe('Transfers to lower column')
    expect(pack.connectors[0]!.totalQuantity).toBe(1)
    expect(Number.isFinite(pack.firestops[0]!.lengthFt)).toBe(true)
    expect(Number.isFinite(pack.firestops[0]!.elevationFt)).toBe(true)
  })

  test('STR-A4-BUG-03: checkColumnEntry fails slenderness even at 0 lb; catalog resolvers validate family/type/size; custom dimensional Cf/Cr matches catalog', () => {
    // 4x4 wood column at 20 ft -> Le/d = 240 / 3.5 = 68.6 > 50 -> rawCap = 0 -> MUST fail even at 0 lbs!
    const slender = checkColumnEntry({
      designation: '4x4 DF-L #2',
      columnType: 'wood-solid',
      widthIn: 3.5,
      depthIn: 3.5,
      axialLoadLbs: 0,
      unbracedHeightFt: 20,
    })
    expect(slender.allowableAxialLbs).toBe(0)
    expect(slender.passes).toBe(false)

    // resolveColumnCatalogEntry must not return stale designation when dimensions changed
    const editedCol = resolveColumnCatalogEntry({
      designation: '6x6 DF-L #2',
      columnType: 'wood-solid',
      widthIn: 3.5,
      depthIn: 3.5,
    })
    expect(editedCol.widthIn).toBeCloseTo(3.5, 2)

    // resolveBeamCatalogEntry must not return stale designation when family changed
    const editedBeam = resolveBeamCatalogEntry({
      designation: '(2) 1-3/4"x11-7/8" 2.0E LVL',
      family: 'glulam',
      widthIn: 3.5,
      depthIn: 11.875,
    })
    expect(editedBeam.family).toBe('glulam')

    // Custom dimensional built-up 3-ply vs 2-ply applies NDS Cf & Cr consistently
    const custom2Ply = resolveBeamCatalogEntry({
      family: 'dimensional-built-up',
      widthIn: 3.0,
      depthIn: 14.0,
      plyCount: 2,
    })
    const custom3Ply = resolveBeamCatalogEntry({
      family: 'dimensional-built-up',
      widthIn: 4.5,
      depthIn: 14.0,
      plyCount: 3,
    })
    // 3-ply has 1.5x section modulus AND 1.15x repetitive-member Cr factor -> ~1.725x allowable moment
    expect(custom3Ply.allowableMomentFtLbs).toBeGreaterThan(custom2Ply.allowableMomentFtLbs * 1.65)
    // And SYP #2 check on custom dimensional beam uses consistent Cf baseline
    const sypCheck = checkBeamEntry(custom2Ply, {
      spanFt: 8,
      tributaryWidthFt: 6,
      role: 'header',
      species: 'syp-2',
    })
    expect(Number.isFinite(sypCheck.bendingUtilization)).toBe(true)
  })

  test('STR-A4-BUG-04: cyclic transfersToNodeId cannot waive footings, and soaring columns do not support low beams', () => {
    const cyclicNodes: Record<string, SceneNodeLike> = {
      lvl1: { id: 'lvl1', type: 'level', level: 0 },
      colA: {
        id: 'colA',
        type: 'structural:column',
        parentId: 'lvl1',
        position: [0, 0, 0],
        heightM: 2.74,
        axialLoadLbs: 4000,
        transfersToNodeId: 'colB',
        footingWidthIn: 0,
        footingDepthIn: 0,
      },
      colB: {
        id: 'colB',
        type: 'structural:column',
        parentId: 'lvl1',
        position: [0, 0, 0],
        heightM: 2.74,
        axialLoadLbs: 4000,
        transfersToNodeId: 'colA',
        footingWidthIn: 0,
        footingDepthIn: 0,
      },
      // Non-column target (wall) cannot waive footing either
      w1: { id: 'w1', type: 'wall', parentId: 'lvl1', start: [4, 0], end: [4, 4], height: 2.74 },
      colC: {
        id: 'colC',
        type: 'structural:column',
        parentId: 'lvl1',
        position: [4, 0, 2],
        heightM: 2.74,
        axialLoadLbs: 4000,
        transfersToNodeId: 'w1',
        footingWidthIn: 0,
        footingDepthIn: 0,
      },
    }
    expect(resolvesToValidLowerColumn(cyclicNodes, cyclicNodes.colA!)).toBe(false)
    expect(resolvesToValidLowerColumn(cyclicNodes, cyclicNodes.colB!)).toBe(false)
    expect(resolvesToValidLowerColumn(cyclicNodes, cyclicNodes.colC!)).toBe(false)

    const lp = traceStructuralLoadPaths({ nodes: cyclicNodes })
    expect(lp.gravityLinks.every((l) => !l.continuous)).toBe(true)
    const audit = auditStructuralScene(cyclicNodes)
    const footingErrors = audit.findings.filter(
      (f) => f.category === 'column-footing' && f.codeRef === 'IRC R403.1',
    )
    expect(footingErrors.length).toBeGreaterThanOrEqual(3)

    // A 6m-tall column soaring 3.5m past a beam at elevationY = 1.5m must NOT be credited as supporting that beam
    const soarNodes: Record<string, SceneNodeLike> = {
      lvl1: { id: 'lvl1', type: 'level', level: 0 },
      bm1: {
        id: 'bm1',
        type: 'structural:beam',
        parentId: 'lvl1',
        start: [0, 0],
        end: [3, 0],
        elevationY: 1.5,
        depthIn: 11.875,
        role: 'floor-girder',
      },
      colTall: {
        id: 'colTall',
        type: 'structural:column',
        parentId: 'lvl1',
        position: [0, 0, 0],
        heightM: 6.0,
        footingWidthIn: 24,
        footingDepthIn: 12,
      },
    }
    const soarLp = traceStructuralLoadPaths({ nodes: soarNodes })
    const bmEnd0 = soarLp.gravityLinks.find((l) => l.fromNodeId === 'bm1' && Math.abs(l.position[0]) < 0.01)
    expect(bmEnd0?.continuous).toBe(false)
  })

  test('STR-A4-BUG-05: autopopulateStructuralScene defaults includeFoundation=false on upper levels & anchors BWL hold-downs to actual BWL walls', () => {
    const multiStory: Record<string, SceneNodeLike> = {
      bldg: { id: 'bldg', type: 'building' },
      lvl0: { id: 'lvl0', type: 'level', parentId: 'bldg', level: 0 },
      lvl1: { id: 'lvl1', type: 'level', parentId: 'bldg', level: 1 },
      w0a: { id: 'w0a', type: 'wall', parentId: 'lvl0', start: [0, 0], end: [10, 0], height: 2.74 },
      w0b: { id: 'w0b', type: 'wall', parentId: 'lvl0', start: [10, 0], end: [10, 8], height: 2.74 },
      w0c: { id: 'w0c', type: 'wall', parentId: 'lvl0', start: [10, 8], end: [0, 8], height: 2.74 },
      w0d: { id: 'w0d', type: 'wall', parentId: 'lvl0', start: [0, 8], end: [0, 0], height: 2.74 },
      w1a: { id: 'w1a', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [10, 0], height: 2.74 },
      w1b: { id: 'w1b', type: 'wall', parentId: 'lvl1', start: [10, 0], end: [10, 8], height: 2.74 },
      w1c: { id: 'w1c', type: 'wall', parentId: 'lvl1', start: [10, 8], end: [0, 8], height: 2.74 },
      w1d: { id: 'w1d', type: 'wall', parentId: 'lvl1', start: [0, 8], end: [0, 0], height: 2.74 },
    }
    const upperRes = autopopulateStructuralScene(multiStory, { levelId: 'lvl1' })
    const upperAsm = upperRes.createdNodes.find((n) => n.type === 'structural:assembly')
    expect((upperAsm?.visibleSystems as Record<string, boolean>)?.foundation).toBe(false)
    // No concrete sill-plate anchor bolts emitted on upper story by default
    expect(upperRes.createdNodes.some((n) => n.type === 'structural:connector' && n.sku === 'SSTB16')).toBe(false)

    // Detached secondary structure at x=[30..36] in high seismic SDC D2 should place its BWL hold-downs near x=30, not x=0
    const detached: Record<string, SceneNodeLike> = {
      lvl0: { id: 'lvl0', type: 'level', level: 0 },
      // Main house at x=[0..8], z=[0..6]
      m1: { id: 'm1', type: 'wall', parentId: 'lvl0', start: [0, 0], end: [8, 0], height: 2.74 },
      m2: { id: 'm2', type: 'wall', parentId: 'lvl0', start: [0, 6], end: [8, 6], height: 2.74 },
      // Detached studio at x=[30..36], z=[20..26]
      s1: { id: 's1', type: 'wall', parentId: 'lvl0', start: [30, 20], end: [36, 20], height: 2.74 },
      s2: { id: 's2', type: 'wall', parentId: 'lvl0', start: [30, 26], end: [36, 26], height: 2.74 },
    }
    const detRes = autopopulateStructuralScene(detached, {
      levelId: 'lvl0',
      design: { seismicCategory: 'D2', windMph: 135 },
    })
    const studioHd = detRes.createdNodes.find(
      (n) =>
        n.type === 'structural:connector' &&
        Array.isArray(n.attachedNodeIds) &&
        n.attachedNodeIds.includes('s1'),
    )
    expect(studioHd).toBeDefined()
    expect(studioHd!.position![0]).toBeGreaterThanOrEqual(30)
  })

  test('STR-A4-BUG-06: invalid/prototype firestopKind is guarded safely & soffit elevation adds levelBaseY', () => {
    expect(isApprovedFirestopMaterial('toString' as FirestopKind, '2x-lumber')).toBe(false)
    expect(isApprovedFirestopMaterial('nonexistent-kind' as FirestopKind, '2x-lumber')).toBe(false)

    const badOp = structuralAgentOperations.structural_place_firestop(
      {},
      {
        firestopKind: 'unknown-kind' as FirestopKind,
        start: [0, 0],
        end: [2, 0],
      },
    )
    expect(badOp.ok).toBe(false)

    // CAD builder falls back cleanly instead of crashing on unknown kind
    const cadGroup = buildFirestopCad({
      firestopKind: 'unknown-kind' as FirestopKind,
      mode: 'live',
    })
    expect(cadGroup.children.length).toBeGreaterThan(0)

    // Soffit firestop on an elevated level (wall.elevation = 3.0) adds levelBaseY
    const elevatedNodes: Record<string, SceneNodeLike> = {
      lvl2: { id: 'lvl2', type: 'level', level: 1 },
      w1: { id: 'w1', type: 'wall', parentId: 'lvl2', start: [0, 0], end: [6, 0], height: 2.74, elevation: 3.0 },
      kit: {
        id: 'kit',
        type: 'zone',
        parentId: 'lvl2',
        name: 'Kitchen Soffit',
        ceilingHeight: 2.44,
        polygon: [
          [0, 0],
          [4, 0],
          [4, 3],
          [0, 3],
        ],
      },
    }
    const derived = deriveRequiredFirestops({ nodes: elevatedNodes, levelId: 'lvl2' })
    const soffits = derived.filter((d) => d.firestopKind === 'soffit-drop-ceiling')
    expect(soffits.length).toBeGreaterThan(0)
    for (const s of soffits) {
      expect(s.elevationY).toBeCloseTo(3.0 + (2.44 - 0.3), 2)
    }
  })

  test('STR-A4-BUG-07: a single wall-horizontal-10ft fireblock cannot waive all 10 ft divisions on a 50 ft furred wall', () => {
    const nodes: Record<string, SceneNodeLike> = {
      lvl1: { id: 'lvl1', type: 'level', level: 0 },
      wFurred: {
        id: 'wFurred',
        type: 'wall',
        parentId: 'lvl1',
        name: 'Basement Furred Wall',
        furred: true,
        start: [0, 0],
        end: [15.24, 0], // 50 ft -> requires 4 vertical divisions at 10, 20, 30, 40 ft
        height: 2.74,
      },
      // Place only ONE vertical fireblock at 10 ft (3.048 m) referencing hostWallId='wFurred'
      fsOne: {
        id: 'fsOne',
        type: 'structural:firestop',
        parentId: 'lvl1',
        firestopKind: 'wall-horizontal-10ft',
        material: '2x-lumber',
        hostWallId: 'wFurred',
        start: [3.048, -0.07],
        end: [3.048, 0.07],
        elevationY: 0,
      },
    }
    const audit = auditStructuralScene(nodes)
    const missingFurr = audit.findings.filter(
      (f) => f.category === 'fire-blocking' && f.message.includes('Furred Wall Vertical Fireblock'),
    )
    // 10 ft division is satisfied, 20/30/40 ft divisions (3 of them) must still be flagged!
    expect(missingFurr.length).toBe(3)
  })

  test('STR-A4-BUG-08 & STR-A4-CON-03/04: buildAuditRecord restores X-Ray nodes; inspector-card & chat-card use ../render; materials have default fallbacks', () => {
    const rec: Record<string, SceneNodeLike> = {
      r1: { id: 'r1', type: 'roof', visible: false },
      w1: { id: 'w1', type: 'wall', visible: true },
    }
    const restored = buildAuditRecord(rec, ['r1'])
    expect(restored.r1?.visible).toBe(true)
    expect(rec.r1?.visible).toBe(false) // original untouched

    const root = path.resolve(import.meta.dir, '../..')
    const inspSrc = fs.readFileSync(path.join(root, 'src/ui/inspector-card.tsx'), 'utf8')
    expect(inspSrc).toContain("from '../render'")
    expect(inspSrc).toContain('buildAuditRecord(nodes, effectiveXrayHiddenIds)')
    expect(inspSrc).toContain('isRoofRole')

    const chatSrc = fs.readFileSync(path.join(root, 'src/ui/chat-card.tsx'), 'utf8')
    expect(chatSrc).toContain("from '../render'")

    const panelSrc = fs.readFileSync(path.join(root, 'src/ui/structural-panel.tsx'), 'utf8')
    expect(panelSrc).toContain('species: autoFrameDesign.species')
    expect(panelSrc).toContain('soilBearingPsf: autoFrameDesign.soilBearingPsf')

    // Material switch default fallbacks never return undefined
    const pool = createStructuralMaterialPool()
    expect(lumberMaterialForSpecies(pool, 'unknown' as LumberSpecies)).toBe(pool.lumberDfl)
    expect(beamMaterialForFamily(pool, 'unknown' as BeamMaterialFamily)).toBe(pool.lvlVeneer)
    expect(firestopMaterialForKind(pool, 'unknown' as FirestopMaterial)).toBe(pool.lumberSpf)
    pool.dispose()
  })

  test('STR-A4-OPT-01..04: dead X-Ray dep removed in assembly-renderer, per-level storiesAbove & wall height in load-path/pricing, hoisted foundation in skeleton, deflection-aware beam fallback', () => {
    const root = path.resolve(import.meta.dir, '../..')
    const rendererSrc = fs.readFileSync(path.join(root, 'src/nodes/assembly-renderer.tsx'), 'utf8')
    expect(rendererSrc).not.toContain('useStructuralUi')

    const skelSrc = fs.readFileSync(path.join(root, 'src/cad/building-skeleton.ts'), 'utf8')
    expect(skelSrc).toContain('const emitFoundation = showFoundation && isLowestWalledLevelInBuilding(nodes, levelId)')
    expect(skelSrc).toContain('normalizeCanonicalWallOpenings(canonicalWall.openings, wallLenM, wallH)')

    // Per-level storiesAbove in evaluateBracedWallLines
    const multiBwlNodes: Record<string, SceneNodeLike> = {
      lvl0: { id: 'lvl0', type: 'level', level: 0, height: 3.2 },
      lvl1: { id: 'lvl1', type: 'level', level: 1, height: 2.74 },
      asm0: { id: 'asm0', type: 'structural:assembly', parentId: 'lvl0', species: 'syp-2', designParams: { storiesAbove: 1 } },
      asm1: { id: 'asm1', type: 'structural:assembly', parentId: 'lvl1', species: 'spf-2', designParams: { storiesAbove: 0 } },
      rm0: { id: 'rm0', type: 'room', parentId: 'lvl0' },
      w0: { id: 'w0', type: 'wall', parentId: 'rm0', start: [0, 0], end: [6, 0] }, // inherits 3.2m height from lvl0 + nested under room!
      w1: { id: 'w1', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [6, 0] },
    }
    const bwls = evaluateBracedWallLines({ nodes: multiBwlNodes })
    const bwl0 = bwls.find((b) => b.wallIds.includes('w0'))
    const bwl1 = bwls.find((b) => b.wallIds.includes('w1'))
    expect(bwl0).toBeDefined()
    expect(bwl1).toBeDefined()
    expect(bwl0!.requiredPercent).toBeGreaterThan(bwl1!.requiredPercent)

    // Pricing resolves nested room wall's assembly (syp-2) and inherited 3.2m height (-> 12 ft stock studs)
    const bom = generateStructuralBom(multiBwlNodes)
    const sypStuds = bom.items.find((i) => i.sku.includes('SYP-2') && i.sku.includes('12FT'))
    expect(sypStuds).toBeDefined()

    // Deflection-aware fallback in sizeBeamOrHeader: force impossible maxDepthIn=7.25 on 30 ft span
    const fallbackBeam = sizeBeamOrHeader({
      spanFt: 30,
      tributaryWidthFt: 16,
      role: 'floor-girder',
      maxDepthIn: 7.25,
    })
    const shallowPool = BEAM_CATALOG.filter((c) => c.depthIn <= 7.3)
    const expectedBest = shallowPool
      .map((c) => checkBeamEntry(c, { spanFt: 30, tributaryWidthFt: 16, role: 'floor-girder', maxDepthIn: 7.25 }))
      .sort((a, b) => {
        const u = (r: typeof a) =>
          Math.max(
            r.bendingUtilization,
            r.shearUtilization,
            r.liveDeflectionIn / ((r.spanFt * 12) / 360),
            r.totalDeflectionIn / ((r.spanFt * 12) / 240),
          )
        return u(a) - u(b)
      })[0]!
    expect(fallbackBeam.entry.id).toBe(expectedBest.entry.id)
  })

  test('STR-A4-CON-01 & STR-A4-CON-02: firestop parametrics derive syncs codeRef & resets unapproved material; agent-tools v0.2.1 & preferredColumnType', () => {
    const derived = structuralFirestopParametrics.derive?.(
      {
        id: 'fs1',
        type: 'structural:firestop',
        firestopKind: 'penetration-firestop',
        material: '2x-lumber', // unapproved for penetration-firestop!
        codeRef: 'IRC R302.11(2)',
      } as never,
      { firestopKind: 'penetration-firestop' },
    )
    expect(derived?.codeRef).toBe('IRC R302.11(5)')
    expect(derived?.material).toBe('intumescent-collar')

    expect(structuralAgentTools.version).toBe('0.2.1')
    const sizeTool = structuralAgentTools.tools.find((t) => t.name === 'structural_size_member')
    expect(sizeTool?.input).toHaveProperty('preferredColumnType')

    const sizedSteel = structuralAgentOperations.structural_size_member(
      {},
      {
        memberKind: 'column',
        axialLoadLbs: 10000,
        unbracedHeightFt: 9,
        preferredColumnType: 'steel-hss',
      },
    )
    expect(sizedSteel.ok).toBe(true)
    const colResult = (sizedSteel.data as { result: { entry: { columnType: string } } }).result
    expect(colResult.entry.columnType).toBe('steel-hss')
  })

  test('Phase 4 Re-Audit Hardening: NaN firestop elevationY/start cannot wildcard-satisfy tiers & ground column cannot transfer UPWARD to higher story', () => {
    // 1. 22 ft tall wall requires 10 ft & 20 ft firestops; a poisoned firestop with elevationY: NaN & start: [NaN, 0] must NOT satisfy either tier
    const balloonNodes: Record<string, SceneNodeLike> = {
      lvl1: { id: 'lvl1', type: 'level', level: 0 },
      wBalloon: { id: 'wBalloon', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [4, 0], height: 6.7 },
      fsPoison: {
        id: 'fsPoison',
        type: 'structural:firestop',
        parentId: 'lvl1',
        firestopKind: 'wall-vertical-10ft',
        material: '2x-lumber',
        hostWallId: 'wBalloon',
        start: [Number.NaN, 0],
        end: [4, 0],
        elevationY: Number.NaN,
      },
    }
    const balloonAudit = auditStructuralScene(balloonNodes)
    const missingTiers = balloonAudit.findings.filter(
      (f) => f.category === 'fire-blocking' && f.message.includes('Wall Fire Blocking'),
    )
    expect(missingTiers.length).toBe(2)

    // 2. Ground-floor column pointing UPWARD to an upper-level column with a footing must NOT waive ground footing
    const upwardNodes: Record<string, SceneNodeLike> = {
      lvl0: { id: 'lvl0', type: 'level', level: 0 },
      lvl1: { id: 'lvl1', type: 'level', level: 1 },
      colGround: {
        id: 'colGround',
        type: 'structural:column',
        parentId: 'lvl0',
        position: [0, 0, 0],
        heightM: 2.74,
        axialLoadLbs: 4000,
        transfersToNodeId: 'colUpper',
        footingWidthIn: 0,
        footingDepthIn: 0,
      },
      colUpper: {
        id: 'colUpper',
        type: 'structural:column',
        parentId: 'lvl1',
        position: [0, 0, 0],
        heightM: 2.74,
        axialLoadLbs: 4000,
        footingWidthIn: 24,
        footingDepthIn: 12,
      },
    }
    expect(resolvesToValidLowerColumn(upwardNodes, upwardNodes.colGround!)).toBe(false)

    // 3. Inspector card resolves per-level assembly design via resolveNodeLevelId
    const root = path.resolve(import.meta.dir, '../..')
    const inspSrc = fs.readFileSync(path.join(root, 'src/ui/inspector-card.tsx'), 'utf8')
    expect(inspSrc).toContain('resolveNodeLevelId(auditRecord, raw)')
  })
})
