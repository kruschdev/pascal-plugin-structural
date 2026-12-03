/**
 * Clean-Room MIT Procedural 3D CAD Builder for Deep Hillside Drilled Caissons,
 * Continuous Seismic Grade/Tie Beams & ACI 318-19 SDC D2 Rebar Cages (`@kruschdev/pascal-plugin-structural/cad`).
 *
 * Editor-free and React-free: imports ONLY from `three` (zero `examples/jsm` subpath imports)
 * and pure `../irc/deep-foundation`. Creates fresh per-build materials so sibling disposal is safe.
 */

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  GridHelper,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import {
  DEEP_FT_TO_M,
  DEEP_IN_TO_M,
  type DeepFoundationSpec,
  type DrilledCaissonSpec,
  REBAR_SPECS,
  type RebarBarSize,
  type SeismicGradeBeamSpec,
} from '../irc/deep-foundation'

export interface BuildDeepFoundationCadOptions {
  /** Include translucent sloping bedrock stratum plane + grid (default true) */
  readonly includeBedrockPlane?: boolean
  /** Translucent concrete opacity so internal rebar cages stay inspectable (default 0.22) */
  readonly concreteOpacity?: number
  /** Optional callback invoked for each built caisson Group (attach picking/inspector metadata) */
  readonly onTagCaisson?: (group: Group, caisson: DrilledCaissonSpec, connectedBeamMarks: string[]) => void
  /** Optional callback invoked for each built grade beam Group (attach picking/inspector metadata) */
  readonly onTagGradeBeam?: (group: Group, beam: SeismicGradeBeamSpec, spanM: number) => void
}

/**
 * Pure-Three.js zero-subpath-import BufferGeometry merger for homogeneous TubeGeometry batches.
 * Cuts ~1,300+ rebar draw calls & raycast meshes down to ~100 without pulling `three/examples/jsm`.
 */
function mergeHomogeneousGeometries(geos: BufferGeometry[]): BufferGeometry | null {
  if (geos.length === 0) return null
  let totalVerts = 0
  let totalIndices = 0
  let hasNormal = true
  let hasUv = true
  for (const g of geos) {
    const pos = g.getAttribute('position')
    if (!pos) continue
    totalVerts += pos.count
    if (!g.getAttribute('normal')) hasNormal = false
    if (!g.getAttribute('uv')) hasUv = false
    const idx = g.getIndex()
    totalIndices += idx ? idx.count : pos.count
  }
  if (totalVerts === 0) return null

  const positions = new Float32Array(totalVerts * 3)
  const normals = hasNormal ? new Float32Array(totalVerts * 3) : null
  const uvs = hasUv ? new Float32Array(totalVerts * 2) : null
  const indices = new Uint32Array(totalIndices)

  let vOff = 0
  let iOff = 0
  for (const g of geos) {
    const pos = g.getAttribute('position')
    if (!pos) continue
    positions.set(pos.array as Float32Array, vOff * 3)
    if (normals) {
      const n = g.getAttribute('normal')!
      normals.set(n.array as Float32Array, vOff * 3)
    }
    if (uvs) {
      const uv = g.getAttribute('uv')!
      uvs.set(uv.array as Float32Array, vOff * 2)
    }
    const idx = g.getIndex()
    if (idx) {
      for (let k = 0; k < idx.count; k++) indices[iOff + k] = idx.getX(k) + vOff
      iOff += idx.count
    } else {
      for (let k = 0; k < pos.count; k++) indices[iOff + k] = vOff + k
      iOff += pos.count
    }
    vOff += pos.count
  }

  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(positions, 3))
  if (normals) out.setAttribute('normal', new BufferAttribute(normals, 3))
  if (uvs) out.setAttribute('uv', new BufferAttribute(uvs, 2))
  out.setIndex(new BufferAttribute(indices, 1))
  out.computeBoundingSphere()
  return out
}

function mergeAndDispose(geos: BufferGeometry[], mat: Material): Mesh | null {
  if (geos.length === 0) return null
  const merged = mergeHomogeneousGeometries(geos)
  for (const g of geos) g.dispose()
  return merged ? new Mesh(merged, mat) : null
}

function barDiameterIn(sz: RebarBarSize | string | undefined): number {
  const spec = typeof sz === 'string' && Object.hasOwn(REBAR_SPECS, sz) ? REBAR_SPECS[sz as RebarBarSize] : undefined
  return spec ? spec.diameterIn : 0.75
}

