# Raha College Geography Department Wall Magazine

A GitHub Pages-compatible educational geography website for Raha College, Raha, Nagaon, Assam. It brings maps, protected landscapes, biodiversity, short explanations and interactive exploration together as a digital wall magazine.

## Project structure

- `index.html` — main wall magazine and interactive globe.
- `terms.html` — separate Terms & Conditions page.
- `about.html` — separate About Developer page.
- `assets/css/styles.css` — main responsive design.
- `assets/css/standalone-pages.css` — Terms/About page design.
- `assets/js/main.js` — filters, search, galleries, translations, navigation and loading screen.
- `assets/js/globe.js` — Cesium globe, imagery, markers and boundary overlays.
- `assets/js/static-pages.js` — translation selector and navigation for the separate pages.
- `assets/js/config.js` — retained as a legacy empty configuration file; no API key is required.
- `data/locations.json` — 582 map records: 36 States/UTs, 108 National Park-tagged records, 356 Wildlife Sanctuary records, 58 Tiger Reserves, 18 Biosphere Reserves, 4 Biodiversity Hotspots, one wetland and one country record.
- `data/india-state-ut-boundaries.geojson` — 36 state/UT reference polygons.
- `assets/images/raha-college-logo.svg` — supplied Raha College logo, used on the loading screen only.
- `tools/validate_data.py` — local/CI checks for the location database and boundaries.
- `.github/workflows/validate.yml` — automatic validation on relevant commits.

## Run locally

Serve the repository over HTTP; do not open the HTML file directly as a `file://` URL.

```bash
python -m http.server 8000
```

Open `http://localhost:8000`.

Run the data and boundary checks:

```bash
python tools/validate_data.py
```

GitHub Pages is static hosting. Python is used only for local/CI validation; it is not a production backend.

## Globe controls

The homepage uses Globe.gl (Three.js) to render the Blue Marble Earth texture independently of the Cesium explorer. This avoids the previous homepage Cesium render-loop failure. The home globe rotates by drag and slow idle rotation, with zoom disabled so its visual size remains fixed.

The main Cesium map supports wheel zoom, trackpad/touch pinch zoom and the visible +/− controls. Right-drag pans and tilts the map. The initial India view is only a starting camera position; users can zoom in and out after the map opens.


## Detailed map rendering

The detailed explorer uses Leaflet 1.9.4 with standard browser image tiles rather than Cesium/WebGL. This avoids a blank black map on browsers that have Cesium render-loop or graphics-driver issues. The homepage still uses the separate Globe.gl 3D Earth. The detailed map supports wheel/pinch zoom, drag-to-pan, map markers, local state/UT GeoJSON outlines and a local India national outline. Satellite imagery uses Esri World Imagery, with OpenStreetMap tiles as an automatic fallback if the satellite tile server fails.


## Photographs

The galleries use Wikimedia Commons; no Google Maps or private photo API key is required. At the current data snapshot, 47 of 582 location records have stored image arrays (133 image references). Other galleries may attempt a live Commons lookup when opened. Do not assume every location has two confirmed photographs; check each file's source and licence before reuse.

## Data snapshot — 31 December 2026

The local map contains 582 records: 36 State/UT records, 108 National Park-tagged records, 356 Wildlife Sanctuary records, 58 Tiger Reserve records, 18 Biosphere Reserves, 4 Biodiversity Hotspots, one wetland and one country record. The 28 river guides are stored separately in `data/river-guides.json`.

These local record counts are not official national totals. WII reports 106 existing National Parks (its page was last updated 5 August 2025) and 574 Wildlife Sanctuaries; NTCA reports 58 Tiger Reserves. MoEFCC/PIB reports 18 notified Biosphere Reserves, of which 13 are in UNESCO's World Network. The local Wildlife Sanctuary list is therefore incomplete (356 of the reported 574). National Park-tagged records also include state-specific entries beyond the WII page's dated count; consult each record's source and legal-status note before treating it as a final notified inventory.

Key references: [WII National Parks](https://v1.wii.gov.in/nwdc_national_parks), [WII MEE reports](https://www.wii.gov.in/mee-reports), [NTCA Tiger Reserves](https://ntca.gov.in/faqs/), [MoEFCC/PIB Biosphere Reserves](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2331747&lang=1&reg=3), [CWC river basin data](https://cwc.gov.in/en/file/29383/download).
