import { uuid } from '@/lib/id'
import { defaultSystemsFor, normalizeSystemName } from '@/lib/systems'
import { db, getSettings } from './db'
import type { ExportRecord, FacilityType, Observation, Photo, Site, System } from './types'
import { SCHEMA_VERSION } from './types'
import { openExport, upsertExport } from '@/lib/exportParts'
import { computeExportStatus, type SiteExportInfo } from '@/lib/exportStatus'

const now = () => new Date().toISOString()
const who = async () => {
  const s = await getSettings()
  return s.personName || s.deviceLabel
}

/* ------------------------------- sites -------------------------------- */

export async function createSite(input: {
  code: string
  name: string
  address?: string
  notes?: string
  assessmentDate?: string | null
  facilityType?: FacilityType
}): Promise<Site> {
  const site: Site = {
    id: uuid(),
    code: input.code.trim(),
    name: input.name.trim(),
    address: input.address?.trim() ?? '',
    notes: input.notes?.trim() ?? '',
    assessmentDate: input.assessmentDate ?? null,
    facilityType: input.facilityType ?? 'commercial',
    createdBy: await who(),
    createdAt: now(),
    schemaVersion: SCHEMA_VERSION,
  }
  await db.sites.add(site)
  await ensureDefaultSystems(site.id)
  return site
}

export async function updateSite(id: string, patch: Partial<Site>): Promise<void> {
  await db.sites.update(id, patch)
}

export async function deleteSite(id: string): Promise<void> {
  await db.transaction('rw', db.sites, db.systems, db.observations, db.photos, async () => {
    await db.photos.where('siteId').equals(id).delete()
    await db.observations.where('siteId').equals(id).delete()
    await db.systems.where('siteId').equals(id).delete()
    await db.sites.delete(id)
  })
}

export const listSites = () => db.sites.orderBy('createdAt').reverse().toArray()
export const getSite = (id: string) => db.sites.get(id)

/* ------------------------------ systems ------------------------------- */

/** Add any default systems this site's facility type is missing. Idempotent —
 *  safe to call on every open of the setup screen. A site with no facility type
 *  is treated as commercial. */
export async function ensureDefaultSystems(siteId: string): Promise<void> {
  const createdBy = await who()
  await db.transaction('rw', db.sites, db.systems, async () => {
    const site = await db.sites.get(siteId)
    const list = defaultSystemsFor(site?.facilityType)
    const existing = await db.systems.where('siteId').equals(siteId).toArray()
    const haveKeys = new Set(existing.map((s) => s.defaultKey).filter(Boolean))
    let order = existing.length
    for (const d of list) {
      if (haveKeys.has(d.key)) continue
      await db.systems.add({
        id: uuid(),
        siteId,
        name: d.name,
        normalizedName: normalizeSystemName(d.name),
        defaultKey: d.key,
        active: true,
        origin: 'default',
        order: order++,
        createdBy,
        createdAt: now(),
      })
    }
  })
}

export async function createSystem(input: {
  siteId: string
  name: string
  origin?: System['origin']
  active?: boolean
}): Promise<System> {
  const count = await db.systems.where('siteId').equals(input.siteId).count()
  const sys: System = {
    id: uuid(),
    siteId: input.siteId,
    name: input.name.trim(),
    normalizedName: normalizeSystemName(input.name),
    defaultKey: '',
    active: input.active ?? true,
    origin: input.origin ?? 'lead',
    order: count,
    createdBy: await who(),
    createdAt: now(),
  }
  await db.systems.add(sys)
  return sys
}

export async function updateSystem(id: string, patch: Partial<System>): Promise<void> {
  const next = { ...patch }
  if (typeof patch.name === 'string') next.normalizedName = normalizeSystemName(patch.name)
  await db.systems.update(id, next)
}

export const setSystemActive = (id: string, active: boolean) =>
  db.systems.update(id, { active })

