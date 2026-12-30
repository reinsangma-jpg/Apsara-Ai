# Bharat Geointelligence

A GitHub Pages-compatible static educational geography explorer focused on Assam, Northeast India and selected protected landscapes across India.

## Project structure

- `index.html` — semantic page structure.
- `assets/css/styles.css` — responsive design system and layout.
- `assets/js/main.js` — search, filters, cards, navigation and information panels.
- `assets/js/globe.js` — CesiumJS globe, imagery switching, marker visibility and camera navigation.
- Image cards open a large modal with a place description, author credit and licence/source links when photo metadata is available.
- The map region switcher has four modes: Assam, Northeast, India and All India.
- `data/locations.json` — curated point-reference directory.
- `assets/images/` — local SVG illustrations.
- `tools/validate_data.py` — local data validation helper.

## Run locally

The site uses browser ES modules and fetches a JSON file, so serve the repository over HTTP rather than opening `index.html` with a `file://` URL.

With Python installed:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

Validate the location dataset:

```bash
python tools/validate_data.py
```

Python is used for local validation only. GitHub Pages serves static files and does not run a Python web server or backend.

## External services

- CesiumJS 1.125 is loaded from the Cesium CDN.
- Satellite imagery: Esri World Imagery.
- Standard map: OpenStreetMap.
- Topographic map: OpenTopoMap.
- DM Sans and Inter are loaded from Google Fonts.

An internet connection is required for these services. Provider attribution is shown by the map interface / Cesium credit display.

## Explore modes

The explorer includes four map filters: Assam, Northeast (all eight Northeastern states), India (selected protected areas outside the Northeast), and All India (all indexed locations). Each mode controls map markers, search results and the location directory.

## Data limitations

The included coordinates are approximate point references for educational exploration. They are not official surveyed coordinates or protected-area boundary polygons. Photographs sourced from Wikimedia Commons are credited with author names, source pages and licence links in the image viewer. Locations without a selected photograph use a clearly labelled habitat illustration instead. No live satellite monitoring, AI image analysis, elevation terrain provider, or legal boundary dataset is connected in this version. Add verified official datasets before presenting boundary, area, species inventory or conservation claims as authoritative.

## Extended explorer features

- The location index includes Indian states and union territories, national parks, wildlife sanctuaries, wetlands, biosphere reserves and biodiversity-hotspot reference points.
- The image viewer queries Wikimedia Commons for additional location photographs when a place is opened. Individual source and licence metadata are displayed when supplied by Commons. Image availability depends on the external Commons API and network access.
- Administrative boundary overlays use Natural Earth country outlines and the India States 2019 GeoJSON dataset. These are educational map overlays, not legal survey records. The state dataset predates some administrative changes; check authoritative Survey of India data for current legal boundaries.
- State labels appear when the globe is zoomed into the Indian region.
- Morning bird ambience is user-initiated because modern browsers block unsolicited autoplay. Once started, it loops while the page remains open. Interface click tones can be switched off separately.
- Python is used for local/CI data validation. GitHub Pages remains a static hosting platform and does not execute Python as a server.

### External data and media references

