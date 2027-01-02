"""Sends the editable App Store version to App Review.

Checks first that a processed build is attached and that its version number matches the
version's; reuses an open review submission (for example one left by an earlier rejection)
instead of starting another. Needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH.
"""

import importlib.util
import os
import sys

spec = importlib.util.spec_from_file_location("shots", os.path.join(os.path.dirname(__file__), "asc-screenshots.py"))
shots = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shots)
call = shots.call

OPEN_STATES = {"READY_FOR_REVIEW", "UNRESOLVED_ISSUES"}
SENT_STATES = {"WAITING_FOR_REVIEW", "IN_REVIEW"}

app = call("GET", f"/apps?filter[bundleId]={shots.BUNDLE_ID}")["data"][0]
app_id = app["id"]
versions = call("GET", f"/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
states = ", ".join(f"{v['attributes']['versionString']}:{v['attributes']['appStoreState']}" for v in versions)
if any(v["attributes"]["appStoreState"] in SENT_STATES for v in versions):
    print(f"A version is already with App Review ({states}).")
    sys.exit(0)
editable = [v for v in versions if v["attributes"]["appStoreState"] in shots.EDITABLE]
if not editable:
    print(f"No editable version to send ({states}).")
    sys.exit(0)
version = editable[0]
vid, vstr = version["id"], version["attributes"]["versionString"]

build = call("GET", f"/appStoreVersions/{vid}/build", fatal=False)
build = build.get("data") if build else None
if not build:
    sys.exit(f"Version {vstr} has no build attached yet: run again once the build is processed.")
pre = call("GET", f"/builds/{build['id']}/preReleaseVersion")["data"]
if pre["attributes"]["version"] != vstr:
    sys.exit(f"Attached build belongs to {pre['attributes']['version']}, not {vstr}.")
print(f"Version {vstr} with build {build['attributes']['version']} ({build['attributes']['processingState']})")

subs = call("GET", f"/reviewSubmissions?filter[app]={app_id}&filter[platform]=IOS&limit=20")["data"]
sub = next((s for s in subs if s["attributes"]["state"] in OPEN_STATES), None)
if sub:
    print(f"Reusing review submission {sub['id']} ({sub['attributes']['state']})")
else:
    sub = call("POST", "/reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"},
                                                       "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})["data"]
    print(f"New review submission {sub['id']}")

items = call("GET", f"/reviewSubmissions/{sub['id']}/items?include=appStoreVersion")
has_version = any(
    (i.get("relationships", {}).get("appStoreVersion", {}).get("data") or {}).get("id") == vid for i in items["data"]
)
if not has_version:
    call("POST", "/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
        "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub["id"]}},
        "appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})
    print(f"Version {vstr} added to the submission")

call("PATCH", f"/reviewSubmissions/{sub['id']}",
     {"data": {"type": "reviewSubmissions", "id": sub["id"], "attributes": {"submitted": True}}})
print(f"Version {vstr} sent to App Review.")
