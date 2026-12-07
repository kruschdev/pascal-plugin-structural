import { describe, expect, test } from 'bun:test'
import type { InstancedMesh, Object3D } from 'three'
import { buildBuildingSkeletonGroup } from '../cad/building-skeleton'
import { auditStructuralScene } from '../irc/audit'
import { autopopulateStructuralScene } from '../irc/autopopulate'
import {
  auditResidentialFoundation,
  classifyFoundationWalls,
  computeResidentialFoundationBom,
  lookupIrcMinStripFootingWidthIn,
  resolveFoundationSystem,
  sizeFoundationWallRebar,
  sizeResidentialFoundation,
} from '../irc/foundation'
import { buildStructuralPascalBom } from '../irc/pricing'
import type { SceneNodeLike } from '../irc/tables'

function makeBaseHouseScene(overrides: Partial<SceneNodeLike> = {}): Record<string, SceneNodeLike> {
  return {
    level_0: { id: 'level_0', type: 'level', name: 'Ground Floor', level: 0, elevation: 0 },
    slab_0: {
      id: 'slab_0',
      type: 'slab',
      name: 'Main Floor Slab',
      parentId: 'level_0',
      elevation: 0,
      polygon: [
        [0, 0],
        [10, 0],
        [10, 8],
        [0, 8],
      ],
    },
    w_north: { id: 'w_north', type: 'wall', parentId: 'level_0', start: [0, 0], end: [10, 0], height: 2.7432 },
    w_east: { id: 'w_east', type: 'wall', parentId: 'level_0', start: [10, 0], end: [10, 8], height: 2.7432 },
    w_south: { id: 'w_south', type: 'wall', parentId: 'level_0', start: [10, 8], end: [0, 8], height: 2.7432 },
    w_west: { id: 'w_west', type: 'wall', parentId: 'level_0', start: [0, 8], end: [0, 0], height: 2.7432 },
    // Interior non-bearing partition wall (must NOT get continuous strip footing)
    w_part: { id: 'w_part', type: 'wall', parentId: 'level_0', start: [4, 0.2], end: [4, 7.8], height: 2.7432 },
    // Interior load-bearing wall (marked in wallOverrides)
    w_bear: { id: 'w_bear', type: 'wall', parentId: 'level_0', start: [0.2, 4], end: [9.8, 4], height: 2.7432 },
    asm_0: {
      id: 'asm_0',
      type: 'structural:assembly',
      parentId: 'level_0',
      assemblyKind: 'wall-framing',
      species: 'df-l-2',
      studSize: '2x6',
      studSpacingIn: 16,
      floorSystem: 'tji-ijoist',
      foundationSystem: 'auto',
      roofSystem: 'stick-rafter',
      wallOverrides: {
        w_bear: { construction: 'wood-framed', isLoadBearing: true },
      },
      designParams: {
        codeEdition: 'IRC-2021',
        species: 'df-l-2',
        groundSnowPsf: 30,
        windMph: 115,
        exposure: 'B',
        seismicCategory: 'C',
        frostDepthIn: 36,
        soilBearingPsf: 1500,
        floorLiveLoadPsf: 40,
        floorDeadLoadPsf: 10,
        roofLiveLoadPsf: 20,
        roofDeadLoadPsf: 10,
        buildingWidthFt: 28,
        storiesAbove: 1,
      },
      visibleSystems: {
        walls: true,
        floor: true,
        roof: true,
        beams: true,
        columns: true,
        connectors: true,
        firestop: true,
        foundation: true,
      },
      ...overrides,
    },
  }
}

