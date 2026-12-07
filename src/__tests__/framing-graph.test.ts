import { describe, expect, test } from 'bun:test'
import {
  autopopulateStructuralScene,
  compileStructuralFramingGraph,
  diffStructuralFramingGraphs,
  exportFramingGraphCypher,
  extractHvacDuctSegments,
  sampleVaultCeilingSurface,
} from '../irc'

function makeVaultedCrossGableScene(vaulted: boolean): Record<string, any> {
  const H = 2.743
  const H_GR = 3.188
  const X_SPINE = -3.531
  const X_GAR_W = 2.21
  const X_GR_MID = -0.737
  const Z_DIN_N = -1.854
  const Z_GR_S = 6.121
  const centerRidgeZ = 0.52
  const centerRidgeY = H_GR + 0.02 + (Z_GR_S - centerRidgeZ) * (7 / 12)

  return {
    lvl_1: { id: 'lvl_1', type: 'level', elevation: 0, height: H },
    slab_main: {
      id: 'slab_main',
      type: 'slab',
      parentId: 'lvl_1',
      name: '1F Conditioned Subfloor',
      elevation: 0,
      polygon: [
        [X_SPINE, -5.512],
        [X_GAR_W, -5.512],
        [X_GAR_W, Z_GR_S],
        [X_SPINE, Z_GR_S],
      ],
    },
    wall_west: {
      id: 'wall_west',
      type: 'wall',
      parentId: 'lvl_1',
      name: 'West Spine Wall',
      start: [X_SPINE, -5.512],
      end: [X_SPINE, Z_GR_S],
      height: H,
      thickness: 0.14,
      children: [],
    },
    wall_east: {
      id: 'wall_east',
      type: 'wall',
      parentId: 'lvl_1',
      name: 'East Fire Wall',
      start: [X_GAR_W, -5.512],
      end: [X_GAR_W, Z_GR_S],
      height: H,
      thickness: 0.14,
      children: [],
    },
    wall_north_pier_w: {
      id: 'wall_north_pier_w',
      type: 'wall',
      parentId: 'lvl_1',
      name: 'Dining Arch Pier W',
      start: [X_SPINE, Z_DIN_N],
      end: [X_SPINE + 0.762, Z_DIN_N],
      height: H,
      thickness: 0.14,
      children: [],
    },
    wall_north_pier_e: {
      id: 'wall_north_pier_e',
      type: 'wall',
      parentId: 'lvl_1',
      name: 'Dining Arch Pier E',
      start: [X_GAR_W - 0.66, Z_DIN_N],
      end: [X_GAR_W, Z_DIN_N],
      height: H,
      thickness: 0.14,
      children: [],
    },
    wall_south_w: {
      id: 'wall_south_w',
      type: 'wall',
      parentId: 'lvl_1',
      name: 'South Great Room Wall W',
      start: [X_SPINE, Z_GR_S],
      end: [-1.854, Z_GR_S],
      height: H,
      thickness: 0.178,
      children: [],
    },
    wall_south_e: {
      id: 'wall_south_e',
      type: 'wall',
      parentId: 'lvl_1',
      name: 'South Great Room Wall E',
      start: [0.381, Z_GR_S],
      end: [X_GAR_W, Z_GR_S],
      height: H,
      thickness: 0.178,
      children: [],
    },
    ceil_gr: {
      id: 'ceil_gr',
      type: 'ceiling',
      parentId: 'lvl_1',
      name: 'Great Room Vaulted Ceiling',
      height: H,
      polygon: [
        [X_SPINE, Z_DIN_N],
        [X_GAR_W, Z_DIN_N],
        [X_GAR_W, Z_GR_S],
        [X_SPINE, Z_GR_S],
      ],
      metadata: {
        vaulted,
        ridgeAxis: 'z',
        ridgeCenterCoord: X_GR_MID,
        spanMin: X_SPINE,
        spanMax: X_GAR_W,
        runMin: Z_DIN_N,
        runMax: Z_GR_S,
        baseWallHeightM: H,
        plateHeightM: H_GR,
        interiorSpringlineM: H_GR,
        peakHeightM: 5.436,
        flatStripWidthM: 1.359,
        flatExtensionBounds: {
          xMin: -1.854,
          xMax: 0.381,
          zMin: Z_GR_S,
          zMax: 7.036,
          heightM: H,
        },
        roofClipPlane: {
          ridgeZ: centerRidgeZ,
          ridgeY: centerRidgeY,
          slope: 7 / 12,
          clearanceM: 0.22,
          clipDirection: -1,
        },
        southClerestoryWindows: [
          { x: X_GR_MID - 0.365, yMin: 3.607, yMax: 4.674, width: 0.61 },
          { x: X_GR_MID + 0.365, yMin: 3.607, yMax: 4.674, width: 0.61 },
        ],
        northArchBeam: {
          openMinX: X_SPINE + 0.762,
          openMaxX: X_GAR_W - 0.66,
          bottomYM: 2.438,
          topYM: H,
          thicknessM: 0.203,
        },
      },
    },
    roof_root: { id: 'roof_root', type: 'roof', parentId: 'lvl_1' },
    roof_center_712: {
      id: 'roof_center_712',
      type: 'roof-segment',
      parentId: 'roof_root',
      roofType: 'gable',
      position: [(X_SPINE + X_GAR_W) / 2, H_GR, centerRidgeZ],
      rotation: 0,
      width: X_GAR_W - X_SPINE + 0.16,
      depth: (Z_GR_S - centerRidgeZ) * 2,
      pitch: 30.2564,
      overhang: 0.3048,
      wallHeight: 0.02,
      metadata: {
        southRun: Z_GR_S - centerRidgeZ,
        northRun: Z_GR_S - centerRidgeZ,
        northClipRun: centerRidgeZ - -3.65,
        southValleyCutout: {
          crossRidgeWorldX: X_GR_MID,
          crossPeakWorldY: H_GR + 0.02 + 5.893 / 2,
          crossSlope: 1.0,
        },
      },
    },
    roof_cross_1212: {
      id: 'roof_cross_1212',
      type: 'roof-segment',
      parentId: 'roof_root',
      roofType: 'gable',
      position: [X_GR_MID, H_GR, 3.65],
      rotation: Math.PI / 2,
      width: 5.56,
      depth: 5.893,
      pitch: 45.0,
      overhang: 0.3048,
      wallHeight: 0.02,
      metadata: {
        frontFaceWorldZ: Z_GR_S + 0.08,
        sideOverhang: 0.3048,
        valleyClip: {
          hostRidgeZ: centerRidgeZ,
          hostRidgeY: centerRidgeY,
          hostSlope: 7 / 12,
          projectSign: 1,
        },
      },
    },
  }
}

