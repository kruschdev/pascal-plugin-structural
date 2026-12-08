import { describe, expect, test } from 'bun:test'
import { autopopulateStructuralScene } from '../irc/autopopulate'
import type { SceneNodeLike } from '../irc/tables'

type V2 = [number, number]

/** Rotated rectangle footprint: all four bounding-box corners are empty yard. */
const DIAMOND: V2[] = [
  [2, -8],
  [8, -2],
  [-2, 8],
  [-8, 2],
]

function distToSegment(p: V2, a: V2, b: V2): number {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const lenSq = dx * dx + dz * dz
  const t = lenSq > 1e-9 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / lenSq)) : 0
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz))
}

function buildDiamondScene(): Record<string, SceneNodeLike> {
  const nodes: Record<string, SceneNodeLike> = {
    level_1: { id: 'level_1', type: 'level', elevation: 0 } as SceneNodeLike,
    slab_1: {
      id: 'slab_1',
      type: 'slab',
      parentId: 'level_1',
      elevation: 0,
      polygon: DIAMOND,
    } as SceneNodeLike,
  }
  DIAMOND.forEach((start, i) => {
    const end = DIAMOND[(i + 1) % DIAMOND.length]!
    nodes[`wall_${i}`] = {
      id: `wall_${i}`,
      type: 'wall',
      parentId: 'level_1',
      start,
      end,
      thickness: 0.15,
      height: 2.7432,
    } as SceneNodeLike
  })
  return nodes
}

describe('splayed footprint envelope (bbox-anchored connectors)', () => {
  test('aggregate connectors stay on the wall shell, never at empty bounding-box corners', () => {
    const result = autopopulateStructuralScene(buildDiamondScene(), {
      levelId: 'level_1',
      design: { storiesAbove: 1 },
      includeFoundation: true,
    })
    const AGGREGATE = new Set(['MSTA36', 'MSTC40', 'A35', 'LTP4', 'SSTB16', 'BP3x3'])
    const connectors = result.createdNodes.filter(
      (n) => n.type === 'structural:connector' && AGGREGATE.has(String(n.sku)),
    )
    expect(connectors.length).toBeGreaterThan(0)
    for (const c of connectors) {
      const pos = c.position as [number, number, number] | undefined
      if (!pos) continue
      const nearestWall = Math.min(
        ...DIAMOND.map((a, i) => distToSegment([pos[0], pos[2]], a, DIAMOND[(i + 1) % DIAMOND.length]!)),
      )
      const insideBbox = Math.abs(pos[0]) <= 8.2 && Math.abs(pos[2]) <= 8.2
      const insideDiamond = Math.abs(pos[0]) + Math.abs(pos[2]) <= 8.2
      expect(insideBbox).toBe(true)
      // Either inside the diamond or on a wall; the bbox corner (|x|+|z| = 16) must never appear.
      expect(insideDiamond || nearestWall <= 0.2).toBe(true)
    }
  })

  test('snapToShell anchors the strap, A35, LTP4 and sill bolts onto a wall', () => {
    const result = autopopulateStructuralScene(buildDiamondScene(), {
      levelId: 'level_1',
      design: { storiesAbove: 1 },
      includeFoundation: true,
    })
    for (const skus of [['MSTA36', 'MSTC40'], ['A35'], ['LTP4'], ['SSTB16']]) {
      const c = result.createdNodes.find((n) => n.type === 'structural:connector' && skus.includes(String(n.sku)))
      expect(c).toBeDefined()
      if (!c) continue
      const pos = c.position as [number, number, number]
      const nearestWall = Math.min(
        ...DIAMOND.map((a, i) => distToSegment([pos[0], pos[2]], a, DIAMOND[(i + 1) % DIAMOND.length]!)),
      )
      expect(nearestWall).toBeLessThanOrEqual(0.01)
    }
  })
})
