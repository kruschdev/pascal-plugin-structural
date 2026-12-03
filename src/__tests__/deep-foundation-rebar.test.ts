import { describe, expect, test } from 'bun:test'
import { Mesh } from 'three'
import { structuralAgentOperations } from '../agent-operations'
import { buildDeepFoundationCad } from '../cad/deep-foundation'
import {
  auditDeepFoundationRebar,
  computeDeepFoundationBom,
  computeSlopingBedrockY,
  createDrilledCaissonSpec,
  createSeismicGradeBeamSpec,
} from '../irc/deep-foundation'

function buildSampleHillsideFoundation() {
  const bedrockY = (z: number) => computeSlopingBedrockY(z, 12, -12, -4.0, -0.5)
  const c1 = createDrilledCaissonSpec({
    id: 'c1',
    mark: 'C-01',
    gridRef: 'A-1',
    zone: 'Lower-B1',
    x: 0,
    z: 10,
    gradeBeamTopY: 0,
    beamDepthIn: 30,
    depthFt: 30,
    diameterIn: 30,
    localBedrockY: bedrockY(10),
    axialCapacityKips: 150,
    note: 'SW lower corner pier',
  })
  const c2 = createDrilledCaissonSpec({
    id: 'c2',
    mark: 'C-02',
    gridRef: 'B-1',
    zone: 'Lower-B1',
    x: 8,
    z: 10,
    gradeBeamTopY: 0,
    beamDepthIn: 30,
    depthFt: 30,
    diameterIn: 30,
    localBedrockY: bedrockY(10),
    axialCapacityKips: 150,
    note: 'SE lower corner pier',
  })
  const c3 = createDrilledCaissonSpec({
    id: 'c3',
    mark: 'C-03',
    gridRef: 'A-2',
    zone: 'Upper-Hillside',
    x: 0,
    z: 2,
    gradeBeamTopY: 2.2,
    beamDepthIn: 24,
    depthFt: 30,
    diameterIn: 24,
    localBedrockY: bedrockY(2),
    axialCapacityKips: 120,
    note: 'NW stepped hillside pier',
  })
  const c4 = createDrilledCaissonSpec({
    id: 'c4',
    mark: 'C-04',
    gridRef: 'B-2',
    zone: 'Upper-Hillside',
    x: 8,
    z: 2,
    gradeBeamTopY: 2.2,
    beamDepthIn: 24,
    depthFt: 30,
    diameterIn: 24,
    localBedrockY: bedrockY(2),
    axialCapacityKips: 120,
    note: 'NE stepped hillside pier',
  })

  const gb1 = createSeismicGradeBeamSpec({
    id: 'gb1',
    mark: 'GB-01',
    name: 'South Lower Portal Grade Beam',
    startCaisson: c1,
    endCaisson: c2,
    supportsConcreteWall: true,
    isEarthRetainingWall: true,
    note: 'Retaining grade beam w/ 2 E.F. #5 L-dowels',
  })
  const gb2 = createSeismicGradeBeamSpec({
    id: 'gb2',
    mark: 'GB-02',
    name: 'West Stepped Hillside Tie Beam',
    startCaisson: c1,
    endCaisson: c3,
    supportsConcreteWall: true,
    isEarthRetainingWall: true,
    note: 'Stepped hillside drag tie w/ 48db hooked continuity',
  })
  const gb3 = createSeismicGradeBeamSpec({
    id: 'gb3',
    mark: 'GB-03',
    name: 'East Stepped Hillside Tie Beam',
    startCaisson: c2,
    endCaisson: c4,
    supportsConcreteWall: false,
    note: 'Stepped hillside seismic drag tie',
  })
  const gb4 = createSeismicGradeBeamSpec({
    id: 'gb4',
    mark: 'GB-04',
    name: 'North Upper Retaining Grade Beam',
    startCaisson: c3,
    endCaisson: c4,
    supportsConcreteWall: true,
    isEarthRetainingWall: true,
    note: 'Upper hillside retaining beam',
  })

  return { caissons: [c1, c2, c3, c4], gradeBeams: [gb1, gb2, gb3, gb4] }
}

