"""Writes store/review-notes.txt into the App Review notes of the editable App Store version."""

import importlib.util
import os
import sys

spec = importlib.util.spec_from_file_location("shots", os.path.join(os.path.dirname(__file__), "asc-screenshots.py"))
shots = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shots)
call = shots.call

notes = open(os.path.join(os.path.dirname(__file__), "..", "store", "review-notes.txt"), encoding="utf-8").read().strip()
app = call("GET", f"/apps?filter[bundleId]={shots.BUNDLE_ID}")["data"][0]
versions = call("GET", f"/apps/{app['id']}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
editable = [v for v in versions if v["attributes"]["appStoreState"] in shots.EDITABLE | {"INVALID_BINARY"}]
if not editable:
    print("No editable version: " + ", ".join(v["attributes"]["appStoreState"] for v in versions))
    sys.exit(0)
v = editable[0]
detail = call("GET", f"/appStoreVersions/{v['id']}/appStoreReviewDetail", fatal=False)
data = detail.get("data") if detail else None
if data:
    call("PATCH", f"/appStoreReviewDetails/{data['id']}",
         {"data": {"type": "appStoreReviewDetails", "id": data["id"], "attributes": {"notes": notes, "demoAccountRequired": False}}})
else:
    call("POST", "/appStoreReviewDetails",
         {"data": {"type": "appStoreReviewDetails", "attributes": {"notes": notes, "demoAccountRequired": False},
                   "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": v["id"]}}}}})
print(f"Review notes written to version {v['attributes']['versionString']} ({v['attributes']['appStoreState']}).")
