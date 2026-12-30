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

        if feature.get("image"):
            for key in ("imageAuthor", "imageLicense", "imageLicenseUrl", "imageSource"):
                if not feature.get(key):
                    errors.append(f"{label}: image is missing '{key}' attribution metadata")

        images = feature.get("images", [])
        if not isinstance(images, list):
            errors.append(f"{label}: 'images' must be a list")
        else:
            for image_index, image in enumerate(images, start=1):
                if not isinstance(image, dict):
                    errors.append(f"{label}: image {image_index} must be an object")
                    continue
                for key in ("url", "thumb", "source", "author", "license", "licenseUrl", "description", "scope"):
                    if not image.get(key):
                        errors.append(f"{label}: image {image_index} is missing '{key}'")
                if image.get("scope") not in ("exact-location", "regional-context", "location-search"):
                    errors.append(f"{label}: image {image_index} has an unknown scope")

    if errors:
        print("DATA VALIDATION FAILED")
        for error in errors:
            print(f" - {error}")
        return 1

    print(f"OK: validated {len(features)} location records.")
    print(f"OK: {len(seen_ids)} unique location IDs.")
    print("Reminder: coordinates are indicative points; official boundary polygons are not included.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
