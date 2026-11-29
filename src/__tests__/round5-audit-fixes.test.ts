import { describe, expect, test } from 'bun:test'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { Box3, type InstancedMesh, Matrix4, Vector3 } from 'three'
import { buildAssemblyPreviewCad, buildColumnCad, buildFirestopCad } from '../cad/assemblies'
import { buildBeamCad, buildTrussCad } from '../cad/beams'
import { buildBuildingSkeletonGroup } from '../cad/building-skeleton'
import { getPostBaseEmbedOffsetM } from '../cad/connectors'
import { normalizeCanonicalWallOpenings } from '../irc/openings'
import type { SceneNodeLike } from '../irc/tables'
import {
  StructuralBeamNode,
  buildStructuralBeamGeometry,
  structuralBeamRenderDefinition,
} from '../nodes/beam'
import { StructuralColumnNode, buildStructuralColumnGeometry } from '../nodes/column'
import { StructuralConnectorNode, buildStructuralConnectorGeometry } from '../nodes/connector'
import {
  StructuralFirestopNode,
  buildStructuralFirestopGeometry,
  getStructuralFirestopPorts,
} from '../nodes/firestop'

function extractBucketInstances(group: ReturnType<typeof buildBuildingSkeletonGroup>, bucketName: string) {
  const inst = group.children.find((c) => c.name === `structural-skeleton-${bucketName}`) as InstancedMesh | undefined
  if (!inst) return []
  const out: Array<{ center: Vector3; minY: number; maxY: number; minZ: number; maxZ: number }> = []
  const mat = new Matrix4()
  const localCorners = [
    new Vector3(-0.5, -0.5, -0.5),
    new Vector3(-0.5, -0.5, 0.5),
    new Vector3(-0.5, 0.5, -0.5),
    new Vector3(-0.5, 0.5, 0.5),
    new Vector3(0.5, -0.5, -0.5),
    new Vector3(0.5, -0.5, 0.5),
    new Vector3(0.5, 0.5, -0.5),
    new Vector3(0.5, 0.5, 0.5),
  ]
  for (let i = 0; i < inst.count; i++) {
    inst.getMatrixAt(i, mat)
    const center = new Vector3().setFromMatrixPosition(mat)
    const corners = localCorners.map((c) => c.clone().applyMatrix4(mat))
    const ys = corners.map((c) => c.y)
    const zs = corners.map((c) => c.z)
    out.push({
      center,
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    })
  }
  return out
}

