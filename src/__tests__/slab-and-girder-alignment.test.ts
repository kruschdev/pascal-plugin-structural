import { describe, expect, test } from 'bun:test'
import { auditStructuralScene } from '../irc/audit'
import { autopopulateStructuralScene } from '../irc/autopopulate'
import { clusterLevelFootprints } from '../irc/openings'
import type { SceneNodeLike } from '../irc/tables'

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
})