/** Delete a system and everything under it. */
export async function deleteSystem(id: string): Promise<void> {
  await db.transaction('rw', db.systems, db.observations, db.photos, async () => {
    const obs = await db.observations.where('systemId').equals(id).toArray()
    for (const o of obs) await db.photos.where('observationId').equals(o.id).delete()
    await db.observations.where('systemId').equals(id).delete()
    await db.systems.delete(id)
  })
}

export const getSystem = (id: string) => db.systems.get(id)

export const listSystems = (siteId: string) =>
  db.systems.where('siteId').equals(siteId).sortBy('order')

export async function listActiveSystems(siteId: string): Promise<System[]> {
  return (await listSystems(siteId)).filter((s) => s.active)
}

export async function findSystemByName(
  siteId: string,
  name: string,
): Promise<System | undefined> {
  return db.systems.get({ siteId, normalizedName: normalizeSystemName(name) })
}

/* ---------------------------- observations ---------------------------- */

export async function createObservation(input: {
  siteId: string
  systemId: string
  name: string
  location?: string
  note?: string
  nameplate?: Observation['nameplate']
}): Promise<Observation> {
  const s = await getSettings()
  const system = await db.systems.get(input.systemId)
  const obs: Observation = {
    id: uuid(),
    siteId: input.siteId,
    systemId: input.systemId,
    systemName: system?.name ?? '',
    name: input.name.trim(),
    location: input.location?.trim() ?? '',
    note: input.note?.trim() ?? '',
    nameplate: input.nameplate,
    capturedBy: s.personName || s.deviceLabel,
    deviceId: s.deviceId,
    createdAt: now(),
    updatedAt: now(),
  }
  await db.observations.add(obs)
  return obs
}

export async function updateObservation(
  id: string,
  patch: Partial<Pick<Observation, 'name' | 'location' | 'note' | 'systemId' | 'nameplate'>>,
): Promise<void> {
  const next: Partial<Observation> = { ...patch, updatedAt: now() }
  if (typeof patch.location === 'string') next.location = patch.location.trim()
  if (patch.systemId) {
    const system = await db.systems.get(patch.systemId)
    next.systemName = system?.name ?? ''
    await db.photos.where('observationId').equals(id).modify({ systemId: patch.systemId })
  }
  await db.observations.update(id, next)
}

export async function deleteObservation(id: string): Promise<void> {
  await db.transaction('rw', db.observations, db.photos, async () => {
    await db.photos.where('observationId').equals(id).delete()
    await db.observations.delete(id)
  })
}

export const getObservation = (id: string) => db.observations.get(id)

export const listObservations = (siteId: string) =>
  db.observations.where('siteId').equals(siteId).reverse().sortBy('updatedAt')

export const listObservationsBySystem = (siteId: string, systemId: string) =>
  db.observations.where({ siteId, systemId }).reverse().sortBy('updatedAt')

export async function countBySystem(
  siteId: string,
): Promise<Map<string, { observations: number; photos: number }>> {
  const map = new Map<string, { observations: number; photos: number }>()
  const bump = (id: string, k: 'observations' | 'photos') => {
    const cur = map.get(id) ?? { observations: 0, photos: 0 }
    cur[k]++
    map.set(id, cur)
  }
  await db.observations.where('siteId').equals(siteId).each((o) => bump(o.systemId, 'observations'))
  await db.photos.where('siteId').equals(siteId).each((p) => bump(p.systemId, 'photos'))
  return map
}

/* ------------------------------- photos ------------------------------- */

export async function addPhoto(input: {
  observationId: string
  siteId: string
  systemId: string
  image: Blob
  thumb?: Blob | null
  original?: Blob | null
  width?: number
  height?: number
  decoded?: boolean
  capturedAt?: string | null
  gps?: { lat: number; lng: number } | null
}): Promise<Photo> {
  const order = await db.photos.where('observationId').equals(input.observationId).count()
  const photo: Photo = {
    id: uuid(),
    observationId: input.observationId,
    siteId: input.siteId,
    systemId: input.systemId,
    image: input.image,
    original: input.original ?? null,
    thumb: input.thumb ?? null,
    width: input.width ?? 0,
    height: input.height ?? 0,
    decoded: input.decoded ?? true,
    capturedAt: input.capturedAt ?? now(),
    gps: input.gps ?? null,
    order,
    createdAt: now(),
  }
  await db.photos.add(photo)
  await db.observations.update(input.observationId, { updatedAt: now() })
  return photo
}

