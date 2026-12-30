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
- `assets/js/config.js` — Google Maps Platform browser key setting.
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

## Google Maps photos — configuration required

The photo gallery uses the official Google Maps Platform Maps JavaScript API and Places API (New). No Wikimedia Commons photos or copied Google Maps page images are displayed by the site. Photo URLs are requested live and held only in the page session; required Google author attributions are shown in the gallery.

To enable Google Maps photos:

1. Create or choose a Google Cloud project.
2. Enable **Maps JavaScript API** and **Places API (New)**.
3. Enable billing. Places API usage may incur charges under Google's current pricing.
4. Create an API key.
5. Apply website HTTP-referrer restrictions. Allow your published GitHub Pages origin, for example `https://reinsangma-jpg.github.io/*`, and only the local development origin you actually use.
6. Restrict the key to the Maps JavaScript API and Places API (New).
7. Paste the restricted key into `assets/js/config.js`:

```js
window.RAHA_GOOGLE_MAPS_API_KEY = "YOUR_RESTRICTED_BROWSER_KEY";
```

The browser key is visible in the page source by design; referrer and API restrictions are essential. Do not use an unrestricted key. Without a configured key, the cards show a compact **Open this place in Google Maps** panel; they do not show fake, scraped or unrelated photographs. The API key is currently blank in this repository, so actual Google contributor photographs cannot appear until you supply and configure your restricted key.

Official documentation:
- [Place Photos](https://developers.google.com/maps/documentation/javascript/place-photos)
- [Text Search (New)](https://developers.google.com/maps/documentation/javascript/place-search)
- [API key guidance](https://developers.google.com/maps/documentation/javascript/get-api-key)

## Translation

The site offers English, Hindi and Assamese through Google's website translation widget. Translation is machine-generated, so specialist geographical terms and place names should be checked before formal academic use.

## Data limitations

Location points are approximate references for exploration. The state/UT outlines are simplified community reference geometry merged to 36 current state/UT names. Neither markers nor outlines should be presented as surveyed or legally authoritative data. Satellite imagery is external imagery and is not live monitoring. Elevation terrain and live GIS analysis are not connected in this version.

## External services

- CesiumJS 1.125 — interactive globe.
- Esri World Imagery — satellite basemap.
- OpenStreetMap — standard basemap.
- OpenTopoMap — topographic basemap.
- Natural Earth — country outline.
- Google Maps Platform Places API — optional live place photos.
- Google Translate — optional page translation.
- Google Fonts — DM Sans and Inter.

The service providers may change availability, requirements, attribution or pricing. Check their current terms before production or institutional deployment.
