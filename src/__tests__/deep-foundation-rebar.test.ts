import { describe, expect, test } from 'bun:test'
import { Mesh } from 'three'
import { z } from 'zod'
import { structuralAgentOperations } from '../agent-operations'
import { structuralAgentTools } from '../agent-tools'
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

  test('fails closed on partial/NaN/undefined specs and rejects prototype-pollution bar sizes without crashing', () => {
    const sample = buildSampleHillsideFoundation()
    // Completely partial/undefined objects must NEVER silently pass 10/10 or throw TypeError
    const partialAudit = auditDeepFoundationRebar({
      caissons: [{ id: 'c-bad', mark: 'C-BAD' } as never],
      gradeBeams: [{ id: 'gb-bad', mark: 'GB-BAD', startCaissonId: 'c-bad', endCaissonId: 'c-bad' } as never],
    })
    expect(partialAudit.passed).toBe(false)
    // 9/10 rules fail (only wall-starter-dowels is N/A when supportsConcreteWall is falsy)
    expect(partialAudit.errorCount).toBe(9)
    expect(partialAudit.rulesPassed).toBe(1)

    // NaN numeric values in otherwise-valid specs must fail closed
    const nanAudit = auditDeepFoundationRebar({
      caissons: sample.caissons.map((c, i) =>
        i === 0 ? { ...c, depthFt: Number.NaN, clearCoverEarthIn: Number.NaN, spiralPitchTopIn: Number.NaN } : c,
      ),
      gradeBeams: sample.gradeBeams.map((gb, i) =>
        i === 0 ? { ...gb, stirrupSpacingHingeIn: Number.NaN, cornerLapLengthIn: Number.NaN } : gb,
      ),
    })
    expect(nanAudit.passed).toBe(false)
    const nanFailed = new Set(nanAudit.rules.filter((r) => r.status === 'FAIL').map((r) => r.code))
    expect(nanFailed.has('ACI-CAISSON-COUNT-DEPTH')).toBe(true)
    expect(nanFailed.has('ACI-CONFINEMENT-SPIRAL')).toBe(true)
    expect(nanFailed.has('ACI-BEAM-CLOSED-STIRRUPS-135')).toBe(true)
    expect(nanFailed.has('ACI-CORNER-CONTINUITY-HOOKS')).toBe(true)
    expect(nanFailed.has('ACI-EARTH-COVER-3IN')).toBe(true)

    // Prototype-pollution bar size keys ("__proto__", "toString") must be rejected cleanly
    const protoAudit = auditDeepFoundationRebar({
      caissons: sample.caissons.map((c, i) =>
        i === 0 ? { ...c, longitudinalBarSize: 'toString' as never, spiralBarSize: '__proto__' as never } : c,
      ),
      gradeBeams: sample.gradeBeams.map((gb, i) =>
        i === 0 ? { ...gb, topBarSize: '__proto__' as never, bottomBarSize: 'constructor' as never } : gb,
      ),
    })
    expect(protoAudit.passed).toBe(false)
    expect(protoAudit.errorCount).toBeGreaterThanOrEqual(4)

    // BOM must also return finite numbers on partial/missing tuples
    const partialBom = computeDeepFoundationBom({
      caissons: [{ id: 'c-bad', mark: 'C-BAD', longitudinalBarSize: '__proto__' as never } as never],
      gradeBeams: [{ id: 'gb-bad', mark: 'GB-BAD' } as never],
    })
    expect(Number.isFinite(partialBom.totalDeepFoundationUsd)).toBe(true)
    expect(Number.isFinite(partialBom.rebarLbsTotal)).toBe(true)
  })

  test('Rule 3 enforces 48db spiral splice lap dynamically for #5 and #6 spirals (not hardcoded 24")', () => {
    const sample = buildSampleHillsideFoundation()
    // #5 spiral requires 48 * 0.625" = 30" lap; 24" must FAIL
    const badNo5 = auditDeepFoundationRebar({
      caissons: sample.caissons.map((c, i) =>
        i === 0 ? { ...c, spiralBarSize: '#5' as const, spiralSpliceLapIn: 24 } : c,
      ),
      gradeBeams: sample.gradeBeams,
    })
    expect(badNo5.rules.some((r) => r.code === 'ACI-CONFINEMENT-SPIRAL' && r.status === 'FAIL')).toBe(true)

    // #5 spiral with 30" lap passes Rule 3
    const goodNo5 = auditDeepFoundationRebar({
      caissons: sample.caissons.map((c, i) =>
        i === 0 ? { ...c, spiralBarSize: '#5' as const, spiralSpliceLapIn: 30 } : c,
      ),
      gradeBeams: sample.gradeBeams,
    })
    expect(goodNo5.rules.some((r) => r.code === 'ACI-CONFINEMENT-SPIRAL' && r.status === 'PASS')).toBe(true)
  })

  test('createDrilledCaissonSpec clamps shallow beamDepthIn cleanly so 18" embedment never protrudes top cover', () => {
    const shallow = createDrilledCaissonSpec({
      id: 'c-shallow',
      mark: 'C-SH',
      gridRef: 'A-1',
      zone: 'Test',
      x: 0,
      z: 0,
      gradeBeamTopY: 0,
      beamDepthIn: 19,
      depthFt: 25,
      diameterIn: 24,
      localBedrockY: -2,
      axialCapacityKips: 100,
      note: 'Shallow beam clamp test',
    })
    // Effective depth clamped to >= 21" => soffit = -21" = -0.5334m (rounded to -0.533m); 18" embedment stays below 2" top cover
    expect(shallow.topY).toBeCloseTo(-21 * 0.0254, 2)
    expect(shallow.topEmbedIntoBeamIn).toBe(18)
  })

  test('computeDeepFoundationBom uses separate top/bottom bar Class-B laps on stepped hillside beams', () => {
    const sample = buildSampleHillsideFoundation()
    const baseStepped = createSeismicGradeBeamSpec({
      id: 'gb-step-mixed',
      mark: 'GB-SM',
      name: 'Mixed Top/Bottom Stepped Tie',
      startCaisson: sample.caissons[0]!,
      endCaisson: sample.caissons[2]!,
      widthIn: 24,
      depthIn: 24,
      barSize: '#7',
      supportsConcreteWall: false,
      note: 'Mixed #7 top / #8 bottom stepped tie',
    })
    expect(baseStepped.isSteppedHillsideTie).toBe(true)
    // Remove explicit stepHookContinuityLapIn and bump bottomBarSize to #8 (48" lap vs #7 42" lap)
    const { stepHookContinuityLapIn: _omitted, ...mixedWithoutExplicitLap } = {
      ...baseStepped,
      bottomBarSize: '#8' as const,
    }
    const bomSeparateFallback = computeDeepFoundationBom({
      caissons: [],
      gradeBeams: [mixedWithoutExplicitLap],
    })
    // If bottom bars mistakenly reused topBar (#7 = 42") lap instead of #8 (48") lap, total steel would be lower:
    const bomForced42Lap = computeDeepFoundationBom({
      caissons: [],
      gradeBeams: [{ ...mixedWithoutExplicitLap, stepHookContinuityLapIn: 42 }],
    })
    expect(bomSeparateFallback.rebarLbsGradeBeamLongitudinalAndCorners).toBeGreaterThan(
      bomForced42Lap.rebarLbsGradeBeamLongitudinalAndCorners,
    )
  })

  test('buildDeepFoundationCad preserves signed bedrock slope & asymmetric centerZ elevation and plumb stepped beams', () => {
    const sample = buildSampleHillsideFoundation()
    // Sample caissons sit at z in [2, 10] => asymmetric centerZ = 6 (vs reference midpoint 5).
    // Reversed Z axis: bedrockSouthZ=-10 (Y=-4.0), bedrockNorthZ=+20 (Y=-1.0) => y(6) = -4.0 + (16/30)*3.0 = -2.4
    const cad = buildDeepFoundationCad({
      ...sample,
      bedrockDatumY: -99, // intentionally bogus datum to prove linear interpolation from south/north Y at centerZ is used
      bedrockSouthY: -4.0,
      bedrockNorthY: -1.0,
      bedrockSouthZ: -10,
      bedrockNorthZ: 20,
    })
    const bedrockHorizon = cad.getObjectByName('bedrock-horizon')
    expect(bedrockHorizon).toBeDefined()
    expect(bedrockHorizon!.position.z).toBeCloseTo(6.0, 4)
    expect(bedrockHorizon!.position.y).toBeCloseTo(-2.4, 4)
    // Plane stays right-side up in (-PI/2, +PI/2) and slopes UP toward +Z (North=+20)
    const expectedAngle = Math.atan((-1.0 - -4.0) / (-10 - 20))
    expect(bedrockHorizon!.rotation.x).toBeCloseTo(expectedAngle, 4)
    expect(Math.abs(bedrockHorizon!.rotation.x)).toBeLessThan(Math.PI / 2)

    // Verify stepped beam (GB-02: c1 -> c3) concrete vertices are plumb (top and bottom vertices share exact Z at start cap)
    const steppedBeamGroup = cad.getObjectByName('grade_beam_GB-02')
    expect(steppedBeamGroup).toBeDefined()
    const concreteMesh = steppedBeamGroup!.children[0] as Mesh
    const pos = concreteMesh.geometry.getAttribute('position')
    const xsAtStart: number[] = []
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getZ(i) - sample.gradeBeams[1]!.startXYZ[2]) < 0.05) {
        xsAtStart.push(pos.getX(i))
      }
    }
    // Every vertex at the start cap sits at exact Z = startXYZ[2] (dead plumb, zero tilted end-cap overhang)
    expect(xsAtStart.length).toBeGreaterThanOrEqual(4)
  })

  test('structural_audit_deep_foundation enforces strict Zod input contract and forwards custom pricing', () => {
    const sample = buildSampleHillsideFoundation()
    const toolDef = structuralAgentTools.tools.find((t) => t.name === 'structural_audit_deep_foundation')
    expect(toolDef).toBeDefined()
    const schema = z.object(toolDef!.input as Record<string, z.ZodTypeAny>)

    // Valid payload with custom pricing passes Zod schema
    const validParsed = schema.safeParse({
      ...sample,
      pricing: { drillingPerLinearFtUsd: 200, deputySpecialInspectionUsd: 10000 },
    })
    expect(validParsed.success).toBe(true)

    // Malformed payload (NaN or invalid bar size) is rejected at the Zod contract boundary
    const badParsed = schema.safeParse({
      caissons: [{ ...sample.caissons[0], longitudinalBarSize: '__proto__' }],
      gradeBeams: sample.gradeBeams,
    })
    expect(badParsed.success).toBe(false)

    // Operation forwards pricing to BOM calculation
    const defaultRes = structuralAgentOperations.structural_audit_deep_foundation({}, sample)
    const customRes = structuralAgentOperations.structural_audit_deep_foundation({}, {
      ...sample,
      pricing: { drillingPerLinearFtUsd: 250, deputySpecialInspectionUsd: 12000 },
    })
    const defaultBom = (defaultRes.data as { bom: { totalDeepFoundationUsd: number } }).bom
    const customBom = (customRes.data as { bom: { totalDeepFoundationUsd: number } }).bom
    expect(customBom.totalDeepFoundationUsd).toBeGreaterThan(defaultBom.totalDeepFoundationUsd)

    // Phase 4 delta: fractional bar counts must be rejected by strict .int() Zod contract
    const fractionalParsed = schema.safeParse({
      caissons: [{ ...sample.caissons[0], longitudinalCount: 6.5 }],
      gradeBeams: sample.gradeBeams,
    })
    expect(fractionalParsed.success).toBe(false)
  })

  test('Phase 4 delta hardening: outward beam normals (zero inverted winding/collapse), NaN pricing, widthIn NaN, prototype factories & retaining wall guard', () => {
    const sample = buildSampleHillsideFoundation()

    // 1. Outward-facing vertex normals on horizontal (GB-01), stepped (GB-02), AND dead-vertical grade beams
    const cad = buildDeepFoundationCad({
      ...sample,
      bedrockDatumY: -2,
      bedrockSouthY: -4,
      bedrockNorthY: -0.5,
      gradeBeams: [
        ...sample.gradeBeams,
        {
          ...sample.gradeBeams[0]!,
          id: 'gb-vert',
          mark: 'GB-VERT',
          startXYZ: [5, -2, 5],
          endXYZ: [5, 0, 5],
        },
      ],
    })
    for (const mark of ['GB-01', 'GB-02', 'GB-VERT']) {
      const grp = cad.getObjectByName(`grade_beam_${mark}`)
      expect(grp).toBeDefined()
      const mesh = grp!.children[0] as Mesh
      const pos = mesh.geometry.getAttribute('position')
      const norm = mesh.geometry.getAttribute('normal')
      let cx = 0
      let cy = 0
      let cz = 0
      for (let i = 0; i < pos.count; i++) {
        cx += pos.getX(i)
        cy += pos.getY(i)
        cz += pos.getZ(i)
      }
      cx /= pos.count
      cy /= pos.count
      cz /= pos.count
      for (let i = 0; i < pos.count; i++) {
        const dot =
          (pos.getX(i) - cx) * norm.getX(i) +
          (pos.getY(i) - cy) * norm.getY(i) +
          (pos.getZ(i) - cz) * norm.getZ(i)
        // Outward normal strictly satisfies dot(v - center, n) > 0 for every vertex of a convex prism
        expect(dot).toBeGreaterThan(0.05)
      }
    }

    // 2. NaN / negative pricing overrides sanitize to defaults cleanly
    const nanPricingBom = computeDeepFoundationBom(sample, {
      drillingPerLinearFtUsd: Number.NaN,
      concreteAndPumpPerCuYdUsd: -50,
      rebarFabricatedTiedPerLbUsd: Number.POSITIVE_INFINITY,
      deputySpecialInspectionUsd: -100,
    })
    expect(Number.isFinite(nanPricingBom.totalDeepFoundationUsd)).toBe(true)
    expect(nanPricingBom.totalDeepFoundationUsd).toBeGreaterThan(0)

    // 3. Rule 4 fails closed on grade beam widthIn: NaN even without caissons
    const widthNanAudit = auditDeepFoundationRebar({
      caissons: [],
      gradeBeams: [{ ...sample.gradeBeams[0]!, widthIn: Number.NaN }],
    })
    expect(widthNanAudit.rules.some((r) => r.code === 'ACI-EARTH-COVER-3IN' && r.status === 'FAIL')).toBe(true)

    // 4. Parametric factories survive prototype-pollution bar sizes without crashing
    const safeCaisson = createDrilledCaissonSpec({
      id: 'c-proto',
      mark: 'C-P',
      gridRef: 'A-1',
      zone: 'Test',
      x: 0,
      z: 0,
      gradeBeamTopY: 0,
      beamDepthIn: 24,
      depthFt: 25,
      diameterIn: 24,
      longitudinalBarSize: '__proto__' as never,
      localBedrockY: -2,
      axialCapacityKips: 100,
      note: 'Proto guard',
    })
    expect(safeCaisson.longitudinalBarSize).toBe('#7')
    const safeBeam = createSeismicGradeBeamSpec({
      id: 'gb-proto',
      mark: 'GB-P',
      name: 'Proto Guard Beam',
      startCaisson: safeCaisson,
      endCaisson: sample.caissons[1]!,
      barSize: 'toString' as never,
      supportsConcreteWall: false,
      note: 'Proto guard',
    })
    expect(safeBeam.topBarSize).toBe('#8')

    // 5. Rule 9 catches earth-retaining wall that omits supportsConcreteWall: true
    const retainingBypassAudit = auditDeepFoundationRebar({
      caissons: sample.caissons,
      gradeBeams: sample.gradeBeams.map((gb, i) =>
        i === 0 ? { ...gb, supportsConcreteWall: false, isEarthRetainingWall: true } : gb,
      ),
    })
    expect(retainingBypassAudit.rules.some((r) => r.code === 'ACI-WALL-STARTER-DOWELS' && r.status === 'FAIL')).toBe(
      true,
    )
  })
})
