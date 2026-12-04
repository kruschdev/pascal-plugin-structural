import { describe, expect, test } from 'bun:test'
import { generateStructuralBom, toStructuralPascalBom } from '../irc/pricing'

describe('pascal-plugin-structural BOM adapter regressions', () => {
  test('beam & column aggregation preserves distinct unit prices on shared labels and disambiguates SKUs', () => {
    const bom = generateStructuralBom({
      b1: {
        id: 'b1',
        type: 'structural:beam',
        designation: 'Ridge Beam',
        beamType: 'lvl',
        widthIn: 3.5,
        depthIn: 9.25,
        lengthM: 3.048,
      },
      b2: {
        id: 'b2',
        type: 'structural:beam',
        designation: 'Ridge Beam',
        beamType: 'steel-w',
        widthIn: 6.5,
        depthIn: 12,
        lengthM: 3.048,
      },
      b3: {
        id: 'b3',
        type: 'structural:beam',
        designation: 'Garage Header',
        beamType: 'lvl',
        widthIn: 3.5,
        depthIn: 9.25,
        lengthM: 3.048,
      },
      b4: {
        id: 'b4',
        type: 'structural:beam',
        designation: 'Patio Header',
        beamType: 'lvl',
        widthIn: 3.5,
        depthIn: 9.25,
        lengthM: 3.048,
      },
      b5: {
        id: 'b5',
        type: 'structural:beam',
        designation: '3-PLY 1.75X11.875 LVL NORTH RIDGE',
        beamType: 'lvl',
        widthIn: 3.5,
        depthIn: 9.25,
        lengthM: 3.048,
      },
      b6: {
        id: 'b6',
        type: 'structural:beam',
        designation: '3-PLY 1.75X11.875 LVL SOUTH RIDGE',
        beamType: 'lvl',
        widthIn: 3.5,
        depthIn: 9.25,
        lengthM: 3.048,
      },
    })

    const beamItems = bom.items.filter((i) => i.category === 'Engineered Wood & Steel Beams')
    expect(beamItems.length).toBe(6)
    // Shared label "Ridge Beam" kept separate with different unit costs
    const ridgeBeams = beamItems.filter((i) => i.description === 'Ridge Beam')
    expect(ridgeBeams.length).toBe(2)
    expect(ridgeBeams[0]?.unitCostUsd).not.toBe(ridgeBeams[1]?.unitCostUsd)
    // Distinct labels sharing same resolved catalog entry (including long shared prefixes) have distinct SKUs
    const headerSkus = beamItems
      .filter((i) => i.description === 'Garage Header' || i.description === 'Patio Header')
      .map((i) => i.sku)
    expect(new Set(headerSkus).size).toBe(2)
    const longSkus = beamItems
      .filter((i) => i.description.includes('NORTH RIDGE') || i.description.includes('SOUTH RIDGE'))
      .map((i) => i.sku)
    expect(new Set(longSkus).size).toBe(2)
  })

  test('classifies wood vs steel HSS columns and neutralizes pipe formula cells in CSV', () => {
    const bom = generateStructuralBom({
      cWood: {
        id: 'cWood',
        type: 'structural:column',
        designation: '6x6 DF Post',
        columnType: 'wood-post',
        widthIn: 5.5,
        depthIn: 5.5,
        heightM: 2.7432,
      },
      cSteel: {
        id: 'cSteel',
        type: 'structural:column',
        designation: 'HSS4x4x1/4 Steel Column',
        columnType: 'steel-hss',
        widthIn: 4,
        depthIn: 4,
        heightM: 2.7432,
      },
      bPipe: {
        id: 'bPipe',
        type: 'structural:beam',
        designation: '|cmd',
        beamType: 'lvl',
        widthIn: 3.5,
        depthIn: 9.25,
        lengthM: 3.048,
      },
    })

    const frag = toStructuralPascalBom(bom)
    const woodCol = frag.lines.find((l) => l.identity.name.includes('6x6 DF Post'))
    const steelCol = frag.lines.find((l) => l.identity.name.includes('HSS4x4'))
    expect(woodCol?.classification.csiMasterFormat).toBe('06 11 00')
    expect(steelCol?.classification.csiMasterFormat).toBe('05 12 00')
    expect(bom.csv).toContain(`"'|cmd"`)
  })
})