- Country boundaries: Natural Earth, public-domain cartographic data.
- State boundaries: [India States 2019 GeoJSON](https://github.com/india-in-data/india-states-2019).
- Morning ambience: “Birdsong morning 01” by Matutinho, CC BY-SA 4.0, [Wikimedia Commons file page](https://commons.wikimedia.org/wiki/File:Birdsong_morning_01.ogg).
- Location photographs: Wikimedia Commons API, with author and licence metadata shown per result where available.


## Raha College Geography Department Wall Magazine

The site identity is now **Raha College Geography Department Wall Magazine**. The opening screen displays the supplied Raha College logo. The front-page description introduces the digital wall magazine as a geography learning resource covering landscapes, people, protected areas and biodiversity.

## Languages

The language selector offers English, Hindi and Assamese through Google's website translation widget. This is machine translation, so names, specialist terms and place descriptions may need editorial review.

## Photographs

Location cards now progressively search Wikimedia Commons when they enter the viewport. Each card has two photo slots; the modal gallery displays the saved and discovered photos with source, author and licence metadata when supplied. Exact-location photos are distinguished from regional-context images. The site does not scrape Google Maps images or reuse Google Maps imagery outside Google's permitted services.

Orang, Raimona and Deepor Beel have two saved Commons photographs each. Other parks, sanctuaries, biosphere reserves and hotspots use location-specific Commons searches, with regional-context fallback clearly labelled when exact photographs are unavailable.

## Boundaries and labels

State outlines are drawn as ground-clamped Cesium polylines above the imagery layer; India's national outline is drawn separately. State names are displayed as high-contrast Cesium labels at India-scale zoom. State and UT boundary data is a simplified GADM-derived reference, not an official Survey of India legal boundary source.


### Verified Assam photo additions

Additional two-photo sets are now saved for:
- Garampani Wildlife Sanctuary — hanging bridge and hot-water spring (Babulbaishya, CC BY-SA 3.0).
- Chakrashila Wildlife Sanctuary — nature camp and golden langur (Greentech17 and Bikswiki123, CC BY-SA 4.0).
- Bornadi Wildlife Sanctuary — emerald dove and great hornbill (Lakhinandan herper, CC BY-SA 4.0).

Panidihing searches Commons with sanctuary and Sivasagar wetland terms. If Commons returns only regional wetlands imagery, the gallery labels it as context rather than claiming it is a site photograph.


## Current boundary layers

- **National outline:** Natural Earth Admin-0 country polygons, filtered to India.
- **State/UT outlines:** A locally hosted, simplified 36-feature GeoJSON generated from the GADM-derived India-administered GeoJSON in `india-in-data/india_maps`.
- The stored state/UT geometry is simplified for browser rendering (about 90% fewer vertices than the source).
- The source repository notes GADM-derived map data is for non-commercial use. This student-facing educational wall magazine is non-commercial; retain the source attribution and licence conditions if reusing this dataset.
- The lines are educational reference overlays, not legal, cadastral or survey-grade boundaries. For official work use Survey of India data.

The state and UT polygons are stored in `data/india-state-ut-boundaries.geojson` so the map does not need to download the large upstream boundary file on every visit.


## Raha College Geography Department Wall Magazine

The published home page is titled **Raha College Geography Department Wall Magazine**. The supplied college emblem appears on the opening loading screen only. The loading screen uses a circular percentage indicator that advances as the page data and globe are initialised.

Separate pages:
- `about.html` — About Developer, written in the first person for Reinhardson Sangma.
- `terms.html` — Terms & Conditions.
- Both pages have their own navigation and English/Hindi/Assamese translation selector; they are not embedded in the home page.

## Fixed-scale interactive globe

The Cesium globe can be rotated by dragging. Zoom, pinch zoom, pan and tilt are disabled so its viewing scale remains consistent. Selecting a place recentres the view without changing the camera height.

State and union-territory outlines are loaded from `data/india-state-ut-boundaries.geojson` (36 features, merged to current 36 state/UT names for this educational project). The country outline is loaded from Natural Earth. These are reference overlays, not legal or Survey of India boundary records.

## Google Maps photos — key required

The site now uses the official **Google Maps Platform Maps JavaScript API + Places API (New)** photo flow. It does not scrape Google Maps pages, copy Google Maps photos into this repository, or use Wikimedia Commons as a fallback. Place photos and their contributor attributions are requested live when a location card is viewed. Google photo URLs are kept only in page memory and are not saved to the data JSON or local storage.

To activate the Google Maps photo gallery:

1. Create or choose a Google Cloud project.
2. Enable **Maps JavaScript API** and **Places API (New)**.
3. Enable billing for the project; Places API usage may incur charges under Google's current pricing.
4. Create an API key and apply **website HTTP-referrer restrictions**. Allow only your published site (for example, `https://reinsangma-jpg.github.io/*`) and any local development origin you actually use.
5. Under API restrictions, allow only the Maps JavaScript API and Places API (New).
6. Paste the restricted key into `assets/js/config.js`:

```js
window.RAHA_GOOGLE_MAPS_API_KEY = "YOUR_RESTRICTED_BROWSER_KEY";
```

The browser key is visible in the page source by design, so referrer and API restrictions are essential. Do not use an unrestricted key. Google requires the relevant author attributions to be displayed when a returned photo includes them. See the official [Place Photos guide](https://developers.google.com/maps/documentation/javascript/place-photos), [Text Search guide](https://developers.google.com/maps/documentation/javascript/place-search), and [API key guidance](https://developers.google.com/maps/documentation/javascript/get-api-key).

Until a key is configured, photo cards show an **Open Google Maps Photos** link rather than displaying unrelated third-party or placeholder images. Google Maps search links work without this photo integration.

## Terms and About pages

The home navigation opens `terms.html` and `about.html` as separate pages. The Terms page describes educational use, map accuracy limitations, third-party services, photo attribution and translation. The About page contains only personal details and project interests supplied or established by the developer; it does not invent awards, credentials or life events.

## Image and logo handling

The supplied Raha College logo is stored as `assets/images/raha-college-logo.svg` and appears only in the home-page loading screen. Other logo copies have been removed from the main page body and footer.
