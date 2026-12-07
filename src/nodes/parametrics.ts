/**
 * Auto-derived Pascal Inspector Parametrics for all 5 `structural:*` node kinds.
 */

import type { ParametricDescriptor } from '@pascal-app/core'
import { resolveBeamCatalogEntry, resolveColumnCatalogEntry } from '../irc/sizing'
import { CONNECTOR_CATALOG, FIRESTOP_RULES, getConnectorBySku } from '../irc/tables'
import {
  AssemblyKindEnum,
  FloorSystemEnum,
  FoundationSystemEnum,
  LumberSpeciesEnum,
  RoofSystemEnum,
  type StructuralAssemblyNode,
  StudSizeEnum,
} from './assembly'
import { BeamMaterialFamilyEnum, BeamRoleEnum, type StructuralBeamNode } from './beam'
import { ColumnTypeEnum, type StructuralColumnNode } from './column'
import { ConnectorCategoryEnum, type StructuralConnectorNode } from './connector'
import { FirestopKindEnum, FirestopMaterialEnum, type StructuralFirestopNode } from './firestop'

export const structuralAssemblyParametrics: ParametricDescriptor<StructuralAssemblyNode> = {
  groups: [
    {
      label: 'Framing System & Species',
      fields: [
        { key: 'assemblyKind', kind: 'enum', options: [...AssemblyKindEnum.options] },
        { key: 'species', kind: 'enum', options: [...LumberSpeciesEnum.options] },
        { key: 'studSize', kind: 'enum', options: [...StudSizeEnum.options], display: 'segmented' },
        { key: 'studSpacingIn', kind: 'number', label: 'Stud Spacing (OC)', unit: 'in', min: 12, max: 24, step: 4 },
        { key: 'floorSystem', kind: 'enum', options: [...FloorSystemEnum.options] },
        { key: 'foundationSystem', kind: 'enum', label: 'Foundation System', options: [...FoundationSystemEnum.options] },
        { key: 'roofSystem', kind: 'enum', options: [...RoofSystemEnum.options] },
      ],
    },
    {
      label: 'Dimensions & X-Ray',
      fields: [
        { key: 'joistDepthIn', kind: 'number', unit: 'in', min: 3.5, max: 24, step: 0.125 },
        { key: 'wallHeightM', kind: 'number', unit: 'm', min: 1.5, max: 8, step: 0.05 },
        { key: 'xrayOpacity', kind: 'number', min: 0, max: 1, step: 0.05 },
      ],
    },
  ],
  derive: (next, patch, previous) => {
    const derived: Partial<StructuralAssemblyNode> = {}
    if (patch.studSpacingIn !== undefined) {
      const val = next.studSpacingIn
      let snapped: 12 | 16 | 24
      if (val === 12 || val === 16 || val === 24) {
        snapped = val
      } else if (previous?.studSpacingIn !== undefined && val > previous.studSpacingIn) {
        snapped = val > 16 ? 24 : val > 12 ? 16 : 12
      } else if (previous?.studSpacingIn !== undefined && val < previous.studSpacingIn) {
        snapped = val < 16 ? 12 : val < 24 ? 16 : 24
      } else {
        snapped = val <= 14 ? 12 : val <= 20 ? 16 : 24
      }
      if (snapped !== val) derived.studSpacingIn = snapped
    }
    if (patch.floorSystem !== undefined && patch.joistDepthIn === undefined) {
      if (next.floorSystem === 'slab-on-grade') {
        derived.joistDepthIn = 4
      } else if (next.joistDepthIn < 5.5) {
        derived.joistDepthIn = next.floorSystem === 'dimensional' ? 9.25 : 11.875
      }
    }
    if (patch.species !== undefined) {
      derived.designParams = { ...next.designParams, species: next.species }
    }
    return derived
  },
}

export const structuralBeamParametrics: ParametricDescriptor<StructuralBeamNode> = {
  groups: [
    {
      label: 'Beam / Header Specification',
      fields: [
        { key: 'role', kind: 'enum', options: [...BeamRoleEnum.options] },
        { key: 'beamType', kind: 'enum', options: [...BeamMaterialFamilyEnum.options] },
        { key: 'species', kind: 'enum', options: [...LumberSpeciesEnum.options] },
        { key: 'mountStyle', kind: 'enum', options: ['flush', 'dropped'], display: 'segmented' },
        { key: 'elevationY', kind: 'number', label: 'Centerline Elev Y', unit: 'm', min: -4, max: 12, step: 0.05 },
        { key: 'plyCount', kind: 'number', min: 1, max: 4, step: 1 },
        { key: 'widthIn', kind: 'number', unit: 'in', min: 1.5, max: 16, step: 0.25 },
        { key: 'depthIn', kind: 'number', unit: 'in', min: 3.5, max: 28, step: 0.125 },
      ],
    },
    {
      label: 'Loads & Bearing (IRC R502.6 / R602.7)',
      fields: [
        { key: 'tributaryWidthFt', kind: 'number', unit: 'ft', min: 1, max: 60, step: 1 },
        { key: 'liveLoadPsf', kind: 'number', unit: 'psf', min: 10, max: 150, step: 5 },
        { key: 'deadLoadPsf', kind: 'number', unit: 'psf', min: 5, max: 50, step: 2 },
        { key: 'snowLoadPsf', kind: 'number', unit: 'psf', min: 0, max: 200, step: 5 },
        { key: 'bearingLengthIn', kind: 'number', unit: 'in', min: 1.5, max: 36, step: 0.5 },
        { key: 'jackStudsEachEnd', kind: 'number', min: 1, max: 4, step: 1 },
      ],
    },
  ],
  derive: (next, patch) => {
    if (
      patch.beamType !== undefined ||
      patch.widthIn !== undefined ||
      patch.depthIn !== undefined ||
      patch.plyCount !== undefined
    ) {
      const entry = resolveBeamCatalogEntry({
        family: next.beamType,
        widthIn: next.widthIn,
        depthIn: next.depthIn,
        plyCount: next.plyCount,
      })
      if (entry.designation !== next.designation) {
        return { designation: entry.designation }
      }
    }
    return {}
  },
}

