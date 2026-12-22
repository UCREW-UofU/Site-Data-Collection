import { isAndroid } from '@/lib/download'
export const SCHEMA_VERSION = 2

/** A site visit / assessment. */
/** Picks which default systems a site starts with. */
export type FacilityType = 'commercial' | 'industrial'

export interface Site {
  id: string
  /** Human short code, e.g. "UU-2026-ChemBldg" (grant prefix + year + name). */
  code: string
  name: string
  address: string
  notes: string
  assessmentDate: string | null // ISO date (yyyy-mm-dd)
  /** Commercial vs industrial. Missing on older sites (treated as commercial). */
  facilityType?: FacilityType
  /** ISO time of the last successful export of this site's bundle. */
  lastExportedAt?: string
  /** One entry per export part (see lib/exportParts). */
  exports?: ExportRecord[]
  createdBy: string
  createdAt: string
  schemaVersion: number
}

/** One exported ZIP. Its photos can be cleared from the phone afterwards. */
export interface ExportRecord {
  part: number
  filename: string
  exportedAt: string
  photoIds: string[]
  photoCount: number
  observationCount: number
  bytes: number
  /** Shared, or the student said they uploaded it. */
  confirmed: boolean
  /** Set once the full-size photos were removed from this phone. */
  clearedAt?: string
}

/** A high-level equipment category — Cooling, Heating, Airside, … or a custom
 *  one a lead adds ("Smeltery"). Equipment is not modelled; it lives in the
 *  Observation name. */
export interface System {
  id: string
  siteId: string
  name: string
  /** normalizeSystemName(name) — indexed for lookup + uniqueness. */
  normalizedName: string
  /** Stable key for the built-in defaults ("cooling"); '' for custom systems. */
  defaultKey: string
  /** Whether the lead has this system switched on for the visit. */
  active: boolean
  origin: 'default' | 'lead' | 'field'
  /** Display order on the board. */
  order: number
  createdBy: string
  createdAt: string
}

/** One thing a field user documented: a name, a note, and one or more photos,
 *  all under a single system. This is the unit that gets grouped at export. */
export interface Observation {
  id: string
  siteId: string
  systemId: string
  /** Denormalised so exports/merge don't need the systems table. */
  systemName: string
  /** Required — e.g. "Chiller 1", "CHW Pump 2". */
  name: string
  /** Optional equipment location, shared by all photos in this observation.
   * Older records and bundles may omit it. */
  location?: string
  note: string
  capturedBy: string
  /** Optional structured manual nameplate; older observations omit it. */
  nameplate?: import('@/lib/equipment').Nameplate
  deviceId: string
  createdAt: string
  updatedAt: string
}

export interface Photo {
  id: string
  observationId: string
  /** Denormalised for site-wide queries. */
  siteId: string
  systemId: string
  /** Working-copy JPEG (downscaled). null once exported and cleared; the thumb stays. */
  image: Blob | null
  /** Full-res original, only when the user opts to keep it. */
  original: Blob | null
  /** Small JPEG, or null if the source could not be decoded. */
  thumb: Blob | null
  width: number
  height: number
  /** false when the browser could not decode the capture (HEIC edge cases). */
  decoded: boolean
  capturedAt: string // ISO; from EXIF when available, else save time
  gps: { lat: number; lng: number } | null
  /** Order within the observation; 0 = cover. */
  order: number
  createdAt: string
}

export interface AppSettings {
  id: 'app'
  personName: string
  deviceId: string
  deviceLabel: string
  activeSiteId: string | null
  keepOriginals: boolean
  /** Also save camera photos to the phone itself (see lib/photoBackup). */
  backupPhotos: boolean
  imageMaxEdge: number
  jpegQuality: number
}

export const DEFAULT_SETTINGS: Omit<AppSettings, 'deviceId'> = {
  id: 'app',
  personName: '',
  deviceLabel: '',
  activeSiteId: null,
  keepOriginals: false,
  // Android only: silent there, and an installed Android app still shares Chrome's storage, so
  // clearing Chrome's data would wipe it. On iPhone it costs a tap per save; opt in from Profile.
  backupPhotos: isAndroid(),
  imageMaxEdge: 2400,
  jpegQuality: 0.8,
}
