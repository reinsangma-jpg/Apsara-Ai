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