export async function deletePhoto(id: string): Promise<void> {
  await db.photos.delete(id)
}

export const getPhoto = (id: string) => db.photos.get(id)

export const listObservationPhotos = (observationId: string) =>
  db.photos.where('observationId').equals(observationId).sortBy('order')

export const listSitePhotos = (siteId: string) =>
  db.photos.where('siteId').equals(siteId).sortBy('capturedAt')

/* --------------------------- export status ---------------------------- */

/** Per-site export status for the assessments list (see lib/exportStatus). */
export async function siteExportStatus(): Promise<Map<string, SiteExportInfo>> {
  const [sites, observations] = await Promise.all([db.sites.toArray(), db.observations.toArray()])
  return computeExportStatus(sites, observations)
}

/* ------------------------- export parts + clearing -------------------- */

/** Remember an export. Only a confirmed one counts as "exported". */
export async function recordExport(siteId: string, rec: ExportRecord): Promise<void> {
  await db.transaction('rw', db.sites, async () => {
    const site = await db.sites.get(siteId)
    if (!site) return
    await db.sites.update(siteId, {
      exports: upsertExport(site.exports, rec),
      // The time the ZIP was built, so edits made after that still count as changes.
      ...(rec.confirmed ? { lastExportedAt: rec.exportedAt } : {}),
    })
  })
}

/** Remove the full-size photos that went out in this export. Observations, notes, photo counts
 *  and thumbnails stay. Photos taken since that ZIP was built are not touched. */
export async function clearExportedPhotos(siteId: string, part: number): Promise<number> {
  return db.transaction('rw', db.sites, db.photos, async () => {
    const site = await db.sites.get(siteId)
    const rec = site?.exports?.find((e) => e.part === part)
    if (!site || !rec?.confirmed || rec.clearedAt) return 0
    let cleared = 0
    for (const id of rec.photoIds) cleared += await db.photos.update(id, { image: null, original: null })
    await db.sites.update(siteId, { exports: upsertExport(site.exports, { ...rec, clearedAt: now() }) })
    return cleared
  })
}

export interface SiteUsage {
  id: string
  name: string
  date: string
  bytes: number
  photos: number
  /** The confirmed export holding every full photo still here; null = export first. */
  clearable: ExportRecord | null
}

/** Full-size photos held on this device, per assessment, oldest assessment first. */
export async function photoUsage(): Promise<{ bytes: number; photos: number; sites: SiteUsage[] }> {
  const perSite = new Map<string, { bytes: number; ids: string[] }>()
  await db.photos.each((p) => {
    if (!p.image) return
    const u = perSite.get(p.siteId) ?? { bytes: 0, ids: [] }
    u.bytes += p.image.size + (p.original?.size ?? 0)
    u.ids.push(p.id)
    perSite.set(p.siteId, u)
  })
  const sites: SiteUsage[] = []
  for (const site of await db.sites.toArray()) {
    const u = perSite.get(site.id)
    if (!u) continue
    const rec = openExport(site)
    const sent = new Set(rec?.confirmed ? rec.photoIds : [])
    sites.push({
      id: site.id,
      name: site.name || site.code || 'Untitled site',
      date: site.assessmentDate ?? site.createdAt,
      bytes: u.bytes,
      photos: u.ids.length,
      clearable: rec && u.ids.every((id) => sent.has(id)) ? rec : null,
    })
  }
  sites.sort((a, b) => a.date.localeCompare(b.date))
  return {
    bytes: sites.reduce((n, x) => n + x.bytes, 0),
    photos: sites.reduce((n, x) => n + x.photos, 0),
    sites,
  }
}