export const structuralColumnParametrics: ParametricDescriptor<StructuralColumnNode> = {
  groups: [
    {
      label: 'Column & Axial Load',
      fields: [
        { key: 'columnType', kind: 'enum', options: [...ColumnTypeEnum.options] },
        { key: 'widthIn', kind: 'number', unit: 'in', min: 3, max: 12, step: 0.25 },
        { key: 'depthIn', kind: 'number', unit: 'in', min: 3, max: 12, step: 0.25 },
        { key: 'heightM', kind: 'number', unit: 'm', min: 0.4, max: 12, step: 0.05 },
        { key: 'axialLoadLbs', kind: 'number', unit: 'lbs', min: 0, max: 200000, step: 500 },
        { key: 'hasSquashBlocks', kind: 'boolean', label: 'TJI Squash Blocks Installed (R502.1.2)' },
      ],
    },
    {
      label: 'Spread / Pad Footing (IRC R403.1)',
      fields: [
        { key: 'footingWidthIn', kind: 'number', unit: 'in', min: 0, max: 96, step: 6 },
        { key: 'footingDepthIn', kind: 'number', unit: 'in', min: 0, max: 48, step: 2 },
      ],
    },
  ],
  derive: (next, patch) => {
    if (patch.columnType !== undefined || patch.widthIn !== undefined || patch.depthIn !== undefined) {
      const entry = resolveColumnCatalogEntry({
        columnType: next.columnType,
        widthIn: next.widthIn,
        depthIn: next.depthIn,
      })
      if (entry.designation !== next.designation) {
        return { designation: entry.designation }
      }
    }
    return {}
  },
}

export const structuralConnectorParametrics: ParametricDescriptor<StructuralConnectorNode> = {
  groups: [
    {
      label: 'Hardware & Capacity',
      fields: [
        { key: 'sku', kind: 'enum', label: 'Connector SKU', options: CONNECTOR_CATALOG.map((c) => c.sku) },
        { key: 'category', kind: 'enum', options: [...ConnectorCategoryEnum.options] },
        { key: 'quantity', kind: 'number', min: 1, max: 500, step: 1 },
        { key: 'upliftCapacityLbs', kind: 'number', unit: 'lbs', min: 0, max: 50000, step: 50 },
        { key: 'downloadCapacityLbs', kind: 'number', unit: 'lbs', min: 0, max: 50000, step: 50 },
        { key: 'lateralCapacityLbs', kind: 'number', unit: 'lbs', min: 0, max: 50000, step: 50 },
      ],
    },
  ],
  derive: (_next, patch) => {
    if (typeof patch.sku === 'string') {
      const cat = getConnectorBySku(patch.sku)
      if (cat) {
        return {
          category: cat.category,
          fastenerSpec: cat.fastenerSpec,
          upliftCapacityLbs: cat.upliftLbs,
          downloadCapacityLbs: cat.downloadLbs,
          lateralCapacityLbs: cat.lateralLbs,
        }
      }
    }
    return {}
  },
}

export const structuralFirestopParametrics: ParametricDescriptor<StructuralFirestopNode> = {
  groups: [
    {
      label: 'IRC R302.11 / R302.12 Firestop',
      fields: [
        { key: 'firestopKind', kind: 'enum', options: [...FirestopKindEnum.options] },
        { key: 'material', kind: 'enum', options: [...FirestopMaterialEnum.options] },
        { key: 'quantity', kind: 'number', min: 1, max: 500, step: 1 },
        { key: 'elevationY', kind: 'number', unit: 'm', min: -4, max: 12, step: 0.05 },
        { key: 'heightM', kind: 'number', unit: 'm', min: 0.03, max: 4, step: 0.05 },
        { key: 'thicknessM', kind: 'number', unit: 'm', min: 0.01, max: 1, step: 0.01 },
      ],
    },
  ],
  derive: (next, patch) => {
    if (
      patch.firestopKind !== undefined &&
      Object.prototype.hasOwnProperty.call(FIRESTOP_RULES, patch.firestopKind)
    ) {
      const rule = FIRESTOP_RULES[patch.firestopKind]
      const derived: Partial<StructuralFirestopNode> = { codeRef: rule.codeRef }
      if (!rule.approvedMaterials.includes(next.material)) {
        derived.material = rule.defaultMaterial
      }
      return derived
    }
    return {}
  },
}
