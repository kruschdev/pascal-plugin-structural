import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import { type InstancedMesh, Matrix4, MeshStandardMaterial, Vector3 } from 'three'
import { structuralAgentOperations } from '../agent-operations'
import { structuralAgentTools } from '../agent-tools'
import { buildBuildingSkeletonGroup } from '../cad/building-skeleton'
import { createStructuralMaterialPool } from '../cad/materials'
import { auditStructuralScene } from '../irc/audit'
import { autopopulateStructuralScene } from '../irc/autopopulate'
import { deriveRequiredFirestops } from '../irc/fireblocking'
import { evaluateBracedWallLines, traceStructuralLoadPaths } from '../irc/load-path'
import { generateStructuralBom } from '../irc/pricing'
import { generateStructuralSchedulePack } from '../irc/schedule'
import { sizeFloorSystem } from '../irc/sizing'
import { BEAM_CATALOG, type SceneNodeLike, getConnectorBySku } from '../irc/tables'
import { computeSkeletonFingerprint } from '../nodes/assembly-renderer'
import { StructuralAssemblyNode } from '../nodes/assembly'
import { StructuralBeamNode, buildStructuralBeamFloorplan, getStructuralBeamPorts } from '../nodes/beam'
import { StructuralFirestopNode, buildStructuralFirestopFloorplan } from '../nodes/firestop'
import {
  structuralAssemblyParametrics,
  structuralBeamParametrics,
  structuralFirestopParametrics,
} from '../nodes/parametrics'

function extractBucketCenters(group: ReturnType<typeof buildBuildingSkeletonGroup>, bucketName: string): Vector3[] {
  const inst = group.children.find((c) => c.name === `structural-skeleton-${bucketName}`) as InstancedMesh | undefined
  if (!inst) return []
  const out: Vector3[] = []
  const mat = new Matrix4()
  for (let i = 0; i < inst.count; i++) {
    inst.getMatrixAt(i, mat)
    out.push(new Vector3().setFromMatrixPosition(mat))
  }
  return out
}