interface IncidentBeamInfo {
  beamId: string
  mark: string
  angle: number
  dirXZ: [number, number]
  topYAtCaisson: number
  otherTopY: number
  depthM: number
  topCoverM: number
  isStepped: boolean
}

/**
 * Builds a complete, ACI 318-19 SDC D2 code-compliant 3D Three.js Group for drilled concrete
 * caissons, interconnected seismic grade beams, full-joint helical spirals, beam-confined 90°
 * caisson hooks, horizontal 90° 48db corner wraps, plumb closed 135° stirrups, and plumb E.F. wall dowels.
 */
export function buildDeepFoundationCad(
  spec: Pick<
    DeepFoundationSpec,
    'caissons' | 'gradeBeams' | 'bedrockDatumY' | 'bedrockSouthY' | 'bedrockNorthY' | 'bedrockSouthZ' | 'bedrockNorthZ'
  >,
  options: BuildDeepFoundationCadOptions = {},
): Group {
  const root = new Group()
  root.name = 'deep-foundation-cad'
  if (!spec || !Array.isArray(spec.caissons) || spec.caissons.length === 0) return root

  // Fresh per-build PBR materials (never global singletons!)
  const concreteGlassMat = new MeshStandardMaterial({
    color: '#94A3B8',
    roughness: 0.72,
    metalness: 0.05,
    transparent: true,
    opacity: options.concreteOpacity ?? 0.22,
    depthWrite: false,
  })
  const rebarCaissonLongMat = new MeshStandardMaterial({ color: '#F97316', roughness: 0.3, metalness: 0.65 })
  const rebarSpiralMat = new MeshStandardMaterial({ color: '#FACC15', roughness: 0.32, metalness: 0.6 })
  const rebarBeamLongMat = new MeshStandardMaterial({ color: '#38BDF8', roughness: 0.28, metalness: 0.68 })
  const rebarStirrupMat = new MeshStandardMaterial({ color: '#10B981', roughness: 0.34, metalness: 0.58 })
  const rebarDowelMat = new MeshStandardMaterial({ color: '#C084FC', roughness: 0.32, metalness: 0.6 })

  // Bounding center & span of caissons for sloping bedrock datum plane
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const c of spec.caissons) {
    const [x, z] = c.positionXZ
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  const centerX = (minX + maxX) / 2
  const centerZ = (minZ + maxZ) / 2
  const spanX = Math.max(16, maxX - minX + 18)
  const spanZ = Math.max(20, maxZ - minZ + 20)

  if (options.includeBedrockPlane !== false) {
    const zSouth = spec.bedrockSouthZ ?? maxZ
    const zNorth = spec.bedrockNorthZ ?? minZ
    const ySouth = Number(spec.bedrockSouthY ?? spec.bedrockDatumY ?? -4.0)
    const yNorth = Number(spec.bedrockNorthY ?? spec.bedrockDatumY ?? -4.0)
    const dzSigned = zSouth - zNorth
    const dzSpan = Math.abs(dzSigned) < 1.0 ? (dzSigned < 0 ? -1.0 : 1.0) : dzSigned
    // Use atan(slope) (not atan2) so reversed zSouth < zNorth stays right-side up in (-PI/2, +PI/2)
    // Right-handed X-rotation maps local (0, 0, z) -> y' = -z * sin(theta), so dy/dz = -tan(theta) => theta = atan((yNorth - ySouth) / (zSouth - zNorth))
    const bedrockSlopeRad = Math.atan((yNorth - ySouth) / dzSpan)
    const bedrockYAtCenter = ySouth + ((zSouth - centerZ) / dzSpan) * (yNorth - ySouth)

    const bedrockGroup = new Group()
    bedrockGroup.name = 'bedrock-horizon'
    bedrockGroup.position.set(centerX, bedrockYAtCenter, centerZ)
    bedrockGroup.rotation.x = bedrockSlopeRad
    const bedrockPlane = new Mesh(
      new PlaneGeometry(spanX, spanZ),
      new MeshStandardMaterial({
        color: '#475569',
        roughness: 0.9,
        transparent: true,
        opacity: 0.14,
        side: DoubleSide,
        depthWrite: false,
      }),
    )
    bedrockPlane.rotation.x = -Math.PI / 2
    bedrockGroup.add(bedrockPlane)

    const gridSize = Math.max(spanX, spanZ)
    const bedrockGrid = new GridHelper(gridSize, 24, 0x64748b, 0x334155)
    bedrockGrid.position.y = 0.01
    ;(bedrockGrid.material as Material).transparent = true
    ;(bedrockGrid.material as Material).opacity = 0.28
    bedrockGroup.add(bedrockGrid)
    root.add(bedrockGroup)
  }

  // Per-caisson intersecting-beam adjacency (exact local beam topY, depthM, & XZ direction)
  const caissonById = new Map(spec.caissons.map((c) => [c.id, c]))
  const beamsByCaisson = new Map<string, IncidentBeamInfo[]>()
  for (const gb of spec.gradeBeams ?? []) {
    const a = caissonById.get(gb.startCaissonId)
    const b = caissonById.get(gb.endCaissonId)
    if (!a || !b) continue
    const dx = b.positionXZ[0] - a.positionXZ[0]
    const dz = b.positionXZ[1] - a.positionXZ[1]
    const lenXZ = Math.hypot(dx, dz)
    if (lenXZ < 1e-4) continue
    const ux = dx / lenXZ
    const uz = dz / lenXZ
    const angAB = Math.atan2(uz, ux)
    const angBA = Math.atan2(-uz, -ux)
    const depthM = Number(gb.depthIn ?? 24) * DEEP_IN_TO_M
    const topCoverM = Number(gb.topCoverIn ?? 2.0) * DEEP_IN_TO_M
    const sy = Number(gb.startXYZ?.[1] ?? a.gradeBeamTopY ?? 0)
    const ey = Number(gb.endXYZ?.[1] ?? b.gradeBeamTopY ?? 0)
    const listA = beamsByCaisson.get(a.id) ?? []
    listA.push({
      beamId: gb.id,
      mark: gb.mark,
      angle: angAB,
      dirXZ: [ux, uz],
      topYAtCaisson: sy,
      otherTopY: ey,
      depthM,
      topCoverM,
      isStepped: Boolean(gb.isSteppedHillsideTie),
    })
    beamsByCaisson.set(a.id, listA)
    const listB = beamsByCaisson.get(b.id) ?? []
    listB.push({
      beamId: gb.id,
      mark: gb.mark,
      angle: angBA,
      dirXZ: [-ux, -uz],
      topYAtCaisson: ey,
      otherTopY: sy,
      depthM,
      topCoverM,
      isStepped: Boolean(gb.isSteppedHillsideTie),
    })
    beamsByCaisson.set(b.id, listB)
  }

  // 1. DRILLED CONCRETE CAISSONS + BEAM-CONFINED 90° HOOKED BARS + FULL-JOINT HELICAL SPIRALS
  for (const c of spec.caissons) {
    const [cx, cz] = c.positionXZ
    const shaftR = (Number(c.diameterIn ?? 24) * DEEP_IN_TO_M) / 2
    const depthM = Number(c.depthM ?? c.depthFt * DEEP_FT_TO_M)
    const topY = Number(c.topY ?? -0.762)
    const bottomY = Number(c.bottomY ?? topY - depthM)
    const gbTopY = Number(c.gradeBeamTopY ?? topY + 0.61)
    const coverM = Number(c.clearCoverEarthIn ?? 3.0) * DEEP_IN_TO_M
    const longDiaM = barDiameterIn(c.longitudinalBarSize) * DEEP_IN_TO_M
    const spiralDiaM = barDiameterIn(c.spiralBarSize) * DEEP_IN_TO_M
    const spiralR = Math.max(0.08, shaftR - coverM - spiralDiaM / 2)
    const longRingR = Math.max(0.06, spiralR - spiralDiaM / 2 - longDiaM / 2)
    const hookTailM = Number(c.topHookTailIn ?? 12) * DEEP_IN_TO_M
    const bendR = Math.max(0.045, longDiaM * 3)
    const barBottomY = bottomY + coverM

    const grp = new Group()
    grp.name = `caisson_${c.mark}`

    const shaftMesh = new Mesh(new CylinderGeometry(shaftR, shaftR, depthM, 20, 1, false), concreteGlassMat)
    shaftMesh.position.set(cx, (topY + bottomY) / 2, cz)
    grp.add(shaftMesh)

    const nBars = Math.max(1, Math.min(24, Math.round(Number(c.longitudinalCount ?? 8))))
    const visualBarR = Math.max(0.017, longDiaM * 0.78)
    const incidentBeams = beamsByCaisson.get(c.id) ?? []
    const levelOrUphillBeams = incidentBeams.filter((ib) => ib.otherTopY >= ib.topYAtCaisson - 0.1)
    const candidateHookBeams = levelOrUphillBeams.length > 0 ? levelOrUphillBeams : incidentBeams
    const longBarGeos: BufferGeometry[] = []
    let minBarHookBendY = gbTopY - 0.14

    for (let i = 0; i < nBars; i++) {
      const theta = (i / nBars) * Math.PI * 2
      const bx = cx + Math.cos(theta) * longRingR
      const bz = cz + Math.sin(theta) * longRingR
      let hookDirX = -Math.cos(theta)
      let hookDirZ = -Math.sin(theta)
      let barHookTopY = gbTopY - 0.085
      if (candidateHookBeams.length > 0) {
        let bestBeam = candidateHookBeams[0]!
        let bestDiff = Infinity
        for (const ib of candidateHookBeams) {
          const diff = Math.abs(Math.atan2(Math.sin(ib.angle - theta), Math.cos(ib.angle - theta)))
          if (diff < bestDiff) {
            bestDiff = diff
            bestBeam = ib
          }
        }
        hookDirX = bestBeam.dirXZ[0]
        hookDirZ = bestBeam.dirXZ[1]
        barHookTopY = bestBeam.topYAtCaisson - bestBeam.topCoverM - 0.013 - 0.025 - visualBarR
      }
      const bendStartY = barHookTopY - bendR
      if (bendStartY < minBarHookBendY) minBarHookBendY = bendStartY
      const pts: Vector3[] = [
        new Vector3(bx, barBottomY, bz),
        new Vector3(bx, topY, bz),
        new Vector3(bx, bendStartY, bz),
        new Vector3(bx + hookDirX * bendR * 0.29, bendStartY + bendR * 0.71, bz + hookDirZ * bendR * 0.29),
        new Vector3(bx + hookDirX * bendR, barHookTopY, bz + hookDirZ * bendR),
        new Vector3(bx + hookDirX * (bendR + hookTailM), barHookTopY, bz + hookDirZ * (bendR + hookTailM)),
      ]
      const curve = new CatmullRomCurve3(pts, false, 'catmullrom', 0.12)
      longBarGeos.push(new TubeGeometry(curve, 18, visualBarR, 6, false))
    }
    const mergedLongBars = mergeAndDispose(longBarGeos, rebarCaissonLongMat)
    if (mergedLongBars) grp.add(mergedLongBars)

    // Continuous variable-pitch #4 helical spiral extending through full grade-beam joint (clamped against <= 0 pitch!)
    const pitchTopM = Math.max(0.025, Number(c.spiralPitchTopIn ?? 3.0) * DEEP_IN_TO_M)
    const topZoneM = Math.max(0.3, Number(c.spiralTopZoneFt ?? 6.0) * DEEP_FT_TO_M)
    const pitchShaftM = Math.max(0.025, Number(c.spiralPitchShaftIn ?? 6.0) * DEEP_IN_TO_M)
    const spiralTopY = c.spiralExtendsThroughJoint !== false ? Math.max(topY + 0.12, minBarHookBendY) : topY + 0.12
    const spiralBotY = barBottomY + 0.05
    const spiralPts: Vector3[] = [new Vector3(cx + spiralR * 0.55, spiralTopY, cz + spiralR * 0.18)]
    let curY = spiralTopY
    let ang = 0
    const segsPerTurn = 14
    const maxPts = 2400
    while (curY > spiralBotY && spiralPts.length < maxPts) {
      const inHinge = spiralTopY - curY <= topZoneM + Math.max(0, spiralTopY - topY)
      const pitch = inHinge ? pitchTopM : pitchShaftM
      spiralPts.push(new Vector3(cx + Math.cos(ang) * spiralR, curY, cz + Math.sin(ang) * spiralR))
      ang += (Math.PI * 2) / segsPerTurn
      curY -= pitch / segsPerTurn
    }
    spiralPts.push(new Vector3(cx + Math.cos(ang) * spiralR * 0.52, spiralBotY, cz + Math.sin(ang) * spiralR * 0.52))
    const spiralCurve = new CatmullRomCurve3(spiralPts)
    const spiralSegments = Math.min(1250, Math.max(240, spiralPts.length))
    grp.add(new Mesh(new TubeGeometry(spiralCurve, spiralSegments, 0.0105, 5, false), rebarSpiralMat))

    options.onTagCaisson?.(
      grp,
      c,
      incidentBeams.map((ib) => ib.mark),
    )
    root.add(grp)
  }

  // 2. CONTINUOUS SEISMIC GRADE & TIE BEAMS + HORIZONTAL 90° WRAPS + PLUMB 135° STIRRUPS + PLUMB E.F. #5 DOWELS
  const worldUp = new Vector3(0, 1, 0)
  for (const gb of spec.gradeBeams ?? []) {
    const [sx, sy, sz] = gb.startXYZ
    const [ex, ey, ez] = gb.endXYZ
    const pStart = new Vector3(sx, sy, sz)
    const pEnd = new Vector3(ex, ey, ez)
    const dir = pEnd.clone().sub(pStart)
    const len = dir.length()
    if (len < 0.2) continue
    const uAxis = dir.clone().normalize()
    const wAxis =
      Math.hypot(uAxis.x, uAxis.z) < 1e-4
        ? new Vector3(1, 0, 0)
        : new Vector3().crossVectors(worldUp, uAxis).normalize()

    const widthM = Number(gb.widthIn ?? 24) * DEEP_IN_TO_M
    const depthM = Number(gb.depthIn ?? 24) * DEEP_IN_TO_M
    const earthCovM = Number(gb.earthCoverBottomSideIn ?? 3.0) * DEEP_IN_TO_M
    const topCovM = Number(gb.topCoverIn ?? 2.0) * DEEP_IN_TO_M
    const startCaisson = caissonById.get(gb.startCaissonId)
    const endCaisson = caissonById.get(gb.endCaissonId)
    const startShaftR = (Number(startCaisson?.diameterIn ?? 24) * DEEP_IN_TO_M) / 2
    const endShaftR = (Number(endCaisson?.diameterIn ?? 24) * DEEP_IN_TO_M) / 2

    const grp = new Group()
    grp.name = `grade_beam_${gb.mark}`

    // Vertical offsets stay dead-plumb along worldUp so stepped hillside beam soffits, concrete end caps & stirrups align w/ caissons & wall dowels
    const toWorld = (u: number, vFromTop: number, w: number) =>
      pStart.clone().addScaledVector(uAxis, u).addScaledVector(worldUp, vFromTop).addScaledVector(wAxis, w)

    // Build concrete beam prism with strictly right-handed basis (det = ||uAxis × vPrism|| > 0) so triangle winding & outward normals are never inverted and dead-vertical beams never collapse
    const vPrism = Math.hypot(uAxis.x, uAxis.z) < 1e-4 ? new Vector3(0, 0, 1) : worldUp
    const wPrism = new Vector3().crossVectors(uAxis, vPrism).normalize()
    const beamGeo = new BoxGeometry(len, depthM, widthM)
    const bPos = beamGeo.getAttribute('position')
    for (let vi = 0; vi < bPos.count; vi++) {
      const lx = bPos.getX(vi) // [-len/2, +len/2]
      const ly = bPos.getY(vi) // [-depthM/2, +depthM/2]
      const lz = bPos.getZ(vi) // [-widthM/2, +widthM/2]
      const wp = pStart
        .clone()
        .addScaledVector(uAxis, lx + len / 2)
        .addScaledVector(vPrism, ly - depthM / 2)
        .addScaledVector(wPrism, lz)
      bPos.setXYZ(vi, wp.x, wp.y, wp.z)
    }
    bPos.needsUpdate = true
    beamGeo.computeVertexNormals()
    beamGeo.computeBoundingSphere()
    grp.add(new Mesh(beamGeo, concreteGlassMat))

    const findHorizontalTurnDir = (caissonId: string, outU: Vector3): Vector3 | null => {
      const inc = beamsByCaisson.get(caissonId) ?? []
      const uXZLen = Math.hypot(outU.x, outU.z)
      if (uXZLen < 1e-4) return null
      const ux = outU.x / uXZLen
      const uz = outU.z / uXZLen
      let best: IncidentBeamInfo | null = null
      let bestScore = -1
      for (const ib of inc) {
        if (ib.beamId === gb.id) continue
        const cross = Math.abs(ux * ib.dirXZ[1] - uz * ib.dirXZ[0])
        if (cross < 0.35) continue
        const levelBonus = Math.abs(ib.otherTopY - ib.topYAtCaisson) < 0.15 ? 1.0 : 0.25
        const score = cross * levelBonus
        if (score > bestScore) {
          bestScore = score
          best = ib
        }
      }
      if (!best) return null
      return new Vector3(best.dirXZ[0], 0, best.dirXZ[1]).normalize()
    }
    const startTurnVec = findHorizontalTurnDir(gb.startCaissonId, uAxis)
    const endTurnVec = findHorizontalTurnDir(gb.endCaissonId, uAxis.clone().negate())

    const innerHalfW = Math.max(0.08, widthM / 2 - earthCovM - 0.022)
    const topBarV = -(topCovM + 0.025)
    const botBarV = -(depthM - earthCovM - 0.025)
    const cornerLapM = Math.min(len * 0.42, Number(gb.cornerLapLengthIn ?? 42) * DEEP_IN_TO_M)
    const vertHookDropM = Math.min(depthM * 0.58, 0.36)
    const beamLongGeos: BufferGeometry[] = []

    for (let layerIdx = 0; layerIdx < 2; layerIdx++) {
      const isTop = layerIdx === 0
      const vPos = isTop ? topBarV : botBarV
      const nBars = Math.max(
        1,
        Math.min(12, Math.round(isTop ? Number(gb.topBarCount ?? 3) : Number(gb.bottomBarCount ?? gb.topBarCount ?? 3))),
      )
      const layerBarDiaM = barDiameterIn(isTop ? gb.topBarSize : (gb.bottomBarSize ?? gb.topBarSize)) * DEEP_IN_TO_M
      const visualLongR = Math.max(0.015, layerBarDiaM * 0.72)
      const vertHookDir = isTop ? -1 : 1
      for (let bi = 0; bi < nBars; bi++) {
        const frac = nBars <= 1 ? 0 : (bi / (nBars - 1)) * 2 - 1
        const wOff = frac * innerHalfW
        const pStartJoint = toWorld(0, vPos, wOff)
        const pEndJoint = toWorld(len, vPos, wOff)
        const pts: Vector3[] = []
        if (startTurnVec && !gb.isSteppedHillsideTie) {
          pts.push(pStartJoint.clone().addScaledVector(startTurnVec, cornerLapM))
          pts.push(pStartJoint.clone().addScaledVector(startTurnVec, 0.14))
        } else {
          pts.push(toWorld(-0.08, vPos + vertHookDir * vertHookDropM, wOff))
          pts.push(toWorld(-0.08, vPos + vertHookDir * 0.08, wOff))
        }
        pts.push(pStartJoint, pEndJoint)
        if (endTurnVec && !gb.isSteppedHillsideTie) {
          pts.push(pEndJoint.clone().addScaledVector(endTurnVec, 0.14))
          pts.push(pEndJoint.clone().addScaledVector(endTurnVec, cornerLapM))
        } else {
          pts.push(toWorld(len + 0.08, vPos + vertHookDir * 0.08, wOff))
          pts.push(toWorld(len + 0.08, vPos + vertHookDir * vertHookDropM, wOff))
        }
        const barCurve = new CatmullRomCurve3(pts, false, 'catmullrom', 0.08)
        beamLongGeos.push(new TubeGeometry(barCurve, 18, visualLongR, 5, false))
      }
    }
    const mergedBeamLong = mergeAndDispose(beamLongGeos, rebarBeamLongMat)
    if (mergedBeamLong) grp.add(mergedBeamLong)

    // Closed Rectangular #4 Seismic Stirrups w/ 135° Inward Hooks (ACI 318 §18.6.4.4: 1st hoop <= 2" from caisson face)
    const twoHm = 2 * depthM
    const hingeStepM = Math.max(0.05, Number(gb.stirrupSpacingHingeIn ?? 6) * DEEP_IN_TO_M)
    const midStepM = Math.max(0.05, Number(gb.stirrupSpacingMidIn ?? 10) * DEEP_IN_TO_M)
    const stHalfW = innerHalfW + 0.018
    const stTopV = topBarV + 0.018
    const stBotV = botBarV - 0.018
    const hook135M = Math.max(0.085, Number(gb.stirrupHookExtIn ?? 3.0) * DEEP_IN_TO_M)

    const uStart = Math.min(len * 0.45, startShaftR + 0.05)
    const uEnd = Math.max(uStart + 0.05, len - endShaftR - 0.05)
    const stirrupU: number[] = []
    let u = uStart
    while (u < uEnd - 0.02 && stirrupU.length < 250) {
      stirrupU.push(u)
      const nearStart = u - uStart <= twoHm
      const nearEnd = uEnd - u <= twoHm
      const farHingeStart = uEnd - twoHm
      const step = nearStart || nearEnd ? hingeStepM : Math.min(midStepM, Math.max(hingeStepM, farHingeStart - u))
      u += Math.max(0.05, step)
    }
    stirrupU.push(uEnd)

    const stirrupGeos: BufferGeometry[] = []
    for (let si = 0; si < stirrupU.length; si++) {
      const su = stirrupU[si]!
      const flip = si % 2 === 0 ? 1 : -1
      const cornerW = flip * stHalfW
      const inW = -flip * hook135M * 0.72
      const inV = -hook135M * 0.72
      const sPts = [
        toWorld(su, stTopV + inV, cornerW + inW),
        toWorld(su, stTopV, cornerW),
        toWorld(su, stTopV, -cornerW),
        toWorld(su, stBotV, -cornerW),
        toWorld(su, stBotV, cornerW),
        toWorld(su, stTopV, cornerW),
        toWorld(su + 0.016, stTopV + inV, cornerW + inW),
      ]
      const sCurve = new CatmullRomCurve3(sPts, false, 'catmullrom', 0.04)
      stirrupGeos.push(new TubeGeometry(sCurve, 12, 0.0095, 4, false))
    }
    const mergedStirrups = mergeAndDispose(stirrupGeos, rebarStirrupMat)
    if (mergedStirrups) grp.add(mergedStirrups)

    // #5 L-Shaped Retaining/Stem-Wall Starter Dowels (Paired Double-Curtain E.F. on Earth-Retaining Walls, Strictly Plumb!)
    if (gb.supportsConcreteWall && Number(gb.wallStarterDowelSpacingIn) > 0) {
      const curtains = Number(gb.wallStarterCurtains ?? (gb.isEarthRetainingWall ? 2 : 1))
      const dStepM = Math.max(0.05, Number(gb.wallStarterDowelSpacingIn) * DEEP_IN_TO_M)
      const dLapM = Number(gb.wallStarterLapIntoWallIn ?? 30) * DEEP_IN_TO_M
      const dHookM = 7.5 * DEEP_IN_TO_M
      const faceSigns = curtains >= 2 ? [-1, 1] : [0]
      const curtainOffM = Math.min(0.11, stHalfW * 0.48)
      const dowelGeos: BufferGeometry[] = []

      for (let du = uStart, di = 0; du <= uEnd && di < 250; du += dStepM, di++) {
        for (const faceSign of faceSigns) {
          const hookDirSign = faceSign !== 0 ? faceSign : di % 2 === 0 ? 1 : -1
          const baseW = faceSign * curtainOffM
          const pBotHookStart = toWorld(du, botBarV - 0.012, baseW - hookDirSign * dHookM)
          const pBotCorner = toWorld(du, botBarV - 0.012, baseW)
          const pBeamTopExit = toWorld(du, 0, baseW)
          const pWallLapTop = pBeamTopExit.clone().addScaledVector(worldUp, dLapM)
          const dPts = [pBotHookStart, pBotCorner, pBotCorner.clone().addScaledVector(worldUp, 0.08), pBeamTopExit, pWallLapTop]
          const dCurve = new CatmullRomCurve3(dPts, false, 'catmullrom', 0.06)
          dowelGeos.push(new TubeGeometry(dCurve, 8, 0.011, 4, false))
        }
      }
      const mergedDowels = mergeAndDispose(dowelGeos, rebarDowelMat)
      if (mergedDowels) grp.add(mergedDowels)
    }

    options.onTagGradeBeam?.(grp, gb, len)
    root.add(grp)
  }

  return root
}
