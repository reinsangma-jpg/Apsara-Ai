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
- `data/locations.json` — 85 place/state records.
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

The CesiumJS globe is fixed at a single camera height. Drag to rotate the Earth. Zoom, pinch zoom, pan, tilt, zoom buttons and double-click zoom are disabled so the globe keeps a consistent size.

State/UT boundaries are drawn from the locally hosted `data/india-state-ut-boundaries.geojson`; the national outline is loaded from Natural Earth. State names are shown as map labels. These layers are educational reference data, not legal or Survey of India boundary records.

## Photographs and image licences

Place photographs are retrieved from the public Wikimedia Commons API directly in the browser. No Google Maps API key, server, or paid image API is required. The site requests two or more reusable photographs per place when available, filters for Creative Commons / public-domain licence metadata, and displays the author, source file and licence in the image viewer. Results load as each card enters the viewport, so the full gallery does not download at once.

Google Images is a search engine, not a blanket image licence. If you find an image through Google, verify its original source and licence before copying it into the site. See [Google's image reuse guidance](https://support.google.com/websearch/answer/29508).