describe('Round 6 Audit Regression Suite (STR-B1..B8, STR-O1..O6, STR-C1..C3)', () => {
  test('STR-B1 & STR-B2: schedule pack preserves per-level storiesAbove/soilBearingPsf and load-path/BWL honor assembly designParams', () => {
    const nodes: Record<string, SceneNodeLike> = {
      lvl1: { id: 'lvl1', type: 'level', level: 0, height: 2.74 },
      lvl2: { id: 'lvl2', type: 'level', level: 1, height: 2.44 },
      asm1: {
        id: 'asm1',
        type: 'structural:assembly',
        parentId: 'lvl1',
        designParams: {
          storiesAbove: 1,
          soilBearingPsf: 3000,
          windMph: 140,
          seismicCategory: 'D2',
          exposure: 'D',
        },
      },
      asm2: {
        id: 'asm2',
        type: 'structural:assembly',
        parentId: 'lvl2',
        designParams: {
          storiesAbove: 0,
          soilBearingPsf: 1500,
          windMph: 115,
          seismicCategory: 'B',
          exposure: 'B',
        },
      },
      // Ground floor wall (lvl1: wind 140, SDC D2, storiesAbove 1 -> 55% required)
      w1: { id: 'w1', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [10, 0], height: 2.74 },
      // Upper story wall (lvl2: wind 115, SDC B, storiesAbove 0 -> 16% required, NOT clobbered by asm1!)
      w2: { id: 'w2', type: 'wall', parentId: 'lvl2', start: [0, 0], end: [10, 0], height: 2.44 },
    }

    // 1. Direct evaluateBracedWallLines resolves per-level windMph, seismicCategory, and storiesAbove
    const bwls = evaluateBracedWallLines({ nodes })
    const bwl1 = bwls.find((b) => b.wallIds.includes('w1'))!
    const bwl2 = bwls.find((b) => b.wallIds.includes('w2'))!
    expect(bwl1.requiredPercent).toBe(55)
    expect(bwl1.requiresPlateWashers).toBe(true)
    expect(bwl2.requiredPercent).toBe(16)
    expect(bwl2.requiresPlateWashers).toBe(false)

    // 2. Direct traceStructuralLoadPaths merges assemblies[0]?.designParams (wind 140 / SDC D2 uplift requirements)
    const lp = traceStructuralLoadPaths({ nodes })
    expect(lp.upliftContinuous).toBe(false)
    expect(lp.upliftFindings.some((f) => f.includes('140 mph') || f.includes('D2'))).toBe(true)

    // 3. generateStructuralSchedulePack passes designOverride (undefined), NOT merged asm1 designParams!
    const pack = generateStructuralSchedulePack(nodes)
    const packBwl2 = pack.loadPath.bracedWallLines.find((b) => b.wallIds.includes('w2'))!
    expect(packBwl2.requiredPercent).toBe(16)
    expect(packBwl2.requiresPlateWashers).toBe(false)
  })

  test('STR-B3: StructuralBeamNode & parametrics accept W24x104/W21x93, and pointLoadLbs/storiesSupported persist into audit', () => {
    const w24 = BEAM_CATALOG.find((b) => b.id === 'steel-w24x104')!
    const w21 = BEAM_CATALOG.find((b) => b.id === 'steel-w21x93')!
    expect(w24.widthIn).toBeGreaterThan(12)
    expect(w21.allowableShearLbs).toBeGreaterThan(100000)

    const parsedW24 = StructuralBeamNode.parse({
      id: 'strbm_w24',
      beamType: 'steel-w',
      designation: w24.designation,
      widthIn: w24.widthIn,
      depthIn: w24.depthIn,
      bearingLengthIn: 24,
      endReactionLbs: w24.allowableShearLbs,
      pointLoadLbs: 12000,
      storiesSupported: 2,
    })
    expect(parsedW24.widthIn).toBe(12.8)
    expect(parsedW24.endReactionLbs).toBe(180750)
    expect(parsedW24.pointLoadLbs).toBe(12000)
    expect(parsedW24.storiesSupported).toBe(2)

    const parsedW21 = StructuralBeamNode.parse({
      id: 'strbm_w21',
      beamType: 'steel-w',
      designation: w21.designation,
      widthIn: w21.widthIn,
      depthIn: w21.depthIn,
      endReactionLbs: w21.allowableShearLbs,
    })
    expect(parsedW21.endReactionLbs).toBe(187920)

    const widthField = structuralBeamParametrics.groups[0]!.fields.find((f) => f.key === 'widthIn')
    const bearingField = structuralBeamParametrics.groups[1]!.fields.find((f) => f.key === 'bearingLengthIn')
    expect(widthField && 'max' in widthField ? widthField.max : 0).toBe(16)
    expect(bearingField && 'max' in bearingField ? bearingField.max : 0).toBe(36)

    // Place a beam with pointLoadLbs + storiesSupported and verify persistence + audit sensitivity
    const placed = structuralAgentOperations.structural_place_beam(
      {},
      {
        start: [0, 0],
        end: [4.2, 0],
        role: 'transfer-beam',
        pointLoadLbs: 9500,
        storiesSupported: 2,
        autoPlaceHangers: false,
      },
    )
    expect(placed.ok).toBe(true)
    const beamNode = placed.createdNodes![0]!
    expect(beamNode.pointLoadLbs).toBe(9500)
    expect(beamNode.storiesSupported).toBe(2)

    // Undersize the beam to 2-ply 2x8 while keeping pointLoadLbs: 15000 -> audit MUST flag overstress!
    const undersized: SceneNodeLike = {
      ...beamNode,
      id: 'strbm_under',
      beamType: 'dimensional-built-up',
      designation: '(2) 2x8 Header / Beam',
      widthIn: 3.0,
      depthIn: 7.25,
      plyCount: 2,
      pointLoadLbs: 15000,
      storiesSupported: 2,
    }
    const audit = auditStructuralScene({ strbm_under: undersized })
    expect(audit.findings.some((f) => f.nodeId === 'strbm_under' && f.category === 'beam-sizing')).toBe(true)
  })

  test('STR-B4: sizeFloorSystem preserves residential 40/10 psf spans and derates heavy commercial 100/25 psf floors', () => {
    // Residential 40/10 psf: loadSpanFactor === 1.0 (exact catalog spans preserved)
    const resTji = sizeFloorSystem({ clearSpanFt: 17.5, crossLengthFt: 24, system: 'tji-ijoist', spacingIn: 16, liveLoadPsf: 40, deadLoadPsf: 10 })
    expect(resTji.girderLinesNeeded).toBe(0)
    expect(resTji.maxAllowableSpanFt).toBe(18.0)

    // Heavy commercial 100/25 psf: 17.5 ft clear span exceeds derated TJI-560 max (~16.44 ft) -> adds intermediate girder!
    const comTji = sizeFloorSystem({ clearSpanFt: 17.5, crossLengthFt: 24, system: 'tji-ijoist', spacingIn: 16, liveLoadPsf: 100, deadLoadPsf: 25 })
    expect(comTji.girderLinesNeeded).toBeGreaterThanOrEqual(1)
    expect(comTji.maxAllowableSpanFt).toBeLessThan(resTji.maxAllowableSpanFt)

    // Open-web truss: 18 ft clear span under 40/10 psf uses 14" truss (0 girders), under 100/25 psf upgrades to 24" truss
    const resTruss = sizeFloorSystem({ clearSpanFt: 18, crossLengthFt: 24, system: 'open-web-truss', liveLoadPsf: 40, deadLoadPsf: 10 })
    const comTruss = sizeFloorSystem({ clearSpanFt: 18, crossLengthFt: 24, system: 'open-web-truss', liveLoadPsf: 100, deadLoadPsf: 25 })
    expect(resTruss.depthIn).toBe(14)
    expect(comTruss.depthIn).toBeGreaterThan(resTruss.depthIn)

    // Dimensional: 12.5 ft clear span @ 16" OC DF-L #2 upgrades 2x8 -> 2x12 at 100/25 psf, and 14.5 ft adds intermediate girder
    const resDim = sizeFloorSystem({ clearSpanFt: 12.5, crossLengthFt: 20, system: 'dimensional', spacingIn: 16, liveLoadPsf: 40, deadLoadPsf: 10 })
    const comDim = sizeFloorSystem({ clearSpanFt: 12.5, crossLengthFt: 20, system: 'dimensional', spacingIn: 16, liveLoadPsf: 100, deadLoadPsf: 25 })
    expect(resDim.depthIn).toBe(7.25)
    expect(comDim.depthIn).toBe(11.25)
    const resDim14 = sizeFloorSystem({ clearSpanFt: 14.5, crossLengthFt: 20, system: 'dimensional', spacingIn: 16, liveLoadPsf: 40, deadLoadPsf: 10 })
    const comDim14 = sizeFloorSystem({ clearSpanFt: 14.5, crossLengthFt: 20, system: 'dimensional', spacingIn: 16, liveLoadPsf: 100, deadLoadPsf: 25 })
    expect(resDim14.girderLinesNeeded).toBe(0)
    expect(comDim14.girderLinesNeeded).toBeGreaterThanOrEqual(1)
  })

  test('STR-B5: placement ops reject NaN/degenerate spans, and audit/floorplan honor host node.position translation', () => {
    expect(
      structuralAgentOperations.structural_place_beam({}, { start: [Number.NaN, 0], end: [4, 0] }).ok,
    ).toBe(false)
    expect(
      structuralAgentOperations.structural_place_beam({}, { start: [1, 1], end: [1.02, 1] }).ok,
    ).toBe(false)
    expect(
      structuralAgentOperations.structural_place_column({}, { position: [0, Number.POSITIVE_INFINITY, 0] }).ok,
    ).toBe(false)
    expect(
      structuralAgentOperations.structural_place_connector({}, { sku: 'H2.5A', position: [0, 0, Number.NaN] }).ok,
    ).toBe(false)
    expect(
      structuralAgentOperations.structural_place_firestop(
        {},
        { firestopKind: 'wall-vertical-10ft', start: [2, 2], end: [2.01, 2] },
      ).ok,
    ).toBe(false)
    // Point-like penetration-firestop IS allowed with < 0.05 m span
    const penFs = structuralAgentOperations.structural_place_firestop(
      {},
      { firestopKind: 'penetration-firestop', start: [2, 2], end: [2, 2], quantity: 3 },
    )
    expect(penFs.ok).toBe(true)
    expect(penFs.createdNodes![0]!.quantity).toBe(3)

    // 2D floorplan builders honor node.position [dx, dy, dz]
    const movedBeam = StructuralBeamNode.parse({
      id: 'strbm_moved',
      position: [5, 0.5, 10],
      start: [0, 0],
      end: [4, 0],
    })
    const beamFp = buildStructuralBeamFloorplan(movedBeam, {} as never)
    expect(beamFp.kind).toBe('group')
    if (beamFp.kind === 'group') {
      const ln = beamFp.children[0]!
      if (ln.kind === 'line') {
        expect(ln.x1).toBe(5)
        expect(ln.y1).toBe(10)
        expect(ln.x2).toBe(9)
        expect(ln.y2).toBe(10)
      }
    }

    const movedFs = StructuralFirestopNode.parse({
      id: 'strfs_moved',
      position: [3, 1.0, 4],
      start: [0, 0],
      end: [2, 0],
    })
    const fsFp = buildStructuralFirestopFloorplan(movedFs, {} as never)
    if (fsFp.kind === 'group') {
      const ln = fsFp.children[0]!
      if (ln.kind === 'line') {
        expect(ln.x1).toBe(3)
        expect(ln.y1).toBe(4)
        expect(ln.x2).toBe(5)
        expect(ln.y2).toBe(4)
      }
    }

    // auditStructuralScene honors node.position on structural:beam (bearing onto walls at z = 10) and structural:firestop (tall wall @ z = 10)
    const sceneWithTranslatedNodes: Record<string, SceneNodeLike> = {
      w_left: { id: 'w_left', type: 'wall', start: [5, 9], end: [5, 11], height: 3.6 },
      w_right: { id: 'w_right', type: 'wall', start: [9, 9], end: [9, 11], height: 2.74 },
      bm: {
        id: 'bm',
        type: 'structural:beam',
        position: [5, 0, 10],
        start: [0, 0],
        end: [4, 0],
        elevationY: 2.4,
        role: 'floor-girder',
        beamType: 'lvl',
        designation: '(2) 1-3/4"x11-7/8" 2.0E LVL',
        widthIn: 3.5,
        depthIn: 11.875,
        plyCount: 2,
        bearingLengthIn: 3.0,
      },
      fs_left: {
        id: 'fs_left',
        type: 'structural:firestop',
        position: [5, 3.048, 9],
        start: [0, 0],
        end: [0, 2],
        elevationY: 0,
        firestopKind: 'wall-vertical-10ft',
        material: '2x-lumber',
        hostWallId: 'w_left',
      },
    }
    const audit = auditStructuralScene(sceneWithTranslatedNodes)
    expect(audit.findings.filter((f) => f.category === 'load-path')).toHaveLength(0)
    expect(audit.findings.filter((f) => f.category === 'fire-blocking')).toHaveLength(0)
  })

  test('STR-B6: computeSkeletonFingerprint tracks same-story zone/room category & material while preserving cross-story isolation', () => {
    const asm0: SceneNodeLike = { id: 'asm0', type: 'structural:assembly', parentId: 'lvl0', visible: true }
    const base: Record<string, SceneNodeLike> = {
      lvl0: { id: 'lvl0', type: 'level', level: 0, height: 2.74 },
      lvl1: { id: 'lvl1', type: 'level', level: 1, height: 2.44 },
      w0: { id: 'w0', type: 'wall', parentId: 'lvl0', start: [0, 0], end: [6, 0], height: 2.74 },
      z0: {
        id: 'z0',
        type: 'zone',
        parentId: 'lvl0',
        name: 'Bedroom',
        category: 'indoor',
        material: 'hardwood',
        polygon: [[0, 0], [6, 0], [6, 4], [0, 4]],
      },
      z1: {
        id: 'z1',
        type: 'room',
        parentId: 'lvl1',
        name: 'Upper Study',
        category: 'indoor',
        polygon: [[0, 0], [6, 0], [6, 4], [0, 4]],
      },
    }
    const fp0 = computeSkeletonFingerprint(asm0, base)

    // Cross-story room edit on lvl1 MUST NOT invalidate lvl0 fingerprint (R3-OPT-02 preserved!)
    const crossStoryEdit: Record<string, SceneNodeLike> = {
      ...base,
      z1: { ...base.z1!, name: 'Upper Bathroom', category: 'wet' },
    }
    expect(computeSkeletonFingerprint(asm0, crossStoryEdit)).toBe(fp0)

    // Same-story zone category/material/name edits MUST invalidate lvl0 fingerprint!
    expect(
      computeSkeletonFingerprint(asm0, { ...base, z0: { ...base.z0!, category: 'outdoor' } }),
    ).not.toBe(fp0)
    expect(
      computeSkeletonFingerprint(asm0, { ...base, z0: { ...base.z0!, material: 'water' } }),
    ).not.toBe(fp0)

    const rendererSrc = fs.readFileSync(
      path.resolve(import.meta.dir, '../nodes/assembly-renderer.tsx'),
      'utf8',
    )
    expect(rendererSrc).toContain('assembly: latestNodes[node.id] ?? assembly')
  })

  test('STR-B7: generateStructuralBom escapes formula-injection characters and quotes in CSV cells', () => {
    const bom = generateStructuralBom({
      bm_inj: {
        id: 'bm_inj',
        type: 'structural:beam',
        start: [0, 0],
        end: [3.6, 0],
        designation: '=CMD|\'/C calc\'!A0 "evil"',
        beamType: 'lvl',
        widthIn: 3.5,
        depthIn: 11.875,
      },
      con_inj: {
        id: 'con_inj',
        type: 'structural:connector',
        sku: '+SUM(A1:A2)',
        quantity: 2,
      },
    })
    expect(bom.csv).toContain(`"'=CMD|'/C calc'!A0 ""evil"""`)
    expect(bom.csv).toContain(`"'+SUM(A1:A2)"`)
    expect(bom.csv).not.toContain(`"=CMD`)
    expect(bom.csv).not.toContain(`"+SUM`)
  })

  test('STR-B8: deriveRequiredFirestops resolves Pascal stair run from child stair-segments or stair.length and rise from stair.totalRise', () => {
    const nodes: Record<string, SceneNodeLike> = {
      lvl0: { id: 'lvl0', type: 'level', level: 0, height: 3.0 },
      w1: { id: 'w1', type: 'wall', parentId: 'lvl0', start: [0, 0], end: [8, 0], height: 3.0 },
      stair1: {
        id: 'stair1',
        type: 'stair',
        parentId: 'lvl0',
        position: [1, 0, 1],
        rotation: 0,
        width: 1.1,
        totalRise: 3.1,
        children: ['sseg_a', 'sseg_b'],
      },
      sseg_a: { id: 'sseg_a', type: 'stair-segment', parentId: 'stair1', length: 2.1, height: 1.55 },
      sseg_b: { id: 'sseg_b', type: 'stair-segment', parentId: 'stair1', length: 1.9, height: 1.55 },
    }
    const fs = deriveRequiredFirestops({ nodes, levelId: 'lvl0' }).filter(
      (f) => f.firestopKind === 'stair-stringer',
    )
    expect(fs).toHaveLength(2)
    const topFs = fs.find((f) => f.id.includes('top'))!
    // Run = 2.1 + 1.9 = 4.0 m from z = 1 -> top stringer firestop at z = 5.0, elevationY = 0 + 3.1 - 0.25 = 2.85
    expect(topFs.start[1]).toBeCloseTo(5.0, 3)
    expect(topFs.elevationY).toBeCloseTo(2.85, 3)

    // Direct stair.length fallback when no child stair-segments exist
    const directFs = deriveRequiredFirestops({
      nodes: {
        s2: { id: 's2', type: 'stair', position: [0, 0, 0], length: 2.65, width: 1.0 },
        w2: { id: 'w2', type: 'wall', start: [0, 0], end: [6, 0], height: 2.9 },
      },
      levelId: null,
    }).filter((f) => f.firestopKind === 'stair-stringer')
    const topDirect = directFs.find((f) => f.id.includes('top'))!
    expect(topDirect.start[1]).toBeCloseTo(2.65, 3)
    // Rise falls back to levelCeilingY - levelBaseY = 2.9 -> elevationY = 2.65
    expect(topDirect.elevationY).toBeCloseTo(2.65, 3)
  })

  test('STR-O1..O6 & STR-C1..C3: shed roof clipping, capacity-honest size_member, lazy material pool, case-insensitive SKU, and script/doc hygiene', () => {
    // STR-O1: Shed roof routes rafters through pushClippedStrut and gates hurricane ties on isPointAboveHosts + inFootprint
    const H = 2.7
    const shedWithHostNodes: Record<string, SceneNodeLike> = {
      lvl0: { id: 'lvl0', type: 'level', level: 0, height: H },
      r_main: { id: 'r_main', type: 'roof', parentId: 'lvl0', position: [0, H, 0], rotation: 0 },
      rs_main: {
        id: 'rs_main',
        type: 'roof-segment',
        parentId: 'r_main',
        position: [0, 0, 0],
        rotation: 0,
        roofType: 'gable',
        width: 12,
        depth: 8,
        pitch: 33.69, // peak at H + 2.67
        overhang: 0.35,
        wallHeight: 0,
      },
      r_shed: { id: 'r_shed', type: 'roof', parentId: 'lvl0', position: [0, H, 3.5], rotation: 0 },
      rs_shed: {
        id: 'rs_shed',
        type: 'roof-segment',
        parentId: 'r_shed',
        position: [0, 0, 0],
        rotation: 0,
        roofType: 'shed',
        width: 6,
        depth: 4, // z = 1.5..5.5: high edge at z = 1.5 sits UNDER rs_main, low eave at z = 5.5 is outside!
        pitch: 14.04,
        overhang: 0.3,
        wallHeight: 0,
      },
    }
    const shedGroup = buildBuildingSkeletonGroup({
      assembly: {
        id: 'asm_shed',
        type: 'structural:assembly',
        parentId: 'lvl0',
        visibleSystems: {
          walls: false,
          floor: false,
          roof: true,
          beams: false,
          columns: false,
          connectors: true,
          firestop: false,
          foundation: false,
        },
      },
      nodes: shedWithHostNodes,
    })
    const ties = extractBucketCenters(shedGroup, 'galv-steel')
    // Low eave ties at z ≈ 5.46 are emitted, while buried high-edge ties at z ≈ 1.54 under rs_main are suppressed!
    expect(ties.some((t) => Math.abs(t.z - 5.46) < 0.15)).toBe(true)
    expect(ties.filter((t) => Math.abs(t.z - 1.54) < 0.15)).toHaveLength(0)
    const skelSrc = fs.readFileSync(path.resolve(import.meta.dir, '../cad/building-skeleton.ts'), 'utf8')
    expect(skelSrc).toContain("if (isPointAboveHosts(pTieHigh, 0.06) && inFootprint(pTieHigh, 0.25))")
    expect(skelSrc).toContain("if (isPointAboveHosts(pTieLow, 0.06) && inFootprint(pTieLow, 0.25))")

    // STR-O2: capacity-honest ok + roof role storiesSupported=0 + level assembly designParams fallback
    const roofBeamSized = structuralAgentOperations.structural_size_member(
      {},
      { memberKind: 'beam', role: 'ridge-beam', spanFt: 14, design: { storiesAbove: 2 } },
    )
    expect(roofBeamSized.ok).toBe(true)
    const overloadedTie = structuralAgentOperations.structural_size_member(
      {},
      { memberKind: 'hurricane-tie', upliftDemandLbs: 9000 },
    )
    expect(overloadedTie.ok).toBe(false)
    const overloadedHd = structuralAgentOperations.structural_size_member(
      {},
      { memberKind: 'hold-down', upliftDemandLbs: 25000 },
    )
    expect(overloadedHd.ok).toBe(false)
    const overloadedRoof = structuralAgentOperations.structural_size_member(
      {},
      { memberKind: 'roof', roofSystem: 'stick-rafter', spanFt: 70 },
    )
    expect(overloadedRoof.ok).toBe(false)

    // Place column on a level with weak 1000 psf soil in structural:assembly -> inherits 1000 psf soil without explicit arg!
    const colTool = structuralAgentTools.tools.find((t) => t.name === 'structural_place_column')!
    const parsedColInput = colTool.input.soilBearingPsf!.safeParse(undefined)
    expect(parsedColInput.success).toBe(true)
    expect(parsedColInput.data).toBeUndefined()
    const parsedFrostInput = colTool.input.frostDepthIn!.safeParse(undefined)
    expect(parsedFrostInput.success).toBe(true)
    expect(parsedFrostInput.data).toBeUndefined()
    const softSoilCol = structuralAgentOperations.structural_place_column(
      {
        lvl_soft: { id: 'lvl_soft', type: 'level', level: 0 },
        asm_soft: {
          id: 'asm_soft',
          type: 'structural:assembly',
          parentId: 'lvl_soft',
          designParams: { soilBearingPsf: 1000, frostDepthIn: 48 },
        },
      },
      { levelId: 'lvl_soft', position: [0, 0, 0], axialLoadLbs: 12000 },
    )
    const firmSoilCol = structuralAgentOperations.structural_place_column(
      {},
      { position: [0, 0, 0], axialLoadLbs: 12000, soilBearingPsf: 3000 },
    )
    expect(Number(softSoilCol.createdNodes![0]!.footingWidthIn)).toBeGreaterThan(
      Number(firmSoilCol.createdNodes![0]!.footingWidthIn),
    )

    // STR-O3: lazy createStructuralMaterialPool() only allocates accessed materials and disposes cleanly
    const pool = createStructuralMaterialPool()
    let disposedCount = 0
    const origDispose = MeshStandardMaterial.prototype.dispose
    MeshStandardMaterial.prototype.dispose = function () {
      disposedCount += 1
      origDispose.call(this)
    }
    try {
      const m1 = pool.galvanizedSteel
      const m2 = pool.galvanizedSteel
      expect(m1).toBe(m2)
      pool.dispose()
      expect(disposedCount).toBe(1)
    } finally {
      MeshStandardMaterial.prototype.dispose = origDispose
    }

    // STR-O5: case-insensitive getConnectorBySku + firestop quantity in BOM
    expect(getConnectorBySku('  hdu5-sds2.5 ')?.sku).toBe('HDU5-SDS2.5')
    expect(getConnectorBySku('h2.5a')?.sku).toBe('H2.5A')
    const fsBom = generateStructuralBom({
      fs_q: {
        id: 'fs_q',
        type: 'structural:firestop',
        firestopKind: 'penetration-firestop',
        material: 'intumescent-collar',
        start: [0, 0],
        end: [0, 0],
        quantity: 6,
      },
    })
    expect(fsBom.items[0]?.quantity).toBe(6)

    // STR-O4, STR-O6 & STR-C1..C3: clipboard await, check-render-entry regex, W24x104 docs
    const rootDir = path.resolve(import.meta.dir, '../..')
    const schedViewSrc = fs.readFileSync(path.join(rootDir, 'src/ui/schedule-view.tsx'), 'utf8')
    expect(schedViewSrc).toContain('await navigator.clipboard.writeText(content)')
    const gateSrc = fs.readFileSync(path.join(rootDir, 'scripts/check-render-entry.ts'), 'utf8')
    expect(gateSrc).toContain('/^(?:(?:three|react|react-dom|next)(?:\\/|$)|@pascal-app\\/|node:|bun:)/')
    const readmeSrc = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8')
    const mediaKitSrc = fs.readFileSync(path.join(rootDir, 'docs/MEDIA-KIT.md'), 'utf8')
    expect(readmeSrc).toContain('`W8x18` to `W24x104`')
    expect(mediaKitSrc).toContain('`W8x18` to `W24x104`')
  })

  test('Phase 4 convergence delta: outdoor/water framing & draftstop suppression, reversed assembly order, position-translated dedup/ports/firestop, commercial girder snap, open-web-truss cap, species sync, and CSV newline/space escaping', () => {
    // 1. Actual buildBuildingSkeletonGroup framing suppression on { material: 'water' } and { category: 'outdoor' } / { roomCategory: 'patio' }
    const outdoorScene: Record<string, SceneNodeLike> = {
      lvl0: { id: 'lvl0', type: 'level', level: 0, height: 2.74 },
      // Enclosed indoor room x = 0..6, z = 0..6
      w_n: { id: 'w_n', type: 'wall', parentId: 'lvl0', start: [0, 0], end: [6, 0], height: 2.74 },
      w_e: { id: 'w_e', type: 'wall', parentId: 'lvl0', start: [6, 0], end: [6, 6], height: 2.74 },
      w_s: { id: 'w_s', type: 'wall', parentId: 'lvl0', start: [6, 6], end: [0, 6], height: 2.74 },
      w_w: { id: 'w_w', type: 'wall', parentId: 'lvl0', start: [0, 6], end: [0, 0], height: 2.74 },
      slab_indoor: {
        id: 'slab_indoor',
        type: 'slab',
        parentId: 'lvl0',
        name: 'Slab 1',
        polygon: [[0, 0], [6, 0], [6, 6], [0, 6]],
      },
      // Enclosed courtyard walls x = 8..20, z = 0..12 (> 1,000 sq ft) so geometric enclosure alone cannot filter it!
      cw_n: { id: 'cw_n', type: 'wall', parentId: 'lvl0', start: [8, 0], end: [20, 0], height: 2.74 },
      cw_e: { id: 'cw_e', type: 'wall', parentId: 'lvl0', start: [20, 0], end: [20, 12], height: 2.74 },
      cw_s: { id: 'cw_s', type: 'wall', parentId: 'lvl0', start: [20, 12], end: [8, 12], height: 2.74 },
      cw_w: { id: 'cw_w', type: 'wall', parentId: 'lvl0', start: [8, 12], end: [8, 0], height: 2.74 },
      zone_outdoor: {
        id: 'zone_outdoor',
        type: 'zone',
        parentId: 'lvl0',
        name: 'Zone 2',
        category: 'outdoor',
        polygon: [[8, 0], [20, 0], [20, 12], [8, 12]],
      },
      slab_courtyard: {
        id: 'slab_courtyard',
        type: 'slab',
        parentId: 'lvl0',
        name: 'Slab 2',
        polygon: [[8, 0], [20, 0], [20, 12], [8, 12]],
      },
      slab_water: {
        id: 'slab_water',
        type: 'slab',
        parentId: 'lvl0',
        name: 'Slab 3',
        material: 'water',
        polygon: [[22, 0], [34, 0], [34, 12], [22, 12]],
      },
    }
    const skelGroup = buildBuildingSkeletonGroup({
      assembly: {
        id: 'asm_out',
        type: 'structural:assembly',
        parentId: 'lvl0',
        floorSystem: 'dimensional',
        visibleSystems: {
          walls: false,
          floor: true,
          roof: false,
          beams: false,
          columns: false,
          connectors: false,
          firestop: false,
          foundation: false,
        },
      },
      nodes: outdoorScene,
    })
    const floorLumber = extractBucketCenters(skelGroup, 'lumber')
    // Indoor slab (x = 0..6) emits dimensional floor joists, while courtyard outdoor zone (x = 8..20) & water slab (x = 22..34) emit ZERO!
    expect(floorLumber.some((p) => p.x > 0.5 && p.x < 5.5)).toBe(true)
    expect(floorLumber.filter((p) => p.x > 7.5)).toHaveLength(0)

    // Draftstopping also excludes slabs overlapping outdoorZonePolys ({ category: 'outdoor' }) and { material: 'water' }
    const draftstops = deriveRequiredFirestops({
      nodes: outdoorScene,
      levelId: 'lvl0',
      floorSystem: 'open-web-truss',
      hasAttic: true,
    }).filter((f) => f.firestopKind === 'floor-draftstop' || f.firestopKind === 'attic-draftstop')
    expect(draftstops).toHaveLength(0)

    // computeSkeletonFingerprint tracks roomCategory
    const fpBase = computeSkeletonFingerprint(
      { id: 'asm_out', type: 'structural:assembly', parentId: 'lvl0' },
      outdoorScene,
    )
    const fpRoomCat = computeSkeletonFingerprint(
      { id: 'asm_out', type: 'structural:assembly', parentId: 'lvl0' },
      {
        ...outdoorScene,
        zone_outdoor: { ...outdoorScene.zone_outdoor!, category: undefined, roomCategory: 'terrace' },
      },
    )
    expect(fpRoomCat).not.toBe(fpBase)

    // 2. Reversed { asm2, asm1 } insertion order & governing lateral uplift across all assemblies
    const reversedNodes: Record<string, SceneNodeLike> = {
      lvl1: { id: 'lvl1', type: 'level', level: 0, height: 2.74 },
      lvl2: { id: 'lvl2', type: 'level', level: 1, height: 2.44 },
      // Inserted BEFORE asm1!
      asm2: {
        id: 'asm2',
        type: 'structural:assembly',
        parentId: 'lvl2',
        designParams: {
          storiesAbove: 0,
          soilBearingPsf: 1500,
          windMph: 115,
          seismicCategory: 'B',
        },
      },
      asm1: {
        id: 'asm1',
        type: 'structural:assembly',
        parentId: 'lvl1',
        designParams: {
          storiesAbove: 1,
          soilBearingPsf: 3000,
          windMph: 140,
          seismicCategory: 'D2',
        },
      },
      w1: { id: 'w1', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [8, 0], height: 2.74 },
      w2: { id: 'w2', type: 'wall', parentId: 'lvl2', start: [0, 0], end: [8, 0], height: 2.44 },
    }
    const revLp = traceStructuralLoadPaths({ nodes: reversedNodes })
    expect(revLp.upliftFindings.some((f) => f.includes('140 mph'))).toBe(true)
    expect(revLp.upliftFindings.some((f) => f.includes('D2'))).toBe(true)
    expect(revLp.upliftFindings.some((f) => /uplift straps/i.test(f))).toBe(true)
    expect(revLp.upliftFindings.some((f) => /hold-downs/i.test(f))).toBe(true)
    const revPack = generateStructuralSchedulePack(reversedNodes)
    expect(revPack.designParams.windMph).toBe(140)
    expect(revPack.designParams.seismicCategory).toBe('D2')
    expect(revPack.designParams.soilBearingPsf).toBe(3000)

    // Even if upper story has higher wind (140 mph) while ground story has 115 mph, governing lateral uplift catches 140 mph
    const upperHighWindLp = traceStructuralLoadPaths({
      nodes: {
        ...reversedNodes,
        asm1: { ...reversedNodes.asm1!, designParams: { storiesAbove: 1, windMph: 115, seismicCategory: 'B' } },
        asm2: { ...reversedNodes.asm2!, designParams: { storiesAbove: 0, windMph: 140, seismicCategory: 'D2' } },
      },
    })
    expect(upperHighWindLp.upliftFindings.some((f) => /uplift straps/i.test(f))).toBe(true)
    expect(upperHighWindLp.upliftFindings.some((f) => /hold-downs/i.test(f))).toBe(true)

    // 3. Firestop position match WITHOUT hostWallId + negative out-of-range failure
    const tallWallSceneBase: Record<string, SceneNodeLike> = {
      w_tall: { id: 'w_tall', type: 'wall', start: [5, 9], end: [5, 11], height: 3.6 },
    }
    const passTranslatedFs = auditStructuralScene({
      ...tallWallSceneBase,
      fs_no_host: {
        id: 'fs_no_host',
        type: 'structural:firestop',
        position: [5, 3.048, 9],
        start: [0, 0],
        end: [0, 2],
        elevationY: 0,
        firestopKind: 'wall-vertical-10ft',
        material: '2x-lumber',
      },
    })
    expect(passTranslatedFs.findings.filter((f) => f.category === 'fire-blocking')).toHaveLength(0)

    const failOutOfRangeFs = auditStructuralScene({
      ...tallWallSceneBase,
      fs_far: {
        id: 'fs_far',
        type: 'structural:firestop',
        position: [25, 3.048, 9],
        start: [0, 0],
        end: [0, 2],
        elevationY: 0,
        firestopKind: 'wall-vertical-10ft',
        material: '2x-lumber',
      },
    })
    expect(failOutOfRangeFs.findings.filter((f) => f.category === 'fire-blocking').length).toBeGreaterThan(0)

    // 4. Commercial girder snap fallback & open-web-truss cap/effective bay sizing
    // Room 10 m along X x 7.3152 m (24 ft) along Z under heavy commercial 100/25 psf loads:
    // TJI-560 max derated span @ 16" OC is 16.44 ft (5.01 m). Symmetric rawCoord is z = 3.6576 m (12 ft / 12 ft).
    // An interior wall at z = 2.05 m (within 1.6 m? Wait: snap window is <= 1.25 m from rawCoord = 3.6576 m -> z = 2.45 m!)
    // At z = 2.45 m (|2.45 - 3.6576| = 1.2076 <= 1.25 m), right bay is (7.3152 - 2.45) * 3.28084 = 15.96 ft <= 16.44 ft (snaps cleanly and upgrades TJI!).
    // Now test 8.2296 m (27 ft) along Z: symmetric rawCoord = 4.1148 m (13.5 ft / 13.5 ft).
    // Interior wall at z = 2.95 m (|2.95 - 4.1148| = 1.1648 <= 1.25 m) leaves right bay = (8.2296 - 2.95) * 3.28084 = 17.32 ft > 16.44 ft!
    // Must reject the overstressed snap and fall back to symmetric rawCoord = 4.1148 m!
    const comSnapScene: Record<string, SceneNodeLike> = {
      lvl_c: { id: 'lvl_c', type: 'level', level: 0, height: 3.0 },
      wn: { id: 'wn', type: 'wall', parentId: 'lvl_c', start: [0, 0], end: [10, 0], height: 3.0 },
      ws: { id: 'ws', type: 'wall', parentId: 'lvl_c', start: [0, 8.2296], end: [10, 8.2296], height: 3.0 },
      ww: { id: 'ww', type: 'wall', parentId: 'lvl_c', start: [0, 0], end: [0, 8.2296], height: 3.0 },
      we: { id: 'we', type: 'wall', parentId: 'lvl_c', start: [10, 0], end: [10, 8.2296], height: 3.0 },
      w_int: { id: 'w_int', type: 'wall', parentId: 'lvl_c', start: [0, 2.95], end: [10, 2.95], height: 3.0 },
    }
    const comPop = autopopulateStructuralScene(comSnapScene, {
      levelId: 'lvl_c',
      floorSystem: 'tji-ijoist',
      studSpacingIn: 16,
      design: { floorLiveLoadPsf: 100, floorDeadLoadPsf: 25, storiesAbove: 1 },
    })
    const comGirder = comPop.createdNodes.find((n) => n.type === 'structural:beam' && n.role === 'floor-girder')!
    expect((comGirder.start as [number, number])[1]).toBeCloseTo(4.1148, 3)

    // Open-web-truss effective bay depth selection & 3-girder cap
    const splitTruss = sizeFloorSystem({ clearSpanFt: 36, crossLengthFt: 24, system: 'open-web-truss' })
    expect(splitTruss.girderLinesNeeded).toBe(1)
    expect(splitTruss.effectiveSpanFt).toBe(18)
    expect(splitTruss.depthIn).toBe(14)
    const excessiveTruss = structuralAgentOperations.structural_size_member(
      {},
      { memberKind: 'floor', floorSystem: 'open-web-truss', spanFt: 150 },
    )
    expect(excessiveTruss.ok).toBe(false)
    expect((excessiveTruss.data?.result as ReturnType<typeof sizeFloorSystem>).girderLinesNeeded).toBe(3)

    // 5. Persisted header & ridge beam deduplication with position [dx, dy, dz] + getStructuralBeamPorts fallback
    const wallWithDoorScene: Record<string, SceneNodeLike> = {
      lvl_h: { id: 'lvl_h', type: 'level', level: 0, height: 2.74 },
      wh: { id: 'wh', type: 'wall', parentId: 'lvl_h', start: [10, 5], end: [16, 5], height: 2.74, children: ['d1'] },
      d1: { id: 'd1', type: 'door', parentId: 'wh', position: [3, 0, 0], width: 1.8, height: 2.1 },
      rg: { id: 'rg', type: 'roof', parentId: 'lvl_h', position: [13, 2.74, 5], rotation: 0 },
      rsg: {
        id: 'rsg',
        type: 'roof-segment',
        parentId: 'rg',
        position: [0, 0, 0],
        rotation: 0,
        roofType: 'gable',
        width: 6,
        depth: 5,
        pitch: 26.57,
        overhang: 0.3,
        wallHeight: 0,
      },
    }
    const skelWithoutPersisted = buildBuildingSkeletonGroup({
      assembly: { id: 'asm_h', type: 'structural:assembly', parentId: 'lvl_h', roofSystem: 'stick-rafter' },
      nodes: wallWithDoorScene,
    })
    const skelWithTranslatedPersisted = buildBuildingSkeletonGroup({
      assembly: { id: 'asm_h', type: 'structural:assembly', parentId: 'lvl_h', roofSystem: 'stick-rafter' },
      nodes: {
        ...wallWithDoorScene,
        hb_trans: {
          id: 'hb_trans',
          type: 'structural:beam',
          parentId: 'lvl_h',
          role: 'header',
          hostWallId: 'wh',
          position: [12, 0, 5],
          start: [0, 0],
          end: [2, 0],
        },
        rb_trans: {
          id: 'rb_trans',
          type: 'structural:beam',
          parentId: 'lvl_h',
          role: 'ridge-beam',
          position: [10, 3.8, 5],
          start: [0, 0],
          end: [6, 0],
        },
      },
    })
    const lvlBefore = extractBucketCenters(skelWithoutPersisted, 'header-lvl')
    const lvlAfter = extractBucketCenters(skelWithTranslatedPersisted, 'header-lvl')
    expect(lvlBefore.length).toBeGreaterThanOrEqual(2)
    expect(lvlAfter).toHaveLength(0)

    const fallbackBeam = {
      ...StructuralBeamNode.parse({ id: 'strbm_port_fb', position: [5, 0, 10], start: [0, 0], end: [1, 0] }),
      end: [Number.NaN, Number.NaN] as [number, number],
    }
    const ports = getStructuralBeamPorts(fallbackBeam)
    expect(ports[0]!.position[0]).toBe(5)
    expect(ports[0]!.position[2]).toBe(10)
    expect(ports[1]!.position[0]).toBe(6)
    expect(ports[1]!.position[2]).toBe(10)

    // 6. Species sync in structuralAssemblyParametrics.derive & asmSpecies override across ops/audit/schedule + firestop quantity parametric
    const baseAsm = StructuralAssemblyNode.parse({ id: 'strasm_sp', species: 'df-l-2' })
    const patchedAsm = { ...baseAsm, species: 'spf-2' as const }
    const derivedAsm = structuralAssemblyParametrics.derive!(patchedAsm, { species: 'spf-2' }, baseAsm)
    expect(derivedAsm.designParams?.species).toBe('spf-2')

    const divergedAsmScene: Record<string, SceneNodeLike> = {
      lvl_sp: { id: 'lvl_sp', type: 'level', level: 0 },
      asm_sp: {
        id: 'asm_sp',
        type: 'structural:assembly',
        parentId: 'lvl_sp',
        species: 'spf-2',
        designParams: { species: 'df-l-2' },
      },
      // (2) 1-3/4"x11-7/8" LVL @ 12 ft span w/ 12 ft trib (40/10 psf -> shear = 3600 lbs):
      // DF-L #2 (Fc_perp = 625 psi) requires 1.65" bearing (passes 1.8"); SPF #2 (Fc_perp = 425 psi) requires 2.42" bearing (fails 1.8"!)
      bm_sp: {
        id: 'bm_sp',
        type: 'structural:beam',
        parentId: 'lvl_sp',
        role: 'floor-girder',
        beamType: 'lvl',
        designation: '(2) 1-3/4"x11-7/8" 2.0E LVL',
        widthIn: 3.5,
        depthIn: 11.875,
        plyCount: 2,
        start: [0, 0],
        end: [3.6576, 0],
        tributaryWidthFt: 12,
        bearingLengthIn: 1.8,
        jackStudsEachEnd: 2,
      },
      col1: { id: 'col1', type: 'structural:column', parentId: 'lvl_sp', position: [0, 0, 0], heightM: 2.24, footingWidthIn: 24, footingDepthIn: 12 },
      col2: { id: 'col2', type: 'structural:column', parentId: 'lvl_sp', position: [3.6576, 0, 0], heightM: 2.24, footingWidthIn: 24, footingDepthIn: 12 },
    }
    const spPack = generateStructuralSchedulePack(divergedAsmScene)
    expect(spPack.designParams.species).toBe('spf-2')
    const spAudit = auditStructuralScene(divergedAsmScene)
    expect(spAudit.findings.some((f) => f.nodeId === 'bm_sp')).toBe(true)
    const dflAudit = auditStructuralScene({
      ...divergedAsmScene,
      asm_sp: { ...divergedAsmScene.asm_sp!, species: 'df-l-2' },
    })
    expect(dflAudit.findings.some((f) => f.nodeId === 'bm_sp')).toBe(false)
    const placedFromAsm = structuralAgentOperations.structural_place_beam(divergedAsmScene, {
      levelId: 'lvl_sp',
      start: [0, 0],
      end: [2.4, 0],
      role: 'header',
      preferredFamily: 'dimensional-built-up',
      autoPlaceHangers: false,
    })
    expect(placedFromAsm.createdNodes![0]!.species).toBe('spf-2')

    const fsQtyField = structuralFirestopParametrics.groups[0]!.fields.find((f) => f.key === 'quantity')
    expect(fsQtyField).toBeDefined()
    const rootDir = path.resolve(import.meta.dir, '../..')
    const inspSrc = fs.readFileSync(path.join(rootDir, 'src/ui/inspector-card.tsx'), 'utf8')
    expect(inspSrc).toContain('label="Quantity"')
    expect(inspSrc).toContain('+ dy')

    // 7. CSV formula injection escaping for leading newline (\n=CMD) and leading whitespace (" =CMD")
    const wsBom = generateStructuralBom({
      bm_nl: {
        id: 'bm_nl',
        type: 'structural:beam',
        start: [0, 0],
        end: [3.0, 0],
        designation: '\n=CMD|calc',
        beamType: 'lvl',
        widthIn: 3.5,
        depthIn: 11.875,
      },
      bm_ws: {
        id: 'bm_ws',
        type: 'structural:beam',
        start: [0, 0],
        end: [3.0, 0],
        designation: ' =CMD|calc',
        beamType: 'lvl',
        widthIn: 3.5,
        depthIn: 11.875,
      },
    })
    expect(wsBom.csv).toContain('"\'\n=CMD|calc"')
    expect(wsBom.csv).toContain(`"' =CMD|calc"`)
  })
})