describe('Standard Residential Foundation Engine (IRC R403 / R404 / R408 / R506)', () => {
  test('IRC Tables R403.1(1)-(3) strip footing widths scale accurately with stories, snow, and soil bearing', () => {
    expect(lookupIrcMinStripFootingWidthIn(1, 30, 1500)).toBe(12)
    expect(lookupIrcMinStripFootingWidthIn(2, 30, 1500)).toBe(15)
    expect(lookupIrcMinStripFootingWidthIn(3, 30, 1500)).toBe(23)
    expect(lookupIrcMinStripFootingWidthIn(2, 50, 1500)).toBe(20)
    expect(lookupIrcMinStripFootingWidthIn(3, 70, 1500)).toBe(30)
    expect(lookupIrcMinStripFootingWidthIn(3, 70, 4000)).toBe(12)
  })

  test('IRC R404.1 foundation wall thickness & rebar scale with unbalanced backfill height', () => {
    const low = sizeFoundationWallRebar('poured-concrete', 4, 8)
    expect(low.minThicknessIn).toBe(8)
    const deepCmu = sizeFoundationWallRebar('cmu', 8, 9)
    expect(deepCmu.minThicknessIn).toBe(10)
    expect(deepCmu.verticalRebar).toContain('#5')
  })

  test('classifies exterior perimeter & interior bearing walls for footings while excluding non-bearing partitions', () => {
    const scene = makeBaseHouseScene()
    const { walls, interiorSlabAreaSqFt } = classifyFoundationWalls(scene, 'level_0', {
      w_bear: { construction: 'wood-framed', isLoadBearing: true },
    })
    const byId = new Map(walls.map((w) => [w.wallId, w]))
    expect(byId.get('w_north')?.role).toBe('exterior-perimeter')
    expect(byId.get('w_north')?.getsFooting).toBe(true)
    expect(byId.get('w_bear')?.role).toBe('interior-bearing')
    expect(byId.get('w_bear')?.getsFooting).toBe(true)
    expect(byId.get('w_part')?.role).toBe('interior-nonbearing')
    expect(byId.get('w_part')?.getsFooting).toBe(false)
    // 10m x 8m = 80 m² ≈ 861.11 sqft
    expect(interiorSlabAreaSqFt).toBeGreaterThan(850)
    expect(interiorSlabAreaSqFt).toBeLessThan(870)
  })

  test('resolves foundationSystem auto from floorSystem and level metadata', () => {
    const crawlScene = makeBaseHouseScene()
    expect(resolveFoundationSystem(crawlScene, 'level_0', crawlScene.asm_0)).toBe('stem-wall-crawlspace')

    const slabScene = makeBaseHouseScene({ floorSystem: 'slab-on-grade' })
    expect(resolveFoundationSystem(slabScene, 'level_0', slabScene.asm_0)).toBe('monolithic-slab')

    const bsmtScene = makeBaseHouseScene()
    bsmtScene.level_0 = { ...bsmtScene.level_0!, name: 'Unfinished Basement' }
    expect(resolveFoundationSystem(bsmtScene, 'level_0', bsmtScene.asm_0)).toBe('basement')

    const explicitPier = makeBaseHouseScene({ foundationSystem: 'pier-and-beam' })
    expect(resolveFoundationSystem(explicitPier, 'level_0', explicitPier.asm_0)).toBe('pier-and-beam')
  })

  test('sizes & audits monolithic-slab, stem-wall-crawlspace, basement, and pier-and-beam with 0 errors on defaults', () => {
    for (const system of ['monolithic-slab', 'stem-wall-crawlspace', 'basement', 'pier-and-beam'] as const) {
      const scene = makeBaseHouseScene({
        foundationSystem: system,
        floorSystem: system === 'monolithic-slab' ? 'slab-on-grade' : 'tji-ijoist',
      })
      const design = sizeResidentialFoundation(scene)
      expect(design.system).toBe(system)
      expect(design.perimeterWallLinearFt).toBeGreaterThan(110)
      expect(design.interiorBearingLinearFt).toBeGreaterThan(25)

      const findings = auditResidentialFoundation(scene)
      expect(findings.filter((f) => f.severity === 'error')).toHaveLength(0)

      const bom = computeResidentialFoundationBom(design)
      expect(bom.totalFoundationUsd).toBeGreaterThan(1500)
      expect(bom.totalConcreteCuYd).toBeGreaterThan(0)
    }
  })

  test('auditResidentialFoundation catches frost-depth, footing width, slab thickness, backfill wall, PSI, and crawlspace violations', () => {
    const badSlab = makeBaseHouseScene({
      foundationSystem: 'monolithic-slab',
      floorSystem: 'slab-on-grade',
      foundationConfig: {
        concretePsi: 2000,
        thickenedEdgeDepthIn: 12, // < 36" frostDepthIn without FPSF
        thickenedEdgeWidthIn: 10, // < 15" IRC R403.1 2-story 1500psf
        slabThicknessIn: 3, // < 3.5" IRC R506.1
        hasVaporRetarder: false,
      },
    })
    const slabFindings = auditResidentialFoundation(badSlab)
    const slabCodes = slabFindings.map((f) => f.codeRef)
    expect(slabCodes).toContain('IRC Table R402.2')
    expect(slabCodes).toContain('IRC R403.1.4.1')
    expect(slabCodes).toContain('IRC Table R403.1(1)-(3)')
    expect(slabCodes).toContain('IRC R506.1')
    expect(slabCodes).toContain('IRC R506.2.3')

    const badBsmt = makeBaseHouseScene({
      foundationSystem: 'basement',
      foundationConfig: {
        wallMaterial: 'cmu',
        unbalancedBackfillFt: 8,
        stemWallThicknessIn: 8, // needs 10" for 8 ft backfill CMU
        footingThicknessIn: 5, // < 6"
      },
    })
    const bsmtCodes = auditResidentialFoundation(badBsmt).map((f) => f.codeRef)
    expect(bsmtCodes).toContain('IRC Table R404.1.2')
    expect(bsmtCodes).toContain('IRC R403.1.1')

    const badCrawl = makeBaseHouseScene({
      foundationSystem: 'stem-wall-crawlspace',
      foundationConfig: {
        crawlspaceClearanceIn: 12, // < 18" IRC R408.4
        hasVaporRetarder: false,
      },
    })
    const crawlCodes = auditResidentialFoundation(badCrawl).map((f) => f.codeRef)
    expect(crawlCodes).toContain('IRC R408.4')
    expect(crawlCodes).toContain('IRC R408.2')

    // Verify full auditStructuralScene surfaces foundation findings when explicitly configured
    const fullAudit = auditStructuralScene(badSlab)
    expect(fullAudit.findings.some((f) => f.category === 'foundation')).toBe(true)
  })

  test('buildStructuralPascalBom emits UniFormat A1010 and A1030 lines for residential foundations', () => {
    const slabScene = makeBaseHouseScene({
      foundationSystem: 'monolithic-slab',
      floorSystem: 'slab-on-grade',
    })
    const slabBom = buildStructuralPascalBom(slabScene)
    expect(slabBom.lines.some((l) => l.classification.uniFormat === 'A1030' && l.identity.sku === 'STR-FDN-SLAB-CONCRETE')).toBe(true)
    expect(slabBom.lines.some((l) => l.classification.uniFormat === 'A1030' && l.identity.sku === 'STR-FDN-XPS-R10')).toBe(true)
    expect(slabBom.lines.some((l) => l.classification.uniFormat === 'A1030' && l.identity.sku === 'STR-FDN-VAPOR-10MIL')).toBe(true)

    const bsmtScene = makeBaseHouseScene({ foundationSystem: 'basement' })
    const bsmtBom = buildStructuralPascalBom(bsmtScene)
    expect(bsmtBom.lines.some((l) => l.classification.uniFormat === 'A1010' && l.identity.sku === 'STR-FDN-STD-CONCRETE')).toBe(true)
    expect(bsmtBom.lines.some((l) => l.classification.uniFormat === 'A1010' && l.identity.sku === 'STR-FDN-WP-DRAIN')).toBe(true)
    expect(bsmtBom.lines.some((l) => l.classification.uniFormat === 'A1030' && l.identity.sku === 'STR-FDN-SLAB-CONCRETE')).toBe(true)
  })

  test('autopopulateStructuralScene persists foundationSystem and foundationConfig onto assembly', () => {
    const bareScene = makeBaseHouseScene()
    delete bareScene.asm_0
    const res = autopopulateStructuralScene(bareScene, {
      levelId: 'level_0',
      floorSystem: 'slab-on-grade',
      foundationSystem: 'monolithic-slab',
      foundationConfig: { slabThicknessIn: 4, frostProtectedShallow: true },
    })
    const asm = res.createdNodes.find((n) => n.type === 'structural:assembly')
    expect(asm?.foundationSystem).toBe('monolithic-slab')
    expect((asm?.foundationConfig as Record<string, unknown>)?.frostProtectedShallow).toBe(true)
  })

  test('buildBuildingSkeletonGroup emits system-specific concrete geometry and omits footings under non-bearing partitions', () => {
    const countConcreteInstances = (scene: Record<string, SceneNodeLike>): number => {
      const grp = buildBuildingSkeletonGroup({ assembly: scene.asm_0!, nodes: scene })
      let count = 0
      grp.traverse((obj: Object3D) => {
        if ((obj as InstancedMesh).isInstancedMesh && obj.name.includes('concrete')) {
          count += (obj as InstancedMesh).count
        }
      })
      return count
    }

    // 4 exterior + 1 bearing = 5 walls get footings (w_part is excluded!)
    const slabCount = countConcreteInstances(
      makeBaseHouseScene({ foundationSystem: 'monolithic-slab', floorSystem: 'slab-on-grade' }),
    )
    expect(slabCount).toBe(5) // 1 thickened-edge haunch per exterior/bearing wall

    const crawlCount = countConcreteInstances(makeBaseHouseScene({ foundationSystem: 'stem-wall-crawlspace' }))
    expect(crawlCount).toBe(10) // 5 stem walls + 5 continuous strip footings

    const pierCount = countConcreteInstances(makeBaseHouseScene({ foundationSystem: 'pier-and-beam' }))
    expect(pierCount).toBeGreaterThan(20) // discrete piers + pads along the 5 perimeter/bearing walls

    const caissonCount = countConcreteInstances(makeBaseHouseScene({ foundationSystem: 'deep-caisson' }))
    expect(caissonCount).toBe(0) // deep-caisson delegates to buildDeepFoundationCad
  })

  test('/audit-fix regressions (B1..B4): zero overrides caught, float/NaN storiesAbove safe, multi-assembly/upper-story isolation, and pier-and-beam BOM parity', () => {
    // B1: Explicit 0 overrides are preserved and flagged (never silently coerced to compliant defaults)
    const zeroSlab = makeBaseHouseScene({
      foundationSystem: 'monolithic-slab',
      floorSystem: 'slab-on-grade',
      foundationConfig: { slabThicknessIn: 0, thickenedEdgeDepthIn: 0, thickenedEdgeWidthIn: 0, concretePsi: 0 },
    })
    const zeroCodes = auditResidentialFoundation(zeroSlab).map((f) => f.codeRef)
    expect(zeroCodes).toContain('IRC Table R402.2')
    expect(zeroCodes).toContain('IRC R403.1.4.1')
    expect(zeroCodes).toContain('IRC Table R403.1(1)-(3)')
    expect(zeroCodes).toContain('IRC R506.1')

    // B2: Float (1.5) and NaN storiesAbove never crash lookupIrcMinStripFootingWidthIn
    expect(lookupIrcMinStripFootingWidthIn(1.5 as unknown as 1, 30, 1500)).toBe(12)
    expect(lookupIrcMinStripFootingWidthIn(Number.NaN as unknown as 1, 30, 1500)).toBe(12)
    const floatScene = makeBaseHouseScene()
    ;(floatScene.asm_0!.designParams as Record<string, unknown>).storiesAbove = 1.5
    expect(sizeResidentialFoundation(floatScene).storiesSupported).toBe(3)
    ;(floatScene.asm_0!.designParams as Record<string, unknown>).storiesAbove = Number.NaN
    expect(sizeResidentialFoundation(floatScene).storiesSupported).toBe(1)

    // B3a: Upper-story assembly with foundationSystem does not trigger false foundation audit findings
    const twoStory = makeBaseHouseScene()
    twoStory.level_1 = { id: 'level_1', type: 'level', name: 'Second Floor', level: 1, elevation: 3.0 }
    twoStory.w_upper = { id: 'w_upper', type: 'wall', parentId: 'level_1', start: [0, 0], end: [10, 0], height: 2.74 }
    twoStory.asm_1 = {
      ...twoStory.asm_0!,
      id: 'asm_1',
      parentId: 'level_1',
      foundationSystem: 'monolithic-slab',
      foundationConfig: { concretePsi: 2000 },
    }
    const upperAudit = auditStructuralScene(twoStory)
    expect(upperAudit.findings.filter((f) => f.category === 'foundation')).toHaveLength(0)

    // B3b: Second assembly on same ground level is evaluated directly (not shadowed by first 'auto' assembly)
    const sharedLevel = makeBaseHouseScene()
    sharedLevel.asm_1 = {
      ...sharedLevel.asm_0!,
      id: 'asm_1',
      foundationSystem: 'monolithic-slab',
      foundationConfig: { concretePsi: 2000 },
    }
    const sharedAudit = auditStructuralScene(sharedLevel)
    expect(sharedAudit.findings.some((f) => f.category === 'foundation' && f.codeRef === 'IRC Table R402.2')).toBe(true)

    // B4: Pier-and-beam BOM emits STR-FDN-PIER-FOOTING matching computeResidentialFoundationBom
    const pierScene = makeBaseHouseScene({ foundationSystem: 'pier-and-beam' })
    const pierBom = buildStructuralPascalBom(pierScene)
    const pierLine = pierBom.lines.find((l) => l.identity.sku === 'STR-FDN-PIER-FOOTING')
    expect(pierLine).toBeDefined()
    expect(pierLine?.classification.uniFormat).toBe('A1010')
    expect(pierLine?.cost.extendedMaterialUsd).toBeGreaterThan(2000)
  })

  test('Phase 4 delta regressions (P4-B1, P4-B4, P4-O1, P4-O3): crawlspace frost depth, basement slab & pier footing audits, NaN backfill, and multi-building BOM', () => {
    // P4-B1: Shallow crawlspace stemWallHeightIn + footingThicknessIn triggers IRC R403.1.4.1 frost depth error
    const shallowCrawl = makeBaseHouseScene({
      foundationSystem: 'stem-wall-crawlspace',
      foundationConfig: { stemWallHeightIn: 18, footingThicknessIn: 6 },
    })
    expect(auditResidentialFoundation(shallowCrawl).map((f) => f.codeRef)).toContain('IRC R403.1.4.1')

    // P4-B4a: Basement slab checks IRC R506.1 & R506.2.3
    const thinBsmtSlab = makeBaseHouseScene({
      foundationSystem: 'basement',
      foundationConfig: { slabThicknessIn: 2, hasVaporRetarder: false },
    })
    const bsmtSlabCodes = auditResidentialFoundation(thinBsmtSlab).map((f) => f.codeRef)
    expect(bsmtSlabCodes).toContain('IRC R506.1')
    expect(bsmtSlabCodes).toContain('IRC R506.2.3')

    // P4-B4b: Pier-and-beam footing width & thickness checks IRC R403.1 & R403.1.1
    const undersizedPier = makeBaseHouseScene({
      foundationSystem: 'pier-and-beam',
      foundationConfig: { footingWidthIn: 8, footingThicknessIn: 4 },
    })
    const pierCodes = auditResidentialFoundation(undersizedPier).map((f) => f.codeRef)
    expect(pierCodes).toContain('IRC Table R403.1(1)-(3)')
    expect(pierCodes).toContain('IRC R403.1.1')

    // P4-O3: NaN unbalancedBackfillFt defaults safely to 0 (8" wall, not 10" >8ft deep-backfill fallback)
    expect(sizeFoundationWallRebar('poured-concrete', Number.NaN, 8).minThicknessIn).toBe(8)
  })
})