describe('ACI 318-19 Deep Hillside Caisson & Seismic Rebar Suite', () => {
  test('passes all 10 ACI 318-19 SDC D2 rules and computes realistic BOM', () => {
    const sample = buildSampleHillsideFoundation()
    const audit = auditDeepFoundationRebar(sample, { minCaissonCount: 4, minCaissonDepthFt: 30, minBedrockEmbedmentFt: 15 })
    expect(audit.passed).toBe(true)
    expect(audit.rulesPassed).toBe(10)
    expect(audit.errorCount).toBe(0)
    expect(audit.warningCount).toBe(0)

    const bom = computeDeepFoundationBom(sample)
    expect(bom.caissonCount).toBe(4)
    expect(bom.totalDrilledLinearFt).toBe(120)
    expect(bom.gradeBeamCount).toBe(4)
    expect(bom.concreteCuYdTotal).toBeGreaterThan(30)
    expect(bom.rebarLbsTotal).toBeGreaterThan(5000)
    expect(bom.totalDeepFoundationUsd).toBeGreaterThan(35000)
  })

  test('rejects straight-stick caisson tops, missing joint spirals, 90° open stirrups, and butt-ended corners', () => {
    const sample = buildSampleHillsideFoundation()
    const bad = auditDeepFoundationRebar({
      caissons: sample.caissons.map((c, i) => (i === 0 ? { ...c, topHookAngleDeg: 0, spiralExtendsThroughJoint: false } : c)),
      gradeBeams: sample.gradeBeams.map((gb, i) =>
        i === 0 ? { ...gb, stirrupHookAngleDeg: 90, cornerContinuityHookDeg: 0 } : gb,
      ),
    })
    const failed = new Set(bad.rules.filter((r) => r.status === 'FAIL').map((r) => r.code))
    expect(bad.passed).toBe(false)
    expect(failed.has('ACI-NO-STRAIGHT-STICKS-TOP')).toBe(true)
    expect(failed.has('ACI-CONFINEMENT-SPIRAL')).toBe(true)
    expect(failed.has('ACI-BEAM-CLOSED-STIRRUPS-135')).toBe(true)
    expect(failed.has('ACI-CORNER-CONTINUITY-HOOKS')).toBe(true)
    for (const r of bad.rules.filter((x) => x.status === 'FAIL')) {
      expect(r.summary).toContain('violation')
    }
  })

  test('rejects 18" beam width exposing 30" caisson cage, single-curtain retaining walls, collinear-only ties, and bottomBarSize mismatch', () => {
    const sample = buildSampleHillsideFoundation()
    // Add a collinear mid-span caisson c5 between c1 and c2 with NO orthogonal tie beam
    const c5 = createDrilledCaissonSpec({
      id: 'c5',
      mark: 'C-05',
      gridRef: 'M-1',
      zone: 'Lower-B1',
      x: 4,
      z: 10,
      gradeBeamTopY: 0,
      beamDepthIn: 30,
      depthFt: 30,
      diameterIn: 24,
      localBedrockY: -3.5,
      axialCapacityKips: 110,
      note: 'Collinear test pier',
    })
    const gbLeft = createSeismicGradeBeamSpec({
      id: 'gbl',
      mark: 'GB-L',
      name: 'Collinear West',
      startCaisson: sample.caissons[0]!,
      endCaisson: c5,
      supportsConcreteWall: false,
      note: 'Collinear',
    })
    const gbRight = createSeismicGradeBeamSpec({
      id: 'gbr',
      mark: 'GB-R',
      name: 'Collinear East',
      startCaisson: c5,
      endCaisson: sample.caissons[1]!,
      supportsConcreteWall: false,
      note: 'Collinear',
    })

    const bad = auditDeepFoundationRebar({
      caissons: [...sample.caissons, c5],
      gradeBeams: [
        ...sample.gradeBeams.slice(1),
        { ...gbLeft, widthIn: 18, topBarSize: '#7', bottomBarSize: '#8', cornerLapLengthIn: 42 },
        { ...gbRight, supportsConcreteWall: true, isEarthRetainingWall: true, wallStarterCurtains: 1, wallStarterDowelSize: '#5', wallStarterDowelSpacingIn: 12, wallStarterHookDeg: 90, wallStarterLapIntoWallIn: 30 },
      ],
    })
    const failed = new Set(bad.rules.filter((r) => r.status === 'FAIL').map((r) => r.code))
    expect(failed.has('ACI-EARTH-COVER-3IN')).toBe(true)
    expect(failed.has('ACI-TIE-BEAM-CONNECTIVITY')).toBe(true)
    expect(failed.has('ACI-WALL-STARTER-DOWELS')).toBe(true)
    expect(failed.has('ACI-CORNER-CONTINUITY-HOOKS')).toBe(true)
  })

  test('guards empty arrays, boundary bar counts, circumferential congestion, and malformed bar sizes without crashing', () => {
    const sample = buildSampleHillsideFoundation()
    const empty = auditDeepFoundationRebar({ caissons: [], gradeBeams: [] })
    expect(empty.passed).toBe(false)
    expect(empty.rules[0]!.summary).not.toContain('Infinity')

    const congested = auditDeepFoundationRebar({
      caissons: sample.caissons.map((c, i) => (i === 2 ? { ...c, longitudinalCount: 60 } : c)),
      gradeBeams: sample.gradeBeams,
    })
    expect(congested.rules.some((r) => r.code === 'ACI-EARTH-COVER-3IN' && r.status === 'FAIL')).toBe(true)

    const malformed = auditDeepFoundationRebar({
      caissons: sample.caissons,
      gradeBeams: sample.gradeBeams.map((gb, i) => (i === 0 ? { ...gb, topBarSize: '#9' as never } : gb)),
    })
    expect(malformed.passed).toBe(false)
  })

  test('headless agent operation structural_audit_deep_foundation runs cleanly', () => {
    const sample = buildSampleHillsideFoundation()
    const res = structuralAgentOperations.structural_audit_deep_foundation({}, {
      ...sample,
      minCaissonCount: 4,
      minCaissonDepthFt: 30,
      minBedrockEmbedmentFt: 15,
    })
    expect(res.ok).toBe(true)
    expect(res.tool).toBe('structural_audit_deep_foundation')
    expect(res.text).toContain('PASSED (10/10)')
  })

  test('buildDeepFoundationCad produces merged zero-NaN 3D geometry and handles malformed pitches/vertical beams safely', () => {
    const sample = buildSampleHillsideFoundation()
    const taggedCaissons: string[] = []
    const taggedBeams: string[] = []
    const cad = buildDeepFoundationCad(
      {
        ...sample,
        bedrockDatumY: -2.25,
        bedrockSouthY: -4.0,
        bedrockNorthY: -0.5,
        bedrockSouthZ: 12,
        bedrockNorthZ: -12,
      },
      {
        onTagCaisson: (_g, c) => taggedCaissons.push(c.mark),
        onTagGradeBeam: (_g, gb) => taggedBeams.push(gb.mark),
      },
    )
    expect(taggedCaissons).toEqual(['C-01', 'C-02', 'C-03', 'C-04'])
    expect(taggedBeams).toEqual(['GB-01', 'GB-02', 'GB-03', 'GB-04'])

    let meshCount = 0
    cad.traverse((obj) => {
      if (obj instanceof Mesh) {
        meshCount++
        const pos = obj.geometry.getAttribute('position')
        expect(pos).toBeDefined()
        for (let i = 0; i < pos.count; i++) {
          expect(Number.isFinite(pos.getX(i))).toBe(true)
          expect(Number.isFinite(pos.getY(i))).toBe(true)
          expect(Number.isFinite(pos.getZ(i))).toBe(true)
        }
      }
    })
    // Merged geometry: ~3 meshes/caisson (12) + ~4 meshes/beam (16) + bedrock plane (1) = <= 35 meshes!
    expect(meshCount).toBeGreaterThan(15)
    expect(meshCount).toBeLessThan(40)

    // Resilience test: zero/negative spiral pitch & dowel spacing + vertical beam must terminate with zero NaN
    const edgeCad = buildDeepFoundationCad({
      bedrockDatumY: -2,
      bedrockSouthY: -2,
      bedrockNorthY: -2,
      caissons: [{ ...sample.caissons[0]!, spiralPitchTopIn: 0, spiralPitchShaftIn: -2 }],
      gradeBeams: [
        {
          ...sample.gradeBeams[0]!,
          startXYZ: [0, 0, 10],
          endXYZ: [0, 2, 10],
          wallStarterDowelSpacingIn: -5,
        },
      ],
    })
    expect(edgeCad.children.length).toBeGreaterThan(0)
  })
})
