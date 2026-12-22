# Site Collect — working notes for Claude

Offline PWA for tagging equipment photos on energy-assessment site visits, so a
5-person team's photos come back sorted by system. See `README.md` for the
phase status, `DEPLOY.md` for GitHub Pages hosting, and
`C:\Users\cmccord\.claude\plans\i-would-like-to-unified-rossum.md` for the
original plan (some of it is now superseded — this file + README/DEPLOY are
the current source of truth).

## Shell setup on this machine

Node and Git were installed via winget but the app's PATH is stale. Every
PowerShell command needs this prefix or `node`/`npm`/`git` won't be found:

```powershell
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
```

(Restarting the Claude Code app once fixes this permanently.)

## Model (v2 — Dexie schema v2)

- **System** = a high-level category. Defaults depend on `Site.facilityType`
  (chosen when the site is created; missing = commercial):
  commercial = Airside, Waterside, Controls/BAS, Lighting, Compressed Air, Misc;
  industrial = Process Heating, Process Cooling, Compressed Air, Lighting, HVAC, Misc
  (`SYSTEMS_BY_FACILITY` in `src/lib/systems.ts`). Leads toggle each `active` and can
  add custom ones. Seeded by `repo.ensureDefaultSystems`. Dexie v3 (Dec 2026) cleared all
  pre-facility-type test data once; settings were kept.
- **Observation** = one documented thing: a required `name` + optional `location` + a `note` + one or
  more **Photos**, all under one system. This is the unit that groups at export.
- **Photo** = just image/thumb/original + exif + order. No per-photo metadata
  (kinds/descriptors/nameplate were removed — "simplest version" per the user).
- Screens: SystemsBoard → System → New/Detail Observation; Setup (toggles +
  custom + site info); Browse (system → observation). Camera fires on mount
  in NewObservation.

## No pre-visit shared setup (removed 2026-09-21)

