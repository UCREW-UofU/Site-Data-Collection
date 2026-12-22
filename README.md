# Site Collect

Offline-first field app for photographing and tagging equipment during energy
assessments — so a team of five walking one mechanical room comes back with photos
that are already sorted by system, attributed, and described.

## The problem it solves

Today, five people photograph the same nameplates, dump everything unlabeled into
the assessment folder, and nobody can tell which motor serves what. Site Collect
fixes that with **systems and observations**:

- **Systems** are high-level categories, seeded by facility type chosen when a
  site is created. Commercial: Airside, Waterside, Controls/BAS, Lighting,
  Compressed Air, Misc. Industrial: Process Heating, Process Cooling,
  Compressed Air, Lighting, HVAC, Misc. (+ any a device adds.) Each device
  toggles the ones its site has; the defaults seed identically everywhere, so
  no pre-visit syncing is needed.
- An **observation** is one thing you document: a name ("Chiller 1"), an optional location
  ("Mechanical Room 2"), a note ("equipment purpose and observations"), and one or more photos (wide shot +
  nameplate, say). It's filed under a system.

At merge, observations group by system, equipment name, and location. Same names
at different locations stay separate; blank locations remain blank. Location
is shared by all photos in an entry and can be edited later. Older v2 bundles
without location still work. Use this updated app for both capture and merging;
older merge versions do not understand location. For entries without a location,
`Cooling/Chiller 1/` holds everyone's photos of that chiller with the combined
notes — and the lead gives the assessment its real name at that point, in the
Merge tool, regardless of what any individual phone called its site.

## Status

| Phase | What | State |
|---|---|---|
| 0–4 | Scaffold/PWA, capture, export, merge | ✅ |
| v2 | Reworked to systems (categories) + multi-photo observations | ✅ |
| — | Deployed to GitHub Pages (moved from Cloudflare) | ✅ |
| — | `index.xlsx` rebuilt: one tab per system, photos embedded | ✅ |
| 5 | Polish: contact sheets, OCR assist, reminders | ⏳ |

Not yet done: testing on physical iPhone + Android (camera capture, HEIC
handling, storage limits, PWA install).

## Develop

**Make observation → Choose system → Observation form.** Enter a name and notes,
then add photos: **Take photo** opens the phone's own camera app (best quality — HDR,
night mode, autofocus; one photo per launch), **Upload photo** picks one or many
existing photos from the camera roll / files (fastest for a big batch: shoot in the
Camera app, then add them all at once), and **Multi-shot camera** is the in-app
live camera for rapid-fire shots (lower quality; has a **Flip camera** rear ↔ selfie
button). Tap any photo to open the viewer: pinch to zoom, drag to pan,
double-tap to zoom in/out (mouse wheel on desktop). An entry can be saved without
photos. The same buttons appear when editing an existing entry. The in-app camera
needs camera permission and HTTPS (or localhost); if it can't start,
**Use phone camera app** hands off to the phone's own camera. Shots are captured
from the camera video stream and processed locally; resolution, autofocus and
detail vary by browser/device. New-entry photos are saved with the observation;
photos added to an existing entry are saved as each one completes.
Real-device iPhone/Android camera quality and permission behavior still need QA.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (tag normalization, grouping, filenames)
npm run typecheck
npm run build && npm run preview   # test the PWA / service worker
```

`npm run gen:icons` regenerates the PWA PNGs from `public/favicon.svg` (needs `sharp`).

In dev, `window.sc` exposes `seed()` / `wipe()` / the Dexie handle for quick testing.

## Using the app

1. Open the app. **Go to assessments** (big button) to collect; **Merge (leads)** is the small corner button; the person icon is your **Profile** (set your name once).
2. Create or open an assessment. The **dashboard** shows what you've recorded and whether it's been exported.
3. **Make observation**: pick a system, name the equipment, add photos and notes.
4. **Export bundle**: tap **1. Prepare ZIP**, then **2. Share or Save to Files** (iPhone) or **2. Save ZIP to this device** (Android) and upload the ZIP to OneDrive → **UCREW → Assessment file**. Don't unzip it. Student setup: [`docs/ONEDRIVE-EXPORT.md`](docs/ONEDRIVE-EXPORT.md).
5. Leads: download the ZIPs from **UCREW → Assessment file**, then **Merge** all ZIPs into one organized folder plus `index.xlsx` (steps are on that screen).

## How it works

- **All data is local.** Photos + metadata live in IndexedDB on each device. The
  static host only ever serves the app code.
- **Client-generated UUIDs** everywhere, so bundles from different devices never
  collide. Consolidation groups by *normalized system/observation name*, not by id.
- **Working copies.** Captured photos are downscaled to a ~2400 px JPEG (nameplate
  text stays legible); full-resolution originals are kept only if you opt in.

## Deploy

Live at **https://ucrew-uofu.github.io/Site-Data-Collection/** (GitHub Pages).
Pushing to `main` deploys automatically. See [`DEPLOY.md`](DEPLOY.md).

## Optional equipment location

Location is stored locally with the observation and travels in each exported
export ZIP. The merged `index.xlsx`
contains an Equipment sheet with a Location column and a Location row beside
the photos on each system sheet. Blank values remain blank. With a location,
photo folders and filenames include it. No database reset is needed.