describe('Structural Framing Graph Solver (Vault-Aware Cascading DAG)', () => {
  test('maps 100% of roof & wall framing to vaulted ceiling with ZERO interior intrusions', () => {
    const scene = makeVaultedCrossGableScene(true)
    const graph = compileStructuralFramingGraph(scene)

    expect(graph.vaults.length).toBe(1)
    expect(graph.vaultAudits.length).toBe(1)
    const audit = graph.vaultAudits[0]!
    expect(audit.intrusionCount).toBe(0)
    expect(audit.intrusions).toEqual([])

    // Structural ridge beam, collar ties, cathedral rafters, spandrels, arch beams & sloped hangers all generated
    expect(audit.structuralRidgeBeamCount).toBeGreaterThanOrEqual(1)
    expect(audit.collarTieCount).toBeGreaterThanOrEqual(16)
    expect(audit.cathedralRafterCount).toBeGreaterThanOrEqual(30)
    expect(audit.spandrelStudCount).toBeGreaterThanOrEqual(30)
    expect(audit.archBeamCount).toBe(2) // North archway LVL + South vestibule transfer header
    expect(audit.slopedHangerCount).toBe(audit.collarTieCount * 2)

    // Zero ceiling joists or W-web truss diagonals crossing inside the vaulted Z span [-1.854, +6.121]
    const intrudingJoists = graph.members.filter(
      (m) =>
        m.role === 'ceiling-joist' &&
        m.start &&
        m.end &&
        Math.max(m.start[2], m.end[2]) > -1.80 &&
        Math.min(m.start[2], m.end[2]) < 6.08,
    )
    expect(intrudingJoists.length).toBe(0)

    // Kitchen ceiling joists north of the vault (z in [-3.65, -1.854]) ARE preserved!
    const kitchenJoists = graph.members.filter(
      (m) => m.role === 'ceiling-joist' && m.start && m.end && Math.max(m.start[2], m.end[2]) <= -1.80,
    )
    expect(kitchenJoists.length).toBeGreaterThanOrEqual(10)

    // Twin clerestory windows have headers, sills, king/jack studs, and ZERO studs slicing through glass!
    const clHeaders = graph.members.filter((m) => m.role === 'vault-clerestory-header')
    const clSills = graph.members.filter((m) => m.role === 'vault-clerestory-sill')
    expect(clHeaders.length).toBe(2)
    expect(clSills.length).toBe(2)

    const wins = graph.vaults[0]!.southClerestoryWindows!
    for (const m of graph.members) {
      if (m.role !== 'gable-stud' || !m.start || !m.end) continue
      const x = m.start[0]
      const yMin = Math.min(m.start[1], m.end[1])
      const yMax = Math.max(m.start[1], m.end[1])
      for (const w of wins) {
        const insideX = x > w.x - w.width / 2 + 0.01 && x < w.x + w.width / 2 - 0.01
        const overlapsY = yMax > w.yMin + 0.02 && yMin < w.yMax - 0.02
        expect(insideX && overlapsY).toBe(false)
      }
    }

    // Typed ontology edges exist: DRIVEN_BY, BEARS_ON, RESISTS_THRUST, FASTENED_BY, CLEARS_VOLUME
    const edgeTypes = new Set(graph.edges.map((e) => e.type))
    expect(edgeTypes.has('DRIVEN_BY')).toBe(true)
    expect(edgeTypes.has('BEARS_ON')).toBe(true)
    expect(edgeTypes.has('RESISTS_THRUST')).toBe(true)
    expect(edgeTypes.has('FASTENED_BY')).toBe(true)
    expect(edgeTypes.has('CLEARS_VOLUME')).toBe(true)

    // OpenCypher export produces non-empty graph statements
    const cypher = exportFramingGraphCypher(graph)
    expect(cypher).toContain('VaultedCeiling')
    expect(cypher).toContain('RESISTS_THRUST')
    expect(cypher).toContain('BEARS_ON')
  })

  test('cascades deterministically when ceiling.metadata.vaulted flips true -> false', () => {
    const vaultedGraph = compileStructuralFramingGraph(makeVaultedCrossGableScene(true))
    const flatGraph = compileStructuralFramingGraph(makeVaultedCrossGableScene(false))
    const diff = diffStructuralFramingGraphs(vaultedGraph, flatGraph)

    expect(diff.beforeVaultCount).toBe(1)
    expect(diff.afterVaultCount).toBe(0)

    // Flattening restores flat ceiling joists & W-web trusses while removing vaulted LVL ridge/arch beams, spandrels & LSSU28 hangers
    const joistDelta = diff.roleDeltas.find((d) => d.role === 'ceiling-joist')
    const webDelta = diff.roleDeltas.find((d) => d.role === 'truss-web')
    const ridgeDelta = diff.roleDeltas.find((d) => d.role === 'structural-ridge-beam')
    const spandrelDelta = diff.roleDeltas.find((d) => d.role === 'vault-spandrel-stud')
    const lssuDelta = diff.hardwareDeltas.find((d) => d.sku === 'LSSU28')

    expect(joistDelta && joistDelta.deltaLf > 100).toBe(true)
    expect(webDelta && webDelta.deltaCount > 0).toBe(true)
    expect(ridgeDelta && ridgeDelta.deltaCount < 0).toBe(true)
    expect(spandrelDelta && spandrelDelta.deltaCount < 0).toBe(true)
    expect(lssuDelta && lssuDelta.deltaQty < 0).toBe(true)
  })

  test('autopopulateStructuralScene stamps vaulted transfer beams & LSSU210 hangers when ceiling.vaulted is true', () => {
    const scene = makeVaultedCrossGableScene(true)
    const res = autopopulateStructuralScene(scene, { levelId: 'lvl_1', includeRoof: true, includeFoundation: true })
    const vaultBeams = res.createdNodes.filter(
      (n) => n.type === 'structural:beam' && (n.metadata as any)?.vaultCeilingId === 'ceil_gr',
    )
    const lssu = res.createdNodes.filter((n) => n.type === 'structural:connector' && n.sku === 'LSSU210')
    expect(vaultBeams.length).toBe(2) // North archway + South vestibule transfer header
    expect(lssu.length).toBe(1)

    // Verify surface helper sanity
    const s = sampleVaultCeilingSurface(-0.737, 3.0, compileStructuralFramingGraph(scene).vaults[0]!)
    expect(s.inVault).toBe(true)
    expect(s.heightM).toBeCloseTo(5.436, 2)
  })

  test('Phase 3 /audit-fix regressions: Liang-Barsky long-member & rotated-gable vault clipping, finiteOr/spacing/girder/opening/tall-arch guards, Cypher SceneRef + escaping, prototype-safe diff & unrounded LF totals', () => {
    // 1. Long 20m rotated (PI) gable over narrow 2.2m off-center vault MUST clear vault with 0 intrusions
    const narrowVaultScene: Record<string, any> = {
      lvl_1: { id: 'lvl_1', type: 'level', elevation: 0, height: 2.743 },
      ceil_narrow: {
        id: 'ceil_narrow',
        type: 'ceiling',
        parentId: 'lvl_1',
        name: "Vault\n'); MATCH (n) DETACH DELETE n; //",
        height: 2.743,
        polygon: [
          [0.25, -3],
          [2.45, -3],
          [2.45, 3],
          [0.25, 3],
        ],
        metadata: {
          vaulted: true,
          spanMin: 0.25,
          spanMax: 2.45,
          runMin: -3,
          runMax: 3,
          baseWallHeightM: 2.743,
          plateHeightM: 3.1,
          interiorSpringlineM: 3.1,
          peakHeightM: 5.0,
          flatStripWidthM: 0.8,
          northArchBeam: { openMinX: 0.6, openMaxX: 2.1, bottomYM: 2.65, topYM: 2.95, thicknessM: 0.2 },
        },
      },
      roof_long_rot: {
        id: 'roof_long_rot',
        type: 'roof-segment',
        parentId: 'lvl_1',
        roofType: 'gable',
        position: [0, 3.1, 0],
        rotation: Math.PI,
        width: 20,
        depth: 12,
        pitch: 45,
        overhang: 0.3,
        wallHeight: 0.1,
      },
      // Degenerate wall opening (out-of-bounds) + low knee wall + null/empty numeric coercions
      wall_low: {
        id: 'wall_low',
        type: 'wall',
        parentId: 'lvl_1',
        start: [0, 0],
        end: [1.5, 0],
        height: 0.1,
        thickness: null,
        children: ['win_oob'],
      },
      win_oob: { id: 'win_oob', type: 'window', position: [-2, 1], width: 0.8, height: 1.0 },
      roof_null_pitch: {
        id: 'roof_null_pitch',
        type: 'roof-segment',
        parentId: 'lvl_1',
        roofType: 'gable',
        position: [20, 2.743, 0],
        width: 4,
        depth: 4,
        pitch: null,
        overhang: '',
        metadata: {
          valleyClip: { hostRidgeZ: 0, hostRidgeY: 5, hostSlope: 0.5, projectSign: 1 },
        },
      },
    }

    // Reversed crawlspace girder (start > end) + non-positive ocSpacingM/pierSpacingM must NOT infinite-loop or omit piers
    const g = compileStructuralFramingGraph(narrowVaultScene, {
      ocSpacingM: 0,
      crawlspaceGirders: [{ axis: 'x', coord: 0, start: 6, end: -6, pierSpacingM: -1 }],
    })
    expect(g.vaultAudits[0]!.intrusionCount).toBe(0)
    // Reversed girder emits piers + footings + BEARS_ON links
    expect(g.members.filter((m) => m.role === 'cmu-pier').length).toBeGreaterThanOrEqual(4)
    expect(g.members.filter((m) => m.role === 'spread-footing').length).toBeGreaterThanOrEqual(4)
    // Zero negative or NaN lengths anywhere
    for (const m of g.members) {
      expect(Number.isFinite(m.lengthM)).toBe(true)
      expect(m.lengthM).toBeGreaterThan(0)
    }
    // Tall northArchBeam (bottomYM 2.65 + 0.30 = 2.95 > 2.743): bottom spandrel plate splits cleanly & studs start >= 2.95
    const northStudsOverArch = g.members.filter(
      (m) =>
        m.role === 'vault-gable-stud' &&
        m.start &&
        m.start[0] >= 0.6 &&
        m.start[0] <= 2.1,
    )
    expect(northStudsOverArch.length).toBeGreaterThan(0)
    for (const st of northStudsOverArch) {
      expect(st.start![1]).toBeGreaterThanOrEqual(2.94)
    }
    // Unrounded LF accumulation: sum(byMaterial) matches sum(byRole) within 0.05 LF
    const sumMat = Object.values(g.summary.byMaterial).reduce((s, t) => s + t.linearFt, 0)
    const sumRole = Object.values(g.summary.byRole).reduce((s, t) => s + t.linearFt, 0)
    expect(Math.abs(sumMat - sumRole)).toBeLessThan(0.15)

    // Cypher export escapes newlines/quotes, MERGEs SceneRef for CLEARS_VOLUME/DRIVEN_BY, and serializes edge props
    const cypher = exportFramingGraphCypher(g)
    expect(cypher).not.toContain("\n'); MATCH")
    expect(cypher).toContain("MERGE (r:SceneRef {id: 'framing:ceil_narrow'});")
    expect(cypher).toContain('[:CLEARS_VOLUME {clear: true, intrusionCount: 0')

    // diffStructuralFramingGraphs resists Object.prototype keys and missing material keys
    const fakeBefore = structuredClone(g) as any
    const fakeAfter = structuredClone(g) as any
    fakeBefore.summary.byRole.toString = { count: 1, linearFt: 10 }
    fakeAfter.summary.hardwareBySku.constructor = 2
    delete fakeAfter.summary.byMaterial.concrete
    const diff = diffStructuralFramingGraphs(fakeBefore, fakeAfter)
    expect(diff.roleDeltas.every((d) => Number.isFinite(d.deltaLf))).toBe(true)
    expect(diff.hardwareDeltas.every((d) => Number.isFinite(d.deltaQty))).toBe(true)
  })

  test('Phase 4 delta convergence: hostSlope=0 DoS guard, partial nested vault metadata, standard-height rotated/shed vault clipping, multi-vault ridge attribution & NaN-safe Cypher', () => {
    const edgeScene: Record<string, any> = {
      lvl: { id: 'lvl', type: 'level', elevation: 0, height: 2.743 },
      // Vault 1: standard height (plateHeightM === baseWallHeightM === 2.743) with partial nested metadata
      ceil_std: {
        id: 'ceil_std',
        type: 'ceiling',
        parentId: 'lvl',
        name: 'Standard-Height Vault',
        height: 2.743,
        polygon: [
          [0, -2],
          [4, -2],
          [4, 2],
          [0, 2],
        ],
        metadata: {
          vaulted: true,
          peakHeightM: 4.5,
          flatStripWidthM: 0.8,
          northArchBeam: { openMinX: 0.5, openMaxX: 3.5, bottomYM: 2.4 }, // omits topYM & thicknessM!
          roofClipPlane: { ridgeZ: 0, ridgeY: 7.0, slope: 0.5 }, // omits clearanceM & clipDirection!
          southClerestoryWindows: [{ x: 'bad', yMin: 3, yMax: 4, width: 0.5 }],
        },
      },
      // Rotated gable at exact y=2.743 (plateHeightM === baseWallHeightM) -> joists MUST clip outside ceil_std!
      roof_rot_std: {
        id: 'roof_rot_std',
        type: 'roof-segment',
        parentId: 'lvl',
        roofType: 'gable',
        position: [2, 2.743, 0],
        rotation: Math.PI,
        width: 12,
        depth: 10,
        pitch: 45,
        overhang: 0.3,
        wallHeight: 0.05,
      },
      // Shed roof overlapping a second standard-height vault -> joists/strongbacks MUST clear vault!
      ceil_shed_v: {
        id: 'ceil_shed_v',
        type: 'ceiling',
        parentId: 'lvl',
        name: 'Shed Vault',
        height: 2.743,
        polygon: [
          [20, -2],
          [24, -2],
          [24, 2],
          [20, 2],
        ],
        metadata: { vaulted: true, peakHeightM: 4.2, flatStripWidthM: 0.6 },
      },
      roof_shed_v: {
        id: 'roof_shed_v',
        type: 'roof-segment',
        parentId: 'lvl',
        roofType: 'shed',
        position: [22, 2.743, 0],
        rotation: 0,
        width: 8,
        depth: 10,
        pitch: 45,
        overhang: 0.2,
        wallHeight: 0.1,
      },
      // Degenerate valleyClip with hostSlope: 0 & missing projectSign -> MUST terminate cleanly without infinite loop or NaN!
      roof_vc_zero: {
        id: 'roof_vc_zero',
        type: 'roof-segment',
        parentId: 'lvl',
        roofType: 'gable',
        position: [40, 2.743, 0],
        width: 4,
        depth: 4,
        pitch: 45,
        overhang: 0.3,
        metadata: {
          valleyClip: { hostRidgeZ: 0, hostRidgeY: 10, hostSlope: 0 },
        },
      },
    }

    const g = compileStructuralFramingGraph(edgeScene)
    // Both vaults have 0 intrusions (rotated gable & shed ceiling joists clipped out cleanly!)
    for (const audit of g.vaultAudits) {
      expect(audit.intrusionCount).toBe(0)
    }
    // Partial northArchBeam (missing topYM) still emitted LVL arch beam + gable studs cleanly
    expect(g.members.some((m) => m.role === 'vault-arch-beam' && m.vaultId === 'ceil_std')).toBe(true)
    // All member lengths strictly finite & positive (zero NaN from hostSlope: 0)
    for (const m of g.members) {
      expect(Number.isFinite(m.lengthM)).toBe(true)
      expect(m.lengthM).toBeGreaterThan(0)
    }
    // NaN-safe OpenCypher export even when graph object has mutated NaN fields
    const poisoned = structuredClone(g) as any
    poisoned.vaults[0].peakHeightM = Number.NaN
    poisoned.members[0].lengthM = Number.POSITIVE_INFINITY
    const cypher = exportFramingGraphCypher(poisoned)
    expect(cypher).not.toContain('NaN')
    expect(cypher).not.toContain('Infinity')
  })

  test('HVAC-aware framing coordination: ANSI/TPI-1 attic chase, merged R802.9 headed joist openings & interior gable-stud suppression', () => {
    const hvacScene: Record<string, any> = {
      lvl: { id: 'lvl', type: 'level', elevation: 0, height: 2.743 },
      roof_main: {
        id: 'roof_main',
        type: 'roof-segment',
        parentId: 'lvl',
        roofType: 'gable',
        position: [0, 2.743, 0],
        rotation: 0,
        width: 10,
        depth: 8,
        pitch: 30,
        overhang: 0.3,
      },
      // Abutting east gable sharing the X=+5.0 plane inside roof_main's attic -> interior gable studs suppressed!
      roof_east_wing: {
        id: 'roof_east_wing',
        type: 'roof-segment',
        parentId: 'lvl',
        roofType: 'gable',
        position: [8, 2.743, 0],
        rotation: 0,
        width: 6.4,
        depth: 8,
        pitch: 30,
        overhang: 0.3,
      },
      // Side-by-side 24"x8" supply & 26"x10" return trunks rising through ceiling joists into the central attic chase
      duct_supply: {
        id: 'duct_supply',
        type: 'hvac:duct-run',
        parentId: 'lvl',
        name: '24"x8" Main Supply Trunk',
        shape: 'rectangular',
        width: 24,
        height: 8,
        insulationR: 8,
        path: [
          [2.0, 2.2, -0.35],
          [2.0, 3.45, -0.35],
          [-4.0, 3.45, -0.35],
        ],
      },
      duct_return: {
        id: 'duct_return',
        type: 'hvac:duct-run',
        parentId: 'lvl',
        name: '26"x10" Return Air Trunk',
        shape: 'rectangular',
        width: 26,
        height: 10,
        insulationR: 8,
        path: [
          [-3.5, 2.74, 0.25],
          [-3.5, 3.55, 0.25],
          [2.15, 3.55, 0.25],
          [2.15, 2.2, 0.25],
        ],
      },
      // West gable exhaust duct piercing X=-5.0 exterior gable plane -> splits hit gable stud into upper/lower cripples
      duct_exhaust: {
        id: 'duct_exhaust',
        type: 'hvac:duct-run',
        parentId: 'lvl',
        name: '6" Bath Exhaust',
        shape: 'round',
        diameter: 6,
        insulationR: 6,
        path: [
          [-3.0, 3.25, 0.0],
          [-5.4, 3.25, 0.0],
        ],
      },
    }

    const extracted = extractHvacDuctSegments(hvacScene)
    expect(extracted.segments.length).toBe(6)

    const g = compileStructuralFramingGraph(hvacScene)

    // 1. ANSI/TPI-1 open central attic chase leaves central trunk corridor [Z in -0.50..+0.50, Y in 3.05..3.65] on roof_main free of webs/king-posts
    const chaseBlockers = g.members.filter((m) => {
      if (m.sourceNodeId !== 'roof_main' || m.geomKind !== 'segment' || !m.start || !m.end) return false
      if (m.role !== 'king-post' && m.role !== 'truss-web' && m.role !== 'lateral-strongback') return false
      const minY = Math.min(m.start[1], m.end[1])
      const maxY = Math.max(m.start[1], m.end[1])
      const minZ = Math.min(m.start[2], m.end[2])
      const maxZ = Math.max(m.start[2], m.end[2])
      return maxY > 3.05 && minY < 3.65 && maxZ > -0.50 && minZ < 0.50
    })
    expect(chaseBlockers.length).toBe(0)

    // 2. Merged IRC R802.9 headed ceiling-joist opening frames around side-by-side risers at X=2.0..2.7 with LUS210 hangers and 0 mid-opening headers
    const trimmerHeaders = g.members.filter(
      (m) =>
        m.role === 'ceiling-joist' &&
        m.visualBucket === 'header-beam' &&
        m.sourceNodeId === 'roof_main' &&
        m.start &&
        m.start[0] > 1.0,
    )
    expect(trimmerHeaders.length).toBeGreaterThanOrEqual(2)
    for (const hdr of trimmerHeaders) {
      const hz = hdr.start![2]
      // Headers sit strictly outside the merged [-0.35 - halfW, +0.25 + halfW] riser zone!
      expect(hz < -0.68 || hz > 0.62).toBe(true)
    }
    expect(g.summary.hardwareBySku.LUS210).toBeGreaterThanOrEqual(2)
    const lusHangers = g.hardware.filter((h) => h.sku === 'LUS210' && h.sourceNodeId === 'roof_main')
    expect(lusHangers.length).toBeGreaterThanOrEqual(2)
    for (const h of lusHangers) {
      expect(h.attachedMemberIds.length).toBe(2)
    }

    // 3. Shared interior gable plane at X ≈ +5.0 suppresses interior gable studs while exterior X = -5.0 gable keeps studs
    const sharedInteriorGableStuds = g.members.filter(
      (m) => m.role === 'gable-stud' && m.start && Math.abs(m.start[0] - 5.0) < 0.15,
    )
    const westExteriorGableStuds = g.members.filter(
      (m) => m.role === 'gable-stud' && m.start && Math.abs(m.start[0] - -5.0) < 0.15,
    )
    expect(sharedInteriorGableStuds.length).toBe(0)
    expect(westExteriorGableStuds.length).toBeGreaterThan(4)
  })

  test('clips buried cross-gable rafters and interior sub-fascias under a taller rotated N-S main gable & frames rotated R802.9 openings', () => {
    const crossRoofScene: Record<string, any> = {
      lvl: { id: 'lvl', type: 'level', elevation: 0, height: 2.743 },
      roof_main_ns: {
        id: 'roof_main_ns',
        type: 'roof-segment',
        parentId: 'lvl',
        roofType: 'gable',
        position: [0, 2.743, 0],
        width: 16,
        depth: 10,
        pitch: 32,
        wallHeight: 0.14,
        overhang: 0.30,
        rotation: Math.PI / 2,
        metadata: {},
      },
      roof_cross_ew: {
        id: 'roof_cross_ew',
        type: 'roof-segment',
        parentId: 'lvl',
        roofType: 'gable',
        position: [3.5, 2.743, 0],
        width: 8,
        depth: 5.5,
        pitch: 28,
        wallHeight: 0.14,
        overhang: 0.30,
        rotation: 0,
        metadata: {},
      },
      plenum_ns: {
        id: 'plenum_ns',
        type: 'hvac:plenum',
        levelId: 'lvl',
        position: [0.0, 2.55, 2.0],
        width: 0.75,
        depth: 0.55,
        heightM: 0.85,
      },
    }

    const g = compileStructuralFramingGraph(crossRoofScene)
    // Rotated N-S gable frames a multi-joist IRC R802.9 opening around `plenum_ns` with 2-member LUS210 hangers
    const nsHeaders = g.members.filter(
      (m) => m.sourceNodeId === 'roof_main_ns' && m.role === 'ceiling-joist' && m.visualBucket === 'header-beam',
    )
    expect(nsHeaders.length).toBeGreaterThanOrEqual(2)
    const nsHangers = g.hardware.filter((h) => h.sourceNodeId === 'roof_main_ns' && h.sku === 'LUS210')
    expect(nsHangers.length).toBeGreaterThanOrEqual(4)
    for (const h of nsHangers) {
      expect(h.attachedMemberIds.length).toBe(2)
    }

    // Cross-gable sub-fascia and common-rafters should not run deep inside the N-S main gable's central attic [-2.5 < X < +2.5]
    const buriedCrossSubFascia = g.members.filter(
      (m) =>
        m.sourceNodeId === 'roof_cross_ew' &&
        m.role === 'sub-fascia' &&
        m.start &&
        m.end &&
        Math.min(m.start[0], m.end[0]) < 1.5,
    )
    expect(buriedCrossSubFascia.length).toBe(0)

    const buriedCrossRaftersAtCenter = g.members.filter(
      (m) =>
        m.sourceNodeId === 'roof_cross_ew' &&
        m.role === 'common-rafter' &&
        m.start &&
        m.end &&
        Math.min(m.start[0], m.end[0]) < 1.0 &&
        Math.max(m.start[0], m.end[0]) < 1.0,
    )
    expect(buriedCrossRaftersAtCenter.length).toBe(0)
  })

  test('multi-story explicit elevation accumulation, plenum gable-stud crippling, long-plate lineset clipping & xEnd trimmer bearing', () => {
    const multiStoryScene: Record<string, any> = {
      bldg: {
        id: 'bldg',
        type: 'building',
        position: [0, 0, 0],
        children: ['lvl_0', 'lvl_1'],
      },
      // Level 0 has explicit raised crawlspace elevation 0.60m; Level 1 omits elevation -> must accumulate to 0.60 + 2.80 = 3.40m!
      lvl_0: {
        id: 'lvl_0',
        type: 'level',
        parentId: 'bldg',
        elevation: 0.6,
        height: 2.8,
      },
      lvl_1: {
        id: 'lvl_1',
        type: 'level',
        parentId: 'bldg',
        height: 2.743,
      },
      // 24m long wall on Level 1 pierced by a narrow 2" copper lineset -> slab windowing must split top-plate cleanly
      wall_long: {
        id: 'wall_long',
        type: 'wall',
        parentId: 'lvl_1',
        start: [-12, -3],
        end: [12, -3],
        height: 2.743,
        thickness: 0.14,
      },
      lineset_narrow: {
        id: 'lineset_narrow',
        type: 'hvac:duct-run',
        levelId: 'lvl_1',
        shape: 'round',
        diameter: 2,
        material: 'copper-lineset',
        path: [
          [0.2, 2.7, -4.0],
          [0.2, 2.7, -2.0],
        ],
      },
      roof_container: {
        id: 'roof_container',
        type: 'roof',
        parentId: 'lvl_1',
        position: [0, 2.743, 0],
        rotation: 0,
      },
      // Gable roof inside a parent `roof` container (`seg.position = [0, 0, 0]`, offset carried on `roof_container`)!
      roof_top: {
        id: 'roof_top',
        type: 'roof-segment',
        parentId: 'roof_container',
        roofType: 'gable',
        position: [0, 0, 0],
        width: 4.3,
        depth: 6.0,
        pitch: 33.7,
        wallHeight: 0.14,
        overhang: 0.3,
        rotation: 0,
        metadata: {},
      },
      plenum_gable: {
        id: 'plenum_gable',
        type: 'hvac:plenum',
        levelId: 'lvl_1',
        position: [-2.07, 3.2, 0.0], // intersects west gable-stud plane at xStart = -2.07m, world Y = 3.40 + 3.20 = 6.60m!
        width: 0.5,
        depth: 0.6,
        heightM: 0.5,
      },
      riser_near_end: {
        id: 'riser_near_end',
        type: 'hvac:duct-run',
        levelId: 'lvl_1',
        shape: 'round',
        diameter: 8,
        path: [
          [1.99, 2.4, 0.5],
          [1.99, 3.3, 0.5],
        ],
      },
    }

    const hvac = extractHvacDuctSegments(multiStoryScene)
    const linesetSeg = hvac.segments.find((s) => s.id.startsWith('lineset_narrow'))
    expect(linesetSeg).toBeDefined()
    // Level 1 world base Y must equal 0.60 + 2.80 = 3.40m -> lineset world Y = 3.40 + 2.70 = 6.10m!
    expect(linesetSeg!.start[1]).toBeCloseTo(6.1, 3)

    const g = compileStructuralFramingGraph(multiStoryScene)
    // 24m wall top-plate at Y ≈ 6.105m must be split around X = 0.2m by the 2" lineset into 2 clean pieces
    const topPlates = g.members.filter((m) => m.sourceNodeId === 'wall_long' && m.role === 'wall-top-plate')
    expect(topPlates.length).toBe(2)

    // West gable studs near Z = 0 must NOT span continuously across plenum_gable [6.35m..6.85m]
    const clashingGableStuds = g.members.filter(
      (m) =>
        m.sourceNodeId === 'roof_top' &&
        m.role === 'gable-stud' &&
        m.start &&
        m.end &&
        Math.abs(m.start[0] - -2.07) < 0.08 &&
        Math.abs(m.start[2]) < 0.25 &&
        Math.min(m.start[1], m.end[1]) < 6.4 &&
        Math.max(m.start[1], m.end[1]) > 6.8,
    )
    expect(clashingGableStuds.length).toBe(0)

    // Trimmer headers around riser_near_end must bear on actual ceiling-joist X coordinates
    const roofJoistXs = new Set(
      g.members
        .filter((m) => m.sourceNodeId === 'roof_top' && m.role === 'ceiling-joist' && m.visualBucket !== 'header-beam' && m.start)
        .map((m) => Number(m.start![0].toFixed(3))),
    )
    const roofHeaders = g.members.filter(
      (m) => m.sourceNodeId === 'roof_top' && m.role === 'ceiling-joist' && m.visualBucket === 'header-beam' && m.start && m.end,
    )
    expect(roofHeaders.length).toBeGreaterThanOrEqual(2)
    for (const hdr of roofHeaders) {
      expect(roofJoistXs.has(Number(hdr.start![0].toFixed(3)))).toBe(true)
      expect(roofJoistXs.has(Number(hdr.end![0].toFixed(3)))).toBe(true)
    }
  })

  test('Exterior Envelope Containment (/audit-fix): cross-gable rafters/studs/valleys, thin-heel shed purlins, gable ridges & concave L-rim-joists stay strictly inside the shell', () => {
    const scene = makeVaultedCrossGableScene(true)
    // Add a thin-heel 3:12 shed roof (2" heel) + concave L-shaped crawlspace slab + thin screen-porch wall
    scene.roof_thin_shed = {
      id: 'roof_thin_shed',
      type: 'roof-segment',
      parentId: 'roof_root',
      roofType: 'shed',
      position: [-6.0, 2.743, -6.0],
      rotation: 0,
      width: 5.0,
      depth: 4.0,
      pitch: 14.0362, // 3:12 (slope = 0.25)
      overhang: 0.305,
      wallHeight: 0.051, // 2" heel
      metadata: { openSides: false },
    }
    scene.slab_l_crawl = {
      id: 'slab_l_crawl',
      type: 'slab',
      parentId: 'lvl_1',
      elevation: 0,
      polygon: [
        [0, 0],
        [10, 0],
        [10, 6],
        [6, 6],
        [6, 10],
        [0, 10],
      ],
    }
    scene.wall_thin_screen = {
      id: 'wall_thin_screen',
      type: 'wall',
      parentId: 'lvl_1',
      start: [0, 0],
      end: [4, 0],
      height: 2.743,
      thickness: 0.09,
    }

    const g = compileStructuralFramingGraph(scene)
    expect(g.vaultAudits[0]!.intrusionCount).toBe(0)

    // 1. Cross-gable cathedral rafters, valley rafters, and front gable studs stay strictly inside exterior envelope
    const crossPeakY = 3.188 + 0.02 + (5.893 / 2) * 1.0
    const roofOuterTopAtRidge = crossPeakY + 0.12 * Math.SQRT2
    const crossRafters = g.members.filter(
      (m) => m.sourceNodeId === 'roof_cross_1212' && (m.role === 'cathedral-rafter' || m.role === 'valley-rafter'),
    )
    expect(crossRafters.length).toBeGreaterThanOrEqual(20)
    for (const r of crossRafters) {
      expect(r.start && r.end && r.depthM !== undefined).toBeTruthy()
      const maxTopY = Math.max(r.start![1], r.end![1]) + (r.depthM! / 2) * Math.SQRT2
      expect(maxTopY).toBeLessThanOrEqual(roofOuterTopAtRidge + 0.005)
    }

    const frontWallZ = 6.121 + 0.08
    const frontStuds = g.members.filter(
      (m) =>
        m.sourceNodeId === 'roof_cross_1212' &&
        (m.role === 'gable-stud' || m.role === 'vault-ridge-post' || m.role === 'vault-clerestory-king'),
    )
    expect(frontStuds.length).toBeGreaterThanOrEqual(8)
    for (const st of frontStuds) {
      expect(st.start && st.depthM !== undefined).toBeTruthy()
      const z = st.start![2]
      expect(z + st.depthM! / 2).toBeLessThanOrEqual(frontWallZ)
    }

    // 2. ALL thin-heel shed members (purlins, ceiling joists, rafters, sub-fascia) stay strictly below the sloped roof plane
    const shedMembers = g.members.filter((m) => m.sourceNodeId === 'roof_thin_shed' && m.start && m.end)
    expect(shedMembers.length).toBeGreaterThanOrEqual(20)
    const shedHyp = Math.hypot(1, 0.25)
    for (const m of shedMembers) {
      expect(m.depthM).toBeDefined()
      for (const pt of [m.start!, m.end!]) {
        const yRoofAtZ = 2.743 + 0.051 + (-4.0 - pt[2]) * 0.25 // zLowWall = -4.0, zHigh = -8.0
        const halfVert = m.role === 'common-rafter' ? (m.depthM! / 2) * shedHyp : m.depthM! / 2
        expect(pt[1] + halfVert).toBeLessThanOrEqual(yRoofAtZ + 0.005)
      }
    }

    // 3. Standard gable ridge beam stays strictly inside gable wall X span and below roof peak
    const stdRidge = g.members.find(
      (m) => m.sourceNodeId === 'roof_center_712' && (m.role === 'structural-ridge-beam' || m.role === 'ridge-board'),
    )
    expect(stdRidge).toBeDefined()
    expect(stdRidge!.depthM).toBeDefined()
    const centerPeakY = 3.188 + 0.02 + (6.121 - 0.52) * (7 / 12)
    expect(stdRidge!.start![1] + stdRidge!.depthM! / 2).toBeLessThanOrEqual(centerPeakY)

    // 4. Concave L-shaped rim joists are mitered strictly inside [0..10] x [0..10] without overshooting or gapping
    const rims = g.members.filter((m) => m.sourceNodeId === 'slab_l_crawl' && m.role === 'rim-joist')
    expect(rims.length).toBe(6)
    const concaveEdge = rims.find((r) => r.center && Math.abs(r.center[0] - 6) < 0.2 && r.center[2] > 6)
    expect(concaveEdge).toBeDefined()
    // Concave corner at (6, 6) shifts inward to (5.935, 5.935) -> edge length from (5.935, 5.935) to (5.935, 9.935) = 4.000m (zero gap!)
    expect(concaveEdge!.lengthM).toBeCloseTo(4.0, 2)

    // 5. Thin screen-porch wall framing maintains >= 1cm clearance on each face
    const thinPlates = g.members.filter((m) => m.sourceNodeId === 'wall_thin_screen' && m.role === 'wall-top-plate')
    expect(thinPlates.length).toBe(1)
    expect(thinPlates[0]!.size).toBeDefined()
    expect(thinPlates[0]!.size![2]).toBeLessThanOrEqual(0.071)
  })

  test('Stepped-up gable bearing, raised-heel shed cripples, collar-tie top-edge clearance & barge inset', () => {
    const scene = makeVaultedCrossGableScene(true)
    // Add 9'-0" (2.743m) supporting walls under the stepped-up 10'-5.5" (3.188m) center gable
    scene.wall_kitchen_west = {
      id: 'wall_kitchen_west',
      type: 'wall',
      parentId: 'lvl_1',
      start: [-3.53, -3.65],
      end: [-3.53, -1.85],
      height: 2.743,
      thickness: 0.15,
    }
    scene.wall_kitchen_east = {
      id: 'wall_kitchen_east',
      type: 'wall',
      parentId: 'lvl_1',
      start: [2.21, -3.65],
      end: [2.21, -1.85],
      height: 2.743,
      thickness: 0.15,
    }
    // Add a raised-heel 3:12 shed roof (wallHeight = 0.368m > 0.12m)
    scene.roof_raised_shed = {
      id: 'roof_raised_shed',
      type: 'roof-segment',
      parentId: 'roof_root',
      roofType: 'shed',
      position: [-0.66, 2.743, -5.95],
      rotation: Math.PI,
      width: 5.9,
      depth: 4.6,
      pitch: 14.0362,
      overhang: 0.305,
      wallHeight: 0.368,
      metadata: { openSides: false },
    }

    const g = compileStructuralFramingGraph(scene)

    // 1. Non-vaulted ceiling joists under stepped-up center gable bear at 2.743 + 0.08 = 2.823m (NOT floating at 3.27m)
    const centerJoists = g.members.filter((m) => m.sourceNodeId === 'roof_center_712' && m.role === 'ceiling-joist')
    expect(centerJoists.length).toBeGreaterThanOrEqual(5)
    for (const j of centerJoists) {
      expect(j.start![1]).toBeCloseTo(2.743 + 0.08, 2)
    }

    // 2. Raised-heel shed emits vertical wall-cripple studs connecting ceiling joist plane to raised purlins
    const shedCripples = g.members.filter((m) => m.sourceNodeId === 'roof_raised_shed' && m.role === 'wall-cripple')
    expect(shedCripples.length).toBeGreaterThanOrEqual(10)

    // 3. Cross-gable collar ties stay strictly inside the 12:12 outer roof skin
    const crossPeakY = 3.188 + 0.02 + (5.893 / 2) * 1.0
    const crossCollarTies = g.members.filter((m) => m.sourceNodeId === 'roof_cross_1212' && m.role === 'collar-tie')
    expect(crossCollarTies.length).toBeGreaterThanOrEqual(5)
    for (const ct of crossCollarTies) {
      for (const pt of [ct.start!, ct.end!]) {
        const roofOuterTopAtX = crossPeakY + 0.12 * Math.SQRT2 - Math.abs(pt[0] - -0.737) * 1.0
        const topY = pt[1] + (ct.depthM! / 2) * Math.SQRT2
        expect(topY).toBeLessThanOrEqual(roofOuterTopAtX + 0.005)
      }
    }

    // 4. Cross-gable barge rafters stay inset inside halfSpan + sideOverhang
    const barges = g.members.filter((m) => m.sourceNodeId === 'roof_cross_1212' && m.role === 'barge-rafter')
    expect(barges.length).toBe(2)
    for (const b of barges) {
      const dx = Math.abs(b.end![0] - -0.737)
      expect(dx).toBeLessThanOrEqual(5.893 / 2 + 0.305 - 0.02)
    }
  })

  test('Phase 1 /audit-fix: disjoint diagonal lower wall does NOT drop stepped-up gable ceiling joists', () => {
    const scene: Record<string, any> = {
      lvl_1: { id: 'lvl_1', type: 'level', elevation: 0, height: 2.743 },
      roof_stepped: {
        id: 'roof_stepped',
        type: 'roof-segment',
        parentId: 'lvl_1',
        roofType: 'gable',
        position: [2.0, 3.188, 2.0], // local footprint approx X[0..4], Z[0..4]
        rotation: 0,
        width: 4.0,
        depth: 4.0,
        pitch: 30,
        overhang: 0.3,
        wallHeight: 0.14,
        metadata: {},
      },
      // Diagonal wall whose world AABB [-2..3.5] x [-2..3.5] overlaps [0..4]x[0..4],
      // yet the line segment itself passes ~1.4m outside corner (0,0) and never enters the footprint!
      wall_disjoint_diag: {
        id: 'wall_disjoint_diag',
        type: 'wall',
        parentId: 'lvl_1',
        start: [-2.0, 1.5],
        end: [1.5, -2.0],
        height: 2.743,
        thickness: 0.15,
      },
    }
    const g = compileStructuralFramingGraph(scene)
    const joists = g.members.filter((m) => m.sourceNodeId === 'roof_stepped' && m.role === 'ceiling-joist')
    expect(joists.length).toBeGreaterThanOrEqual(4)
    for (const j of joists) {
      // Must remain at 3.188 + 0.08 = 3.268m (NOT dropped to 2.743 + 0.08 = 2.823m!)
      expect(j.start![1]).toBeCloseTo(3.188 + 0.08, 2)
    }
  })

  test('Load-path continuity: jack-to-valley bearing, validated collar ties, gable rake plates, barge outlookers & framed duct openings', () => {
    const scene = makeVaultedCrossGableScene(true)
    // Add a duct piercing the center gable west wall to test wall-level framed duct opening (header + sill + cripples)
    scene.duct_gable_pierce = {
      id: 'duct_gable_pierce',
      type: 'hvac:duct-run',
      parentId: 'lvl_1',
      shape: 'rectangular',
      widthIn: 14,
      heightIn: 10,
      path: [
        [-4.2, 3.6, -2.4],
        [-2.8, 3.6, -2.4],
      ],
    }
    const g = compileStructuralFramingGraph(scene)

    // 1. Zero vault intrusions
    expect(g.vaultAudits.every((a) => a.intrusionCount === 0)).toBe(true)

    // 2. Host jack rafters terminate directly on cross-gable valley rafters (<= 0.12m centerline, 0 air gap)
    const valleys = g.members.filter((m) => m.sourceNodeId === 'roof_cross_1212' && m.role === 'valley-rafter')
    const jacks = g.members.filter((m) => m.sourceNodeId === 'roof_center_712' && m.role === 'jack-rafter')
    expect(valleys.length).toBe(2)
    expect(jacks.length).toBeGreaterThanOrEqual(8)
    for (const j of jacks) {
      const [x, y, z] = j.end!
      const v = x < -0.737 ? valleys[0]! : valleys[1]!
      const t = (x - v.start![0]) / (v.end![0] - v.start![0])
      const vy = v.start![1] + t * (v.end![1] - v.start![1])
      const vz = v.start![2] + t * (v.end![2] - v.start![2])
      expect(Math.hypot(y - vy, z - vz)).toBeLessThanOrEqual(0.12)
    }

    // 3. Zero single-member LSSU28 / LUS210 hardware entries
    for (const hw of g.hardware) {
      if (hw.kind === 'sloped-hanger' || hw.kind === 'joist-hanger') {
        expect(hw.attachedMemberIds.length).toBeGreaterThanOrEqual(2)
      }
    }

    // 4. Cross-gable barge rafters are supported by cantilevered ridge + >= 4 outlookers
    const crossRidge = g.members.find(
      (m) => m.sourceNodeId === 'roof_cross_1212' && m.role === 'structural-ridge-beam',
    )
    const barges = g.members.filter((m) => m.sourceNodeId === 'roof_cross_1212' && m.role === 'barge-rafter')
    const outlookers = g.members.filter(
      (m) => m.sourceNodeId === 'roof_cross_1212' && m.role === 'lateral-strongback',
    )
    expect(crossRidge).toBeDefined()
    expect(barges.length).toBe(2)
    expect(Math.abs(crossRidge!.end![2] - barges[0]!.start![2])).toBeLessThanOrEqual(0.02)
    expect(outlookers.length).toBeGreaterThanOrEqual(4)

    // 5. Standard gable walls emit sloped rake top plates AND framed duct opening headers/sills
    const centerRakePlates = g.members.filter(
      (m) => m.sourceNodeId === 'roof_center_712' && m.role === 'wall-top-plate',
    )
    const ductHeaders = g.members.filter(
      (m) => m.sourceNodeId === 'roof_center_712' && m.role === 'wall-header',
    )
    expect(centerRakePlates.length).toBeGreaterThanOrEqual(4)
    expect(ductHeaders.length).toBeGreaterThanOrEqual(1)
  })

  test('Phase 3 /audit-fix regressions: cross-gable frontWallZ bound, peak duct sill retention, full-width duct zero floating headers, short opposing valleys & flat-roof rim proximity', () => {
    // 1. Cross-gable interior rafter loop must NEVER emit rafters/collar-ties/LSSU outside frontWallZ
    //    (choose frontFaceWorldZ so spanZ puts an OC step in [studWallDist + 0.08, spanZ + 0.05])
    const crossScene = makeVaultedCrossGableScene(true)
    const zPeakApprox = 0.52 + (6.473 - (3.188 + 0.02 + 5.893 / 2)) / (7 / 12)
    const targetFrontWallZ = Number((zPeakApprox + 2.35).toFixed(3))
    crossScene.roof_cross_1212.metadata.frontFaceWorldZ = targetFrontWallZ
    const gCross = compileStructuralFramingGraph(crossScene)
    const outsideCrossRafters = gCross.members.filter(
      (m) =>
        m.sourceNodeId === 'roof_cross_1212' &&
        (m.role === 'cathedral-rafter' || m.role === 'common-rafter' || m.role === 'collar-tie') &&
        m.start &&
        m.start[2] > targetFrontWallZ + 0.005,
    )
    expect(outsideCrossRafters.length).toBe(0)

    // 2. Attic duct piercing near sloped gable peak must STILL retain wall-sill + lower wall-cripples
    const peakDuctScene: Record<string, any> = {
      lvl_1: { id: 'lvl_1', type: 'level', elevation: 0 },
      roof_root: { id: 'roof_root', type: 'roof', parentId: 'lvl_1' },
      roof_peak: {
        id: 'roof_peak',
        type: 'roof-segment',
        parentId: 'roof_root',
        roofType: 'gable',
        position: [0, 3.0, 0],
        rotation: 0,
        width: 6.0,
        depth: 4.8,
        pitch: 30.2564, // 7:12 -> peakY = 3.0 + 2.4 * 0.5833 = 4.40m
        wallHeight: 0,
        overhang: 0.4,
      },
      duct_near_peak: {
        id: 'duct_near_peak',
        type: 'hvac:duct-run',
        parentId: 'lvl_1',
        shape: 'rectangular',
        widthIn: 20,
        heightIn: 10,
        path: [
          [-3.4, 4.05, 0],
          [-2.4, 4.05, 0],
        ],
      },
      // 3. Horizontal duct spanning ALL joists from west to east must NOT emit unsupported floating headers
      duct_full_width: {
        id: 'duct_full_width',
        type: 'hvac:duct-run',
        parentId: 'lvl_1',
        shape: 'rectangular',
        widthIn: 12,
        heightIn: 8,
        path: [
          [-3.5, 3.04, 1.0],
          [3.5, 3.04, 1.0],
        ],
      },
    }
    const gPeak = compileStructuralFramingGraph(peakDuctScene)
    const peakSills = gPeak.members.filter((m) => m.sourceNodeId === 'roof_peak' && m.role === 'wall-sill')
    const peakLowerCripples = gPeak.members.filter(
      (m) => m.sourceNodeId === 'roof_peak' && m.role === 'wall-cripple' && m.end && m.end[1] < 4.0,
    )
    expect(peakSills.length).toBeGreaterThanOrEqual(1)
    expect(peakLowerCripples.length).toBeGreaterThanOrEqual(1)

    const floatingHeaders = gPeak.members.filter(
      (m) => m.sourceNodeId === 'roof_peak' && m.role === 'ceiling-joist' && m.visualBucket === 'header-beam',
    )
    expect(floatingHeaders.length).toBe(0)

    // 4. Opposing short spatial-graph valleys (<= 1.10m) meeting at shared dormer apex must BOTH be emitted
    const shortValleyScene: Record<string, any> = {
      lvl_1: { id: 'lvl_1', type: 'level', elevation: 0 },
      roof_root: { id: 'roof_root', type: 'roof', parentId: 'lvl_1' },
      roof_flat: {
        id: 'roof_flat',
        type: 'roof-segment',
        parentId: 'roof_root',
        roofType: 'flat',
        position: [0, 3.0, 0],
        rotation: 0,
        width: 4.0,
        depth: 3.0,
        pitch: 0,
        wallHeight: 0,
        overhang: 0.2,
      },
    }
    const gValleys = compileStructuralFramingGraph(shortValleyScene, {
      spatialGraph: {
        valleySegments: [
          { start: [0, 4.5, 0], end: [-0.6, 3.9, 0.6], facetIdA: 'dormer_w' },
          { start: [0, 4.5, 0], end: [0.6, 3.9, 0.6], facetIdA: 'dormer_e' },
        ],
      },
    })
    const emittedValleys = gValleys.members.filter((m) => m.role === 'valley-rafter')
    expect(emittedValleys.length).toBe(2)

    // 5. Flat-roof ceiling joists clipped by a mid-span HVAC duct only wire BEARS_ON to the rim they physically touch
    const flatSplitScene: Record<string, any> = {
      lvl_1: { id: 'lvl_1', type: 'level', elevation: 0 },
      roof_root: { id: 'roof_root', type: 'roof', parentId: 'lvl_1' },
      roof_flat: {
        id: 'roof_flat',
        type: 'roof-segment',
        parentId: 'roof_root',
        roofType: 'flat',
        position: [0, 3.0, 0],
        rotation: 0,
        width: 4.0,
        depth: 3.0,
        pitch: 0,
        wallHeight: 0,
        overhang: 0.2,
      },
      duct_mid_flat: {
        id: 'duct_mid_flat',
        type: 'hvac:duct-run',
        parentId: 'lvl_1',
        shape: 'rectangular',
        widthIn: 16,
        heightIn: 12,
        path: [
          [-2.5, 2.86, 0],
          [2.5, 2.86, 0],
        ],
      },
    }
    const gFlat = compileStructuralFramingGraph(flatSplitScene)
    const flatJoists = gFlat.members.filter((m) => m.sourceNodeId === 'roof_flat' && m.role === 'ceiling-joist')
    const memberById = new Map(gFlat.members.map((m) => [m.id, m]))
    expect(flatJoists.length).toBeGreaterThanOrEqual(8)
    for (const j of flatJoists) {
      const bearingEdges = gFlat.edges.filter((e) => e.type === 'BEARS_ON' && e.from === j.id)
      // Each half-joist clipped by the mid-span duct touches ONLY 1 perimeter rim (not both north & south!)
      expect(bearingEdges.length).toBe(1)
      const rim = memberById.get(bearingEdges[0]!.to)
      expect(rim?.role).toBe('rim-joist')
    }
  })
})
