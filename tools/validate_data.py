#!/usr/bin/env python3
"""Validate the static protected-area/location index before publishing.

Run from the repository root:
    python tools/validate_data.py
This helper does not run on GitHub Pages. It checks the static JSON dataset locally.
"""
import json
import sys
from pathlib import Path

DATA_FILE = Path(__file__).resolve().parents[1] / "data" / "locations.json"

def main() -> int:
    try:
        payload = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"ERROR: cannot read {DATA_FILE}: {exc}")
        return 1

    features = payload.get("features")
    if not isinstance(features, list) or not features:
        print("ERROR: 'features' must be a non-empty list.")
        return 1

    seen_ids = set()
    errors = []
    for index, feature in enumerate(features, start=1):
        label = feature.get("name", f"row {index}")
        for required in ("id", "name", "state", "type", "lat", "lon", "summary"):
            if required not in feature:
                errors.append(f"{label}: missing '{required}'")
        feature_id = feature.get("id")
        if feature_id in seen_ids:
            errors.append(f"{label}: duplicate id '{feature_id}'")
        seen_ids.add(feature_id)
        lat, lon = feature.get("lat"), feature.get("lon")
        if not isinstance(lat, (int, float)) or not -90 <= lat <= 90:
            errors.append(f"{label}: latitude is outside -90..90")
        if not isinstance(lon, (int, float)) or not -180 <= lon <= 180:
            errors.append(f"{label}: longitude is outside -180..180")
        if not isinstance(feature.get("summary"), str) or not feature.get("summary", "").strip():
            errors.append(f"{label}: summary must be non-empty text")

    if errors:
        print("DATA VALIDATION FAILED")
        for error in errors:
            print(f" - {error}")
        return 1

    print(f"OK: validated {len(features)} location records.")
    print("Reminder: point coordinates are indicative; no official boundary polygons are included.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
