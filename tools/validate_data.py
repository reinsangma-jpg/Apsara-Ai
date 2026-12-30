#!/usr/bin/env python3
"""Validate the static location index before publishing.

Run from the repository root:
    python tools/validate_data.py

GitHub Pages serves static files; Python is only used for local/CI validation.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "data" / "locations.json"
BOUNDARIES_FILE = ROOT / "data" / "india-state-ut-boundaries.geojson"


def main() -> int:
    try:
        payload = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"ERROR: cannot read {DATA_FILE}: {exc}")
        return 1

    features = payload.get("features") if isinstance(payload, dict) else None
    if not isinstance(features, list) or not features:
        print("ERROR: 'features' must be a non-empty list.")
        return 1

    seen_ids = set()
    errors = []
    for index, feature in enumerate(features, start=1):
        if not isinstance(feature, dict):
            errors.append(f"row {index}: expected an object")
            continue

        label = feature.get("name") or f"row {index}"
        for required in ("id", "name", "state", "type", "lat", "lon", "summary"):
            if required not in feature:
                errors.append(f"{label}: missing '{required}'")

        feature_id = feature.get("id")
        if not isinstance(feature_id, str) or not feature_id.strip():
            errors.append(f"{label}: id must be non-empty text")
        elif feature_id in seen_ids:
            errors.append(f"{label}: duplicate id '{feature_id}'")
        else:
            seen_ids.add(feature_id)

        lat, lon = feature.get("lat"), feature.get("lon")
        if isinstance(lat, bool) or not isinstance(lat, (int, float)) or not -90 <= lat <= 90:
            errors.append(f"{label}: latitude must be between -90 and 90")
        if isinstance(lon, bool) or not isinstance(lon, (int, float)) or not -180 <= lon <= 180:
            errors.append(f"{label}: longitude must be between -180 and 180")

        if not isinstance(feature.get("summary"), str) or not feature.get("summary", "").strip():
            errors.append(f"{label}: summary must be non-empty text")

        protected_types = {"National Park", "Wildlife Sanctuary", "Wetland", "Biosphere Reserve", "Biodiversity Hotspot"}
        if feature.get("type") in protected_types and not feature.get("googleMapsQuery"):
            errors.append(f"{label}: missing Google Maps photo search query")

    try:
        boundary_payload = json.loads(BOUNDARIES_FILE.read_text(encoding="utf-8"))
        boundary_features = boundary_payload.get("features", [])
    except (OSError, json.JSONDecodeError) as exc:
        boundary_features = []
        errors.append(f"cannot read state/UT boundary file: {exc}")

    boundary_names = [
        item.get("properties", {}).get("name")
        for item in boundary_features
        if isinstance(item, dict)
    ]
    if len(boundary_features) != 36:
        errors.append(f"state/UT boundary file must contain 36 features; found {len(boundary_features)}")
    if len(set(boundary_names)) != len(boundary_names):
        errors.append("state/UT boundary file contains duplicate names")

    def normalise(value):
        return "".join(ch.lower() for ch in str(value or "") if ch.isalnum())

    state_names = [feature.get("name") for feature in features if isinstance(feature, dict) and feature.get("type") == "State"]
    unmatched = [name for name in state_names if normalise(name) not in {normalise(item) for item in boundary_names}]
    if unmatched:
        errors.append("state/UT names missing from boundary file: " + ", ".join(unmatched))

    if errors:
        print("DATA VALIDATION FAILED")
        for error in errors:
            print(f" - {error}")
        return 1

    print(f"OK: validated {len(features)} location records.")
    print(f"OK: {len(seen_ids)} unique location IDs.")
    print(f"OK: {len(boundary_features)} state/UT boundary features.")
    print("Reminder: point coordinates and boundary overlays are educational references, not legal survey records.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