There used to be a "Join a site" flow (scan a QR / open a setup file shared by
the lead so everyone's system list + site id matched before the visit). **This
was removed at the user's request** — `JoinScreen.tsx`, `ShareSetupSheet.tsx`,
`src/lib/setup.ts`, and `repo.importSetup` are all gone, along with the
`qrcode` and `@zxing/browser` dependencies.

Current model: every field user just creates their own local site (or the lead
does) — the default systems auto-seed identically for everyone regardless, so
no pre-sync is needed for the common case. Consequence to remember: the
lead names the assessment for real (Name + Site code) as a step in **MergeScreen**,
overriding whatever individual bundles were locally called.

## Consolidation

- **Group key is the normalized system name, then normalized observation name**
  and the trimmed, case-insensitive location — `src/lib/merge.ts` and
  `src/lib/systems.ts`. A missing or blank location never matches a known one.
  No fuzzy matching, no photo de-dup. Observations with the same name and location from different people
  merge into ONE folder with combined `— name: note` text.
- Client UUIDs everywhere (`src/lib/id.ts`).
- Bundle = ZIP (`src/lib/bundle.ts` v2, has `observations[]`). Merge is in-memory
  desktop-only (`src/lib/merge.ts` → `src/lib/xlsx.ts`).
- Export tree: `<SiteCode>/<System>/<Observation>/<System>__<Observation>__<seq>__<person>__<date>.jpg`
- `index.xlsx` (ExcelJS, not write-excel-file) has Summary and Equipment tabs (including a Location column) + one tab per
  system, each observation listed with its notes and photos **embedded inline**
  (downscaled ~1100px — see `downscaleBlob` in `src/lib/image.ts`).
- Lazy-loaded routes keep jszip / exceljs out of the capture path (MergeScreen
  and ExportScreen pull them in on demand).

## Email-to-lead (removed)

Dropped when hosting moved to GitHub Pages (no server functions). Export is the
ZIP share/download only. `leadEmail` and `personEmail` were removed from the
schema (old records may still carry them; they're ignored).

## Constraints that bite

- `tsconfig` has `verbatimModuleSyntax` + `erasableSyntaxOnly`: use `import type`,
  no TS `enum`s (use `as const` arrays + union types), no param properties.
- TS 6: no `baseUrl` (use `paths` with `./` prefixes).
- iOS: HEIC may not decode in-canvas (`processImage` keeps the original, skips
  thumbnail, sets `decoded: false`); storage can be evicted — we call
  `navigator.storage.persist()` and show a usage meter.
- I (Claude) never type/paste API keys or other credentials into any field,
  dashboard, or CLI prompt — even when the user provides the value directly and
  asks for it. Point them to the exact dashboard steps instead.

## Dev

`npm run dev` · `npm test` · `npm run typecheck` 
· `npm run build && npm run preview`. In dev, `window.sc` exposes `seed()`,
`wipe()`, `db`, `repo`, `bundle`, `merge`, `JSZip`, `ExcelJS`.


## Location update (2026-10-22; input removed from all entry screens 2026-12-17)

No screen lets users type a location any more (New and Detail forms both dropped it). The field stays in the
schema, display, grouping and Excel so older records keep working; edits never overwrite it.

`Observation.location?: string` is an optional, unindexed field. No IndexedDB
schema change or data reset is needed; older v2 records/bundles treat missing
location as blank. All photos inherit their observation location. Export bundles
already serialize full observations, including this field. Use the updated app
for merging so location participates in grouping. Located equipment includes
location in photo folders/filenames; colliding sanitized folder names receive
a suffix. Excel shows Location both in Equipment and on each system sheet.

## Navigation (Dec 2026)

`/` Landing (big "Go to assessments", small "Merge (leads)" corner button,
Profile icon top-right) → `/assessments` (sites, grouped "To export" / "Exported")
→ `/sites/:id/dashboard`. `/profile` holds the user's name and returns to the landing page on save
(`/settings` redirects there). The header U-CREW logo links to `/assessments`
from inside a site (`logoTo` prop; Profile, Merge and the list itself pass `/`). Export status = `Site.lastExportedAt` set after a successful
(non-cancelled) export; a site is "changed" if any observation's `updatedAt` is
newer. Never hard-code root-relative asset paths — use `import.meta.env.BASE_URL`
(the app is served under `/Site-Data-Collection/` on GitHub Pages).

## Photo capture & viewing (Dec 2026)

- `src/ui/AddPhotoControls.tsx` is the one place photos get added (New + Detail screens):
  **Take photo** → hidden `<input capture="environment">` = the phone's own camera app (default since
  Dec 17 2026: noticeably better quality than the in-app stream; one photo per launch);
  **Upload photo** → hidden `<input type=file multiple>` with **no `capture` attribute** (that's what
  makes phones offer the camera roll — adding `capture` forces the camera); small **Multi-shot
  camera** link → `MultiPhotoCamera` (in-app live camera, lower quality). Callers pass
  `onFile(file)`; it's called once per photo. Known risk: on low-memory Android phones the browser
  tab can be killed while the camera app is in front, losing an unsaved New-observation draft.
- `MultiPhotoCamera` has a `facing` state (`environment` default / `user`); changing it restarts the
  stream (old tracks stopped). Selfie preview is mirrored with CSS only; saved photos are never
  mirrored. Flip is hidden only on non-touch devices that report a single camera.
- `PhotoViewer` is pointer-event based (`touch-action: none`): pinch, one-finger pan, double-tap,
  wheel. All math is pure and unit-tested in `src/lib/zoom.ts`. Photo `<img>` carries `data-scale`
  for tests.
- Verified headless (CDP touch events + Chromium fake camera); real iPhone/Android pinch + flip
  still need a hands-on check.

## Export to OneDrive (Dec 2026)

- Destination name lives in `src/lib/exportTarget.ts` (`EXPORT_TARGET` = "UCREW → Assessment file");
  use it in all UI copy. The app does NOT upload anywhere — students move the ZIP into that
  OneDrive/SharePoint location themselves (no Graph/app registration).
- `ExportScreen` is two taps: **1. Prepare ZIP** (build ZIP, hold blob in state) then step 2 from a
  fresh tap. `navigator.share` needs transient user activation, so it can't run after a slow build.
- Step 2 splits on `canShareZip()` (`src/lib/download.ts`): iPhone/iPad → `shareFile` (share sheet;
  `'shared'` marks the site exported, `'cancelled'` doesn't, `'failed'` falls back to download).
  Android (UA sniff) → `downloadFile` + "Now upload it to OneDrive" steps + **I uploaded it** button
  that marks exported. Reason: Chromium `canShare()` says true for files but `share()` rejects `.zip`.
- Merge keeps only the LATEST export per `device.id|site.id|part` (`addBundles` in `src/lib/merge.ts`);
  re-exports used to duplicate photos. Older/same-time files are skipped with a message.
- "Export to lead" was renamed "Export bundle" everywhere.
- Export ZIP is named `<first name> - <site name>.zip` (`exportZipName` in `src/lib/filenames.ts`; first
  word of Profile name, falling back to the device label). Merge accepts any `.zip`. `navigator.share`
  is called with `files` only — a `title`/`text` makes iOS save an extra `.txt` next to the ZIP.

## Export parts, clearing, photo space, backup (Dec 22 2026)

- `Site.exports: ExportRecord[]` (`src/lib/exportParts.ts`). `nextPart` only moves on after a part is
  **cleared**; before that a re-export reuses the part number + file name and replaces the old one.
  Part 2+ files are named `… (part N).zip` so they can't overwrite part 1 in OneDrive.
- `clearExportedPhotos` sets `Photo.image`/`original` to null **only for photo ids in that confirmed
  ZIP**; `thumb`, observations, notes and counts stay. So `Photo.image` can be null: always handle it.
  Clearing is never automatic: a completed share sheet does not prove the upload arrived.
- A bundle holds every observation but only photos still on the phone. `combineParts` (merge.ts) folds
  a student's parts together: newest version of each observation, union of photos. `missingParts` warns
  the lead. Leads must merge with a current app version; older ones would keep only the newest part.
- Two alerts at 90% (`src/lib/photoSpace.ts`): one assessment (300 MB, because the ZIP is built in memory
  on old phones) → Export; whole phone (1 GB, or browser quota if closer) → `/storage`, which lists
  assessments oldest first. A site is clearable there only if every full photo still on the phone is in
  its confirmed export. Nothing is deleted without a tap. Both limits are judgement calls.
- Install: `src/lib/install.ts` + `InstallCard` on Landing (phones, until installed). iPhone Home Screen
  apps have **separate storage from Safari** (nothing carries over); Android installs **share Chrome's
  storage**, so clearing Chrome's data wipes the app too.
- `settings.backupPhotos` (default on for Android, off for iPhone; `src/lib/photoBackup.ts`): Android auto-downloads each camera
  photo; iPhone opens the share sheet on Save (web pages can't write to Photos silently). Must be called
  before the first await in the tap handler. Uploaded photos are skipped (already in the library).