describe('Round 5 /audit-fix geometry & CAD regression suite (STR-A5-BUG-01..10, OPT-01..05, CON-01..04)', () => {
  test('STR-A5-BUG-01 & CON-01: scissor-truss bottom gussets sit ON the vaulted chord, attic-truss gussets sit on knee walls, hip trusses emit gussets, and showConnectors gates plates', () => {
    const H = 2.7
    const baseNodes: Record<string, SceneNodeLike> = {
      lvl0: { id: 'lvl0', type: 'level', level: 0, height: H },
      r1: { id: 'r1', type: 'roof', parentId: 'lvl0', position: [0, H, 0], rotation: 0 },
      rs1: {
        id: 'rs1',
        type: 'roof-segment',
        parentId: 'r1',
        position: [0, 0, 0],
        rotation: 0,
        roofType: 'gable',
        width: 8,
        depth: 6, // halfRun = 3.0
        pitch: 33.69, // tan ≈ 0.6667 => riseM ≈ 2.0
        overhang: 0.35,
        wallHeight: 0,
      },
    }

    // 1. Gable scissor-truss: bottom third-point chord Y = H + 0.06 + (2/3)*(0.45*2.0 - 0.06) = H + 0.62
    const scissorAsm: SceneNodeLike = {
      id: 'asm_sc',
      type: 'structural:assembly',
      parentId: 'lvl0',
      roofSystem: 'scissor-truss',
      visibleSystems: { walls: false, floor: false, roof: true, beams: false, columns: false, connectors: true, firestop: false, foundation: false },
    }
    const scGroup = buildBuildingSkeletonGroup({ assembly: scissorAsm, nodes: baseNodes })
    const scPlates = extractBucketInstances(scGroup, 'galv-steel')
    const expectedBotY = H + 0.06 + (2 / 3) * (2.0 * 0.45 - 0.06)
    const thirdPointPlates = scPlates.filter((p) => Math.abs(Math.abs(p.center.z) - 1.0) < 0.05)
    expect(thirdPointPlates.length).toBeGreaterThan(0)
    for (const pl of thirdPointPlates) {
      expect(Math.abs(pl.center.y - expectedBotY)).toBeLessThan(0.03)
    }

    // 2. Gable attic-truss: gussets placed at knee wall z = ±0.45 * 3 = ±1.35 (NOT ±1.0)
    const atticAsm: SceneNodeLike = { ...scissorAsm, roofSystem: 'attic-truss' }
    const atGroup = buildBuildingSkeletonGroup({ assembly: atticAsm, nodes: baseNodes })
    const atPlates = extractBucketInstances(atGroup, 'galv-steel')
    expect(atPlates.some((p) => Math.abs(Math.abs(p.center.z) - 1.35) < 0.05)).toBe(true)
    expect(atPlates.some((p) => Math.abs(Math.abs(p.center.z) - 1.0) < 0.05)).toBe(false)

    // 3. Connectors OFF suppresses ALL truss gusset plates
    const noConnAsm: SceneNodeLike = {
      ...scissorAsm,
      visibleSystems: { walls: false, floor: false, roof: true, beams: false, columns: false, connectors: false, firestop: false, foundation: false },
    }
    const noConnGroup = buildBuildingSkeletonGroup({ assembly: noConnAsm, nodes: baseNodes })
    expect(extractBucketInstances(noConnGroup, 'galv-steel')).toHaveLength(0)

    // 4. Hip roof with scissor-truss emits gusset plates too
    const hipNodes: Record<string, SceneNodeLike> = {
      ...baseNodes,
      rs1: { ...baseNodes.rs1!, roofType: 'hip', width: 10, depth: 6 },
    }
    const hipGroup = buildBuildingSkeletonGroup({ assembly: scissorAsm, nodes: hipNodes })
    const hipPlates = extractBucketInstances(hipGroup, 'galv-steel')
    expect(hipPlates.some((p) => Math.abs(p.center.y - expectedBotY) < 0.03)).toBe(true)
  })

  test('STR-A5-BUG-02: saddle/bridge valley sleepers stay on their own wing instead of shooting across the bridge', () => {
    const H = 2.55
    const nodes: Record<string, SceneNodeLike> = {
      level_1: { id: 'level_1', type: 'level', level: 0, height: H, baseElevation: 0 },
      roof_n: { id: 'roof_n', type: 'roof', parentId: 'level_1', visible: true, position: [0, H, -4], rotation: 0 },
      rseg_n: { id: 'rseg_n', type: 'roof-segment', parentId: 'roof_n', visible: true, position: [0, 0, 0], rotation: 0, roofType: 'gable', width: 12, depth: 6, pitch: 33.69, overhang: 0.35, wallHeight: 0 },
      roof_s: { id: 'roof_s', type: 'roof', parentId: 'level_1', visible: true, position: [0, H, 4], rotation: 0 },
      rseg_s: { id: 'rseg_s', type: 'roof-segment', parentId: 'roof_s', visible: true, position: [0, 0, 0], rotation: 0, roofType: 'gable', width: 12, depth: 6, pitch: 33.69, overhang: 0.35, wallHeight: 0 },
      roof_bridge: { id: 'roof_bridge', type: 'roof', parentId: 'level_1', visible: true, position: [0, H, 0], rotation: Math.PI / 2 },
      rseg_bridge: { id: 'rseg_bridge', type: 'roof-segment', parentId: 'roof_bridge', visible: true, position: [0, 0, 0], rotation: 0, roofType: 'gable', width: 8, depth: 4, pitch: 26.57, overhang: 0.3, wallHeight: 0 },
    }
    const asm: SceneNodeLike = {
      id: 'asm',
      type: 'structural:assembly',
      parentId: 'level_1',
      roofSystem: 'stick-rafter',
      visibleSystems: { walls: false, floor: false, roof: true, beams: true, columns: false, connectors: false, firestop: false, foundation: false },
    }
    const group = buildBuildingSkeletonGroup({ assembly: asm, nodes })
    const lvl = extractBucketInstances(group, 'header-lvl')
    const sleepers = lvl.slice(3)
    expect(sleepers.length).toBe(4)
    // Each valley sleeper must stay strictly on its own wing (either all z <= 0.1 or all z >= -0.1) — never cross z = 0!
    for (const s of sleepers) {
      const staysNorth = s.maxZ <= 0.15
      const staysSouth = s.minZ >= -0.15
      expect(staysNorth || staysSouth).toBe(true)
    }
  })

  test('STR-A5-BUG-03 & OPT-01: finite InstancedMesh boundingBox/boundingSphere even with Infinity joistDepthIn or NaN node coords', () => {
    const nodes: Record<string, SceneNodeLike> = {
      lvl0: { id: 'lvl0', type: 'level', level: 0, height: 2.74 },
      w1: { id: 'w1', type: 'wall', parentId: 'lvl0', start: [0, 0], end: [6, 0], height: 2.74 },
      w2: { id: 'w2', type: 'wall', parentId: 'lvl0', start: [6, 0], end: [6, 5], height: 2.74 },
    }
    const asm: SceneNodeLike = {
      id: 'asm',
      type: 'structural:assembly',
      parentId: 'lvl0',
      joistDepthIn: Number.POSITIVE_INFINITY,
    }
    const group = buildBuildingSkeletonGroup({ assembly: asm, nodes })
    expect(group.children.length).toBeGreaterThan(0)
    for (const child of group.children) {
      const inst = child as InstancedMesh
      expect(inst.boundingSphere).not.toBeNull()
      expect(Number.isFinite(inst.boundingSphere!.radius)).toBe(true)
      expect(inst.boundingBox).not.toBeNull()
      expect(inst.boundingBox!.max.x).toBeGreaterThan(5)
    }
    const box = new Box3().setFromObject(group)
    expect(box.max.x).toBeGreaterThan(5)
    expect(Number.isFinite(box.max.y)).toBe(true)

    // Beam & firestop geometry builders survive NaN inputs cleanly
    const nanBeam = StructuralBeamNode.parse({
      id: 'strbm_nan',
      start: [0, 0],
      end: [3, 0],
    })
    nanBeam.start = [Number.NaN, 0]
    nanBeam.elevationY = Number.NaN
    const beamGrp = buildStructuralBeamGeometry(nanBeam, {} as never)
    const beamBox = new Box3().setFromObject(beamGrp)
    expect(Number.isFinite(beamBox.min.x) && Number.isFinite(beamBox.max.y)).toBe(true)

    const nanFs = StructuralFirestopNode.parse({ id: 'strfs_nan' })
    nanFs.start = [Number.NaN, 0]
    nanFs.elevationY = Number.NaN
    const fsGrp = buildStructuralFirestopGeometry(nanFs, {} as never)
    const fsBox = new Box3().setFromObject(fsGrp)
    expect(Number.isFinite(fsBox.min.x) && Number.isFinite(fsBox.max.y)).toBe(true)
  })

  test('STR-A5-BUG-06: normalizeCanonicalWallOpenings clamps safely on short/low walls and rejects NaN/negative values', () => {
    // Short wall 0.45 m: width & uCenter must stay strictly inside [0, 0.45]
    const shortOps = normalizeCanonicalWallOpenings(
      [{ id: 'op1', wallId: 'w1', kind: 'window', name: 'win', uCenterM: 0.42, widthM: 0.9, heightM: 1.0, sillY: 0.5, framedSillYM: 0.5, headY: 1.5 } as never],
      0.45,
      2.4,
    )
    expect(shortOps).toHaveLength(1)
    expect(shortOps[0]!.uCenterM - shortOps[0]!.widthM / 2).toBeGreaterThanOrEqual(0)
    expect(shortOps[0]!.uCenterM + shortOps[0]!.widthM / 2).toBeLessThanOrEqual(0.45 + 1e-6)

    // Low wall 0.50 m with NaN/negative inputs: headYM === sillYM + heightM and all finite
    const lowOps = normalizeCanonicalWallOpenings(
      [{ id: 'op2', wallId: 'w2', kind: 'window', name: 'win', uCenterM: Number.NaN, widthM: Number.NaN, heightM: 1.2, sillY: -0.5, framedSillYM: -0.5, headY: 0.7 } as never],
      2.0,
      0.5,
    )
    expect(lowOps).toHaveLength(1)
    expect(lowOps[0]!.sillYM).toBeGreaterThanOrEqual(0)
    expect(lowOps[0]!.headYM).toBeCloseTo(lowOps[0]!.sillYM + lowOps[0]!.heightM, 6)
    expect(lowOps[0]!.headYM).toBeLessThanOrEqual(0.5)
  })

  test('STR-A5-BUG-07, OPT-03, OPT-04 & CON-02: buildTrussCad pitch=0 & short beams produce finite positive geometry', () => {
    const attic0 = buildTrussCad({ trussKind: 'attic-truss', pitch: 0 })
    const box = new Box3().setFromObject(attic0)
    expect(Number.isFinite(box.min.x) && Number.isFinite(box.max.x)).toBe(true)
    expect(Number.isFinite(box.max.y) && box.max.y > 0).toBe(true)

    const floorTruss = buildTrussCad({ trussKind: 'open-web-floor', spanM: 0.3, depthM: 0.25 })
    const fBox = new Box3().setFromObject(floorTruss)
    expect(Number.isFinite(fBox.max.x) && fBox.max.x > 0).toBe(true)

    const shortBeam = buildBeamCad({ family: 'dimensional-built-up', lengthM: 0.12, plyCount: 2 })
    const sbBox = new Box3().setFromObject(shortBeam)
    expect(sbBox.min.x).toBeGreaterThanOrEqual(-0.08)
    expect(sbBox.max.x).toBeLessThanOrEqual(0.08)

    const narrowLvl = buildBeamCad({ family: 'lvl', widthIn: 1.5, plyCount: 4, lengthM: 0.5 })
    expect(Number.isFinite(new Box3().setFromObject(narrowLvl).max.z)).toBe(true)

    const narrowFs = buildFirestopCad({ firestopKind: 'wall-vertical-10ft', widthM: 0.02 })
    expect(Number.isFinite(new Box3().setFromObject(narrowFs).max.x)).toBe(true)
  })

  test('STR-A5-BUG-08 & BUG-09: CB66 embedment seating + assembly cutaway previews stay bounded and aligned', () => {
    const cbOffset = getPostBaseEmbedOffsetM('CB66')
    expect(cbOffset).toBeGreaterThan(0.08)
    expect(getPostBaseEmbedOffsetM('ABU66Z')).toBe(0)

    // Live CB66 post-base shifts down by -cbOffset so concrete-line plate sits at y = 0
    const liveCbNode = StructuralConnectorNode.parse({
      id: 'strcon_cb66',
      category: 'post-base',
      sku: 'CB66',
    })
    const liveCbGrp = buildStructuralConnectorGeometry(liveCbNode, {} as never)
    expect(liveCbGrp.children[0]!.position.y).toBeCloseTo(-cbOffset, 4)

    // Grounded footingless catalog col-psl-5.25 stays >= y = 0 with shaft starting atop CB66 plate
    const pslCatalog = buildColumnCad({
      columnId: 'col-psl-5.25',
      includeFooting: false,
      footingBelowGrade: false,
    })
    const pslBox = new Box3().setFromObject(pslCatalog)
    expect(pslBox.min.y).toBeGreaterThanOrEqual(-0.005)

    // Live footingless col-psl-5.25 (footingBelowGrade: true) embeds CB66 anchor legs below y = 0
    // matching buildStructuralConnectorGeometry and keeping shaft top flush with heightM even on short columns
    const pslLive = buildColumnCad({
      columnId: 'col-psl-5.25',
      heightM: 0.35,
      includeFooting: false,
      footingBelowGrade: true,
    })
    const pslLiveBase = pslLive.children.find((c) => c.name === 'structural-connector-CB66')
    expect(pslLiveBase?.position.y).toBeCloseTo(-cbOffset, 4)
    const pslLiveBox = new Box3().setFromObject(pslLive)
    expect(pslLiveBox.min.y).toBeCloseTo(-cbOffset, 3)
    expect(pslLiveBox.max.y).toBeLessThan(0.55)

    // Short 1.5 m wall-framing assembly preview never shoots header above h = 1.5 m
    const shortWall = buildAssemblyPreviewCad({ assemblyKind: 'wall-framing', heightM: 1.5, lengthM: 2.0 })
    const swBox = new Box3().setFromObject(shortWall)
    expect(swBox.max.y).toBeLessThanOrEqual(1.52)
    expect(swBox.min.y).toBeGreaterThanOrEqual(-0.01)

    // Foundation-system cutaway rotates column PI/2 to align CCQ66 saddle with X-spanning girder
    const fdn = buildAssemblyPreviewCad({ assemblyKind: 'foundation-system' })
    const colChild = fdn.children.find((c) => c.name.startsWith('structural-column-'))
    const girderChild = fdn.children.find((c) => c.name.startsWith('structural-beam-'))
    expect(colChild?.rotation.y).toBeCloseTo(Math.PI / 2, 4)
    expect(girderChild?.position.y).toBeCloseTo(1.3526, 4)
  })

  test('STR-A5-BUG-04/05/10, OPT-02/05 & CON-02/03/04: firestop center port, beam geometryKey, column footing visibility, and skeleton source invariants', () => {
    // CON-03: firestop center port Y = elevationY + heightM / 2
    const fsNode = StructuralFirestopNode.parse({
      id: 'strfs_port',
      elevationY: 2.4,
      heightM: 0.4,
    })
    const ports = getStructuralFirestopPorts(fsNode)
    expect(ports[0]!.position[1]).toBeCloseTo(2.6, 5)

    // CON-04: beam geometryKey includes mountStyle & column footing renders for any positive width/depth
    const bFlush = StructuralBeamNode.parse({ id: 'strbm_a', mountStyle: 'flush' })
    const bDrop = StructuralBeamNode.parse({ id: 'strbm_b', mountStyle: 'dropped' })
    expect(structuralBeamRenderDefinition.geometryKey!(bFlush)).not.toBe(
      structuralBeamRenderDefinition.geometryKey!(bDrop),
    )

    const smallFtgCol = StructuralColumnNode.parse({ id: 'strcol_f', footingWidthIn: 12, footingDepthIn: 10 })
    const noFtgCol = StructuralColumnNode.parse({ id: 'strcol_nf', footingWidthIn: 0, footingDepthIn: 0 })
    const smallFtgBox = new Box3().setFromObject(buildStructuralColumnGeometry(smallFtgCol, {} as never))
    const noFtgBox = new Box3().setFromObject(buildStructuralColumnGeometry(noFtgCol, {} as never))
    expect(smallFtgBox.min.y).toBeLessThan(-0.15)
    expect(noFtgBox.min.y).toBeGreaterThanOrEqual(-0.01)

    // Source verification for BUG-04, BUG-05, OPT-02, CON-02 in building-skeleton.ts
    const root = path.resolve(import.meta.dir, '../..')
    const skelSrc = fs.readFileSync(path.join(root, 'src/cad/building-skeleton.ts'), 'utf8')
    expect(skelSrc).toContain('_strutZAxis.set(1, 0, 0).addScaledVector(_strutXAxis, -_strutXAxis.x)')
    expect(skelSrc).toContain("const xOverhang = seg.roofType === 'gable' || seg.roofType === 'shed' ? 0 : seg.overhangM")
    expect(skelSrc).toContain('inst.computeBoundingBox()')
    expect(skelSrc).not.toContain('function roofSegmentPeakY')
  })
})
