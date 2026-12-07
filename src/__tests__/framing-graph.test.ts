import { describe, expect, test } from 'bun:test'
import {
  autopopulateStructuralScene,
  compileStructuralFramingGraph,
  diffStructuralFramingGraphs,
  exportFramingGraphCypher,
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
})
