import { describe, expect, test } from 'bun:test'
import { buildBuildingSkeletonGroup } from '../cad/building-skeleton'
import { auditStructuralScene } from '../irc/audit'
import { autopopulateStructuralScene } from '../irc/autopopulate'
import { clusterLevelFootprints } from '../irc/openings'
import type { SceneNodeLike } from '../irc/tables'
import { StructuralAssemblyNode } from '../nodes/assembly'
import { structuralAssemblyParametrics } from '../nodes/parametrics'

describe('Slab-on-Grade, Outdoor Slab Exclusion & Girder Wall-Alignment Regressions', () => {
  test('excludes outdoor patios, walkways, and elevated canopies from enclosed level footprint clusters', () => {
    const nodes: Record<string, SceneNodeLike> = {
      bldg1: { id: 'bldg1', type: 'building', name: 'Main Residence' },
      lvl1: { id: 'lvl1', type: 'level', parentId: 'bldg1', level: 0, height: 3.0 },
      slab_main: {
        id: 'slab_main',
        type: 'slab',
        parentId: 'lvl1',
        name: '1st Floor Concrete Slab',
        elevation: 0.05,
        polygon: [
          [0, 0],
          [9.35, 0],
          [9.35, 16.0],
          [0, 16.0],
        ],
      },
      slab_patio: {
        id: 'slab_patio',
        type: 'slab',
        parentId: 'lvl1',
        name: 'Rear Permeable Courtyard Patio',
        elevation: 0.04,
        polygon: [
          [-0.5, -4.5],
          [9.8, -4.5],
          [9.8, 0],
          [-0.5, 0],
        ],
      },
      slab_walkway: {
        id: 'slab_walkway',
        type: 'slab',
        parentId: 'lvl1',
        name: 'Front Entry Paver Walkway & Terrace',
        elevation: 0.03,
        polygon: [
          [0, 16.2],
          [6.8, 16.2],
          [6.8, 22.0],
          [0, 22.0],
        ],
      },
      slab_canopy: {
        id: 'slab_canopy',
        type: 'slab',
        parentId: 'lvl1',
        name: 'Cantilevered Entry Porch Canopy',
        elevation: 2.95,
        polygon: [
          [-0.2, 15.0],
          [5.6, 15.0],
          [5.6, 17.5],
          [-0.2, 17.5],
        ],
      },
      w_n: { id: 'w_n', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [9.35, 0], height: 3.0 },
      w_e: { id: 'w_e', type: 'wall', parentId: 'lvl1', start: [9.35, 0], end: [9.35, 16.0], height: 3.0 },
      w_s: { id: 'w_s', type: 'wall', parentId: 'lvl1', start: [9.35, 16.0], end: [0, 16.0], height: 3.0 },
      w_w: { id: 'w_w', type: 'wall', parentId: 'lvl1', start: [0, 16.0], end: [0, 0], height: 3.0 },
    }

    const clusters = clusterLevelFootprints(nodes, 'lvl1')
    expect(clusters.length).toBe(1)
    expect(clusters[0]!.minX).toBeCloseTo(0, 2)
    expect(clusters[0]!.maxX).toBeCloseTo(9.35, 2)
    expect(clusters[0]!.minZ).toBeCloseTo(0, 2)
    expect(clusters[0]!.maxZ).toBeCloseTo(16.0, 2)
  })

  test('slab-on-grade emits zero wood floor girders/columns while upper TJI story snaps girder to bearing wall, clears doorways, and seats on pad footings', () => {
    const nodes: Record<string, SceneNodeLike> = {
      bldg1: { id: 'bldg1', type: 'building', name: 'Two Story Residence' },
      lvl1: { id: 'lvl1', type: 'level', parentId: 'bldg1', level: 0, height: 3.35 },
      lvl2: { id: 'lvl2', type: 'level', parentId: 'bldg1', level: 1, height: 2.8 },
      slab1: {
        id: 'slab1',
        type: 'slab',
        parentId: 'lvl1',
        name: '1st Floor Concrete Slab',
        elevation: 0.05,
        polygon: [
          [0, 0],
          [9.35, 0],
          [9.35, 15.0],
          [0, 15.0],
        ],
      },
      w1_n: { id: 'w1_n', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [9.35, 0], height: 3.0 },
      w1_e: { id: 'w1_e', type: 'wall', parentId: 'lvl1', start: [9.35, 0], end: [9.35, 15.0], height: 3.0 },
      w1_s: { id: 'w1_s', type: 'wall', parentId: 'lvl1', start: [9.35, 15.0], end: [0, 15.0], height: 3.0 },
      w1_w: { id: 'w1_w', type: 'wall', parentId: 'lvl1', start: [0, 15.0], end: [0, 0], height: 3.0 },
      // Central bearing wall at X = 5.64 (within 1.25m of geometric center 4.675) with a door right at Z = 11.25
      w1_spine: { id: 'w1_spine', type: 'wall', parentId: 'lvl1', start: [5.64, 6.0], end: [5.64, 15.0], height: 3.0 },
      d1_spine: {
        id: 'd1_spine',
        type: 'door',
        parentId: 'w1_spine',
        name: 'Bedroom Door',
        position: [5.25, 0, 0],
        width: 0.9,
        height: 2.44,
      },
      slab2: {
        id: 'slab2',
        type: 'slab',
        parentId: 'lvl2',
        name: '2nd Floor Framed Subfloor',
        elevation: 0.02,
        polygon: [
          [0, 0],
          [9.35, 0],
          [9.35, 15.0],
          [0, 15.0],
        ],
      },
      w2_n: { id: 'w2_n', type: 'wall', parentId: 'lvl2', start: [0, 0], end: [9.35, 0], height: 2.8 },
      w2_e: { id: 'w2_e', type: 'wall', parentId: 'lvl2', start: [9.35, 0], end: [9.35, 15.0], height: 2.8 },
      w2_s: { id: 'w2_s', type: 'wall', parentId: 'lvl2', start: [9.35, 15.0], end: [0, 15.0], height: 2.8 },
      w2_w: { id: 'w2_w', type: 'wall', parentId: 'lvl2', start: [0, 15.0], end: [0, 0], height: 2.8 },
      w2_spine: { id: 'w2_spine', type: 'wall', parentId: 'lvl2', start: [5.64, 6.0], end: [5.64, 15.0], height: 2.8 },
    }

    const r1 = autopopulateStructuralScene(nodes, {
      levelId: 'lvl1',
      floorSystem: 'slab-on-grade',
      includeRoof: false,
      includeFoundation: true,
      design: { storiesAbove: 1, seismicCategory: 'D2', groundSnowPsf: 0 },
    })
    const l1Girders = r1.createdNodes.filter((n) => n.type === 'structural:beam' && n.role === 'floor-girder')
    const l1Cols = r1.createdNodes.filter((n) => n.type === 'structural:column')
    const l1FloorDraftstops = r1.createdNodes.filter(
      (n) => n.type === 'structural:firestop' && n.firestopKind === 'floor-draftstop',
    )
    expect(l1Girders.length).toBe(0)
    expect(l1Cols.length).toBe(0)
    expect(l1FloorDraftstops.length).toBe(0)

    const merged: Record<string, SceneNodeLike> = { ...nodes }
    for (const n of r1.createdNodes) merged[n.id] = n

    const r2 = autopopulateStructuralScene(merged, {
      levelId: 'lvl2',
      floorSystem: 'tji-ijoist',
      includeRoof: true,
      includeFoundation: false,
      design: { storiesAbove: 0, seismicCategory: 'D2', groundSnowPsf: 0 },
    })
    for (const n of r2.createdNodes) merged[n.id] = n

    const l2Girders = r2.createdNodes.filter((n) => n.type === 'structural:beam' && n.role === 'floor-girder')
    const l2Cols = r2.createdNodes.filter((n) => n.type === 'structural:column')
    expect(l2Girders.length).toBeGreaterThanOrEqual(4)
    expect(l2Cols.length).toBeGreaterThanOrEqual(3)
    for (const g of l2Girders) {
      expect(g.start![0]).toBeCloseTo(5.64, 2)
      expect(g.end![0]).toBeCloseTo(5.64, 2)
    }
    for (const c of l2Cols) {
      const pos = c.position!
      expect(pos[0]).toBeCloseTo(5.64, 2)
      // Reaches full 1F stack height (3.35m) down to 1F slab-on-grade with IRC R403.1 pad footing
      expect(pos[1]).toBeCloseTo(-3.35, 2)
      expect(Number(c.footingWidthIn ?? 0)).toBeGreaterThan(0)
      // Never lands inside the Z = [10.8 .. 11.7] door opening on w1_spine
      expect(pos[2] < 10.75 || pos[2] > 11.75).toBe(true)
    }

    const audit = auditStructuralScene(merged, { seismicCategory: 'D2', groundSnowPsf: 0 })
    expect(audit.errorCount).toBe(0)
  })

  test('STR-B1..B8: slab-on-grade Zod/skeleton parity, stepped upper girder end, merged door bank, cross-cluster isolation, slabless shell, and upper cathedral posts', () => {
    // STR-B1 & STR-C2: StructuralAssemblyNode.safeParse passes for slab-on-grade (joistDepthIn: 4) + parametrics sync
    const parsed = StructuralAssemblyNode.safeParse({
      id: 'strasm_sog_1',
      type: 'structural:assembly',
      floorSystem: 'slab-on-grade',
      joistDepthIn: 4,
    })
    expect(parsed.success).toBe(true)
    const derivedSog = structuralAssemblyParametrics.derive?.(
      { ...parsed.data!, floorSystem: 'slab-on-grade', joistDepthIn: 11.875 },
      { floorSystem: 'slab-on-grade' },
      parsed.data,
    )
    expect(derivedSog?.joistDepthIn).toBe(4)

    // STR-B2: slab-on-grade foundation stemwall sits flush at baseY - 0.02 (zero 32cm air gap)
    const sogNodes: Record<string, SceneNodeLike> = {
      bldg1: { id: 'bldg1', type: 'building', name: 'SOG Home' },
      lvl1: { id: 'lvl1', type: 'level', parentId: 'bldg1', level: 0, height: 3.0 },
      w1: { id: 'w1', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [6, 0], height: 3.0 },
      w2: { id: 'w2', type: 'wall', parentId: 'lvl1', start: [6, 0], end: [6, 6], height: 3.0 },
      w3: { id: 'w3', type: 'wall', parentId: 'lvl1', start: [6, 6], end: [0, 6], height: 3.0 },
      w4: { id: 'w4', type: 'wall', parentId: 'lvl1', start: [0, 6], end: [0, 0], height: 3.0 },
    }
    const rSog = autopopulateStructuralScene(sogNodes, {
      levelId: 'lvl1',
      floorSystem: 'slab-on-grade',
      includeFoundation: true,
    })
    const sogAsm = rSog.createdNodes.find((n) => n.type === 'structural:assembly')!
    expect(StructuralAssemblyNode.safeParse(sogAsm).success).toBe(true)
    const skel = buildBuildingSkeletonGroup({
      nodes: { ...sogNodes, [sogAsm.id]: sogAsm },
      assembly: sogAsm,
    })
    const fdnGroup = skel.children.find((c) => c.name.includes('concrete'))
    expect(fdnGroup).toBeDefined()
    // Ensure foundation stemwall top reaches within 0.05m of y = 0 (not -0.32m)
    let maxFdnY = Number.NEGATIVE_INFINITY
    fdnGroup!.traverse((obj: any) => {
      if (obj.isInstancedMesh && obj.count > 0) {
        obj.geometry.computeBoundingBox()
        const halfH = ((obj.geometry.boundingBox?.max.y ?? 0) - (obj.geometry.boundingBox?.min.y ?? 0)) / 2
        const m = obj.instanceMatrix.array as Float32Array
        for (let i = 0; i < obj.count; i++) {
          const cy = m[i * 16 + 13]!
          const sy = Math.hypot(m[i * 16 + 4]!, m[i * 16 + 5]!, m[i * 16 + 6]!)
          maxFdnY = Math.max(maxFdnY, cy + halfH * sy)
        }
      } else if (obj.isMesh && obj.geometry) {
        obj.geometry.computeBoundingBox()
        const bb = obj.geometry.boundingBox
        if (bb) maxFdnY = Math.max(maxFdnY, bb.max.y + obj.position.y)
      }
    })
    expect(maxFdnY).toBeGreaterThan(-0.05)

    // STR-B7: slabless closed walled building + adjacent unwalled concrete equipment pad keeps building footprint
    const slablessNodes: Record<string, SceneNodeLike> = {
      bldg1: { id: 'bldg1', type: 'building' },
      lvl1: { id: 'lvl1', type: 'level', parentId: 'bldg1', level: 0, height: 3.0 },
      w1: { id: 'w1', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [10, 0], height: 3.0 },
      w2: { id: 'w2', type: 'wall', parentId: 'lvl1', start: [10, 0], end: [10, 10], height: 3.0 },
      w3: { id: 'w3', type: 'wall', parentId: 'lvl1', start: [10, 10], end: [0, 10], height: 3.0 },
      w4: { id: 'w4', type: 'wall', parentId: 'lvl1', start: [0, 10], end: [0, 0], height: 3.0 },
      pad: {
        id: 'pad',
        type: 'slab',
        parentId: 'lvl1',
        name: 'Concrete Equipment Pad',
        polygon: [
          [2, 10.1],
          [8, 10.1],
          [8, 16],
          [2, 16],
        ],
      },
    }
    const slablessClusters = clusterLevelFootprints(slablessNodes, 'lvl1')
    expect(slablessClusters.length).toBe(1)
    expect(slablessClusters[0]!.minZ).toBeCloseTo(0, 2)
    expect(slablessClusters[0]!.maxZ).toBeCloseTo(10, 2)

    // STR-B5 & STR-B6 & STR-B8: merged adjacent door bank, detached ADU cross-cluster isolation,
    // and upper-story cathedral ridge posts over slab-on-grade pass audit with 0 errors
    const complexNodes: Record<string, SceneNodeLike> = {
      bldg1: { id: 'bldg1', type: 'building' },
      lvl1: { id: 'lvl1', type: 'level', parentId: 'bldg1', level: 0, height: 3.0 },
      lvl2: { id: 'lvl2', type: 'level', parentId: 'bldg1', level: 1, height: 2.8 },
      // Main house 10x15m on lvl1
      s1: { id: 's1', type: 'slab', parentId: 'lvl1', polygon: [[0, 0], [10, 0], [10, 15], [0, 15]] },
      w1n: { id: 'w1n', type: 'wall', parentId: 'lvl1', start: [0, 0], end: [10, 0], height: 3.0 },
      w1e: { id: 'w1e', type: 'wall', parentId: 'lvl1', start: [10, 0], end: [10, 15], height: 3.0 },
      w1s: { id: 'w1s', type: 'wall', parentId: 'lvl1', start: [10, 15], end: [0, 15], height: 3.0 },
      w1w: { id: 'w1w', type: 'wall', parentId: 'lvl1', start: [0, 15], end: [0, 0], height: 3.0 },
      // Detached ADU at Z = 22..32 with interior wall at X = 6.1 (must NOT pollute Main House girder!)
      sAdu: { id: 'sAdu', type: 'slab', parentId: 'lvl1', polygon: [[0, 22], [10, 22], [10, 32], [0, 32]] },
      wAduIn: { id: 'wAduIn', type: 'wall', parentId: 'lvl1', start: [6.1, 22], end: [6.1, 32], height: 3.0 },
      // 2F Main house 10x15m with bearing wall at X = 5.0 and TWO adjacent doors spanning Z = 10.6..12.6
      s2: { id: 's2', type: 'slab', parentId: 'lvl2', polygon: [[0, 0], [10, 0], [10, 15], [0, 15]] },
      w2n: { id: 'w2n', type: 'wall', parentId: 'lvl2', start: [0, 0], end: [10, 0], height: 2.8 },
      w2e: { id: 'w2e', type: 'wall', parentId: 'lvl2', start: [10, 0], end: [10, 15], height: 2.8 },
      w2s: { id: 'w2s', type: 'wall', parentId: 'lvl2', start: [10, 15], end: [0, 15], height: 2.8 },
      w2w: { id: 'w2w', type: 'wall', parentId: 'lvl2', start: [0, 15], end: [0, 0], height: 2.8 },
      w2in: { id: 'w2in', type: 'wall', parentId: 'lvl2', start: [5.0, 0], end: [5.0, 15], height: 2.8 },
      d2a: { id: 'd2a', type: 'door', parentId: 'w2in', name: 'Door A', position: [11.0, 0, 0], width: 0.9, height: 2.1 },
      d2b: { id: 'd2b', type: 'door', parentId: 'w2in', name: 'Door B', position: [12.1, 0, 0], width: 0.9, height: 2.1 },
    }
    const c1 = autopopulateStructuralScene(complexNodes, {
      levelId: 'lvl1',
      floorSystem: 'slab-on-grade',
      includeRoof: false,
      includeFoundation: true,
    })
    const cm: Record<string, SceneNodeLike> = { ...complexNodes }
    for (const n of c1.createdNodes) cm[n.id] = n
    const c2 = autopopulateStructuralScene(cm, {
      levelId: 'lvl2',
      floorSystem: 'tji-ijoist',
      roofSystem: 'ridge-beam-cathedral',
      includeRoof: true,
      includeFoundation: false,
    })
    for (const n of c2.createdNodes) cm[n.id] = n
    const c2Girders = c2.createdNodes.filter((n) => n.type === 'structural:beam' && n.role === 'floor-girder')
    for (const g of c2Girders) {
      expect(g.start![0]).toBeCloseTo(5.0, 2)
    }
    const c2GirderCols = c2.createdNodes.filter(
      (n) => n.type === 'structural:column' && String(n.name ?? '').includes('Girder Post'),
    )
    for (const col of c2GirderCols) {
      // Must NOT sit inside the merged [10.55..12.55] two-door bank!
      expect(col.position![2] < 10.5 || col.position![2] > 12.6).toBe(true)
    }
    const cAudit = auditStructuralScene(cm)
    expect(cAudit.errorCount).toBe(0)
  })
})
