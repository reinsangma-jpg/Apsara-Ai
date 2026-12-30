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
