"""Opens a new App Store version for the version in package.json when none is editable.

Does nothing if a version is already editable or with App Review, or if package.json's version
is not newer than the newest one on the store. Needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH.
"""

import importlib.util
import json
import os

spec = importlib.util.spec_from_file_location("shots", os.path.join(os.path.dirname(__file__), "asc-screenshots.py"))
shots = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shots)
call = shots.call

BUSY = shots.EDITABLE | {"WAITING_FOR_REVIEW", "IN_REVIEW", "PENDING_DEVELOPER_RELEASE", "PROCESSING_FOR_APP_STORE"}
wanted = json.load(open(os.path.join(os.path.dirname(__file__), "..", "package.json")))["version"]
key = lambda s: tuple(int(p) for p in s.split("."))

app = call("GET", f"/apps?filter[bundleId]={shots.BUNDLE_ID}")["data"][0]
versions = call("GET", f"/apps/{app['id']}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
busy = [v for v in versions if v["attributes"]["appStoreState"] in BUSY]
newest = max((v["attributes"]["versionString"] for v in versions), key=key, default="0")
if busy:
    v = busy[0]["attributes"]
    print(f"Version {v['versionString']} is already open ({v['appStoreState']}).")
elif key(wanted) <= key(newest):
    print(f"package.json {wanted} is not newer than {newest}: no new version.")
else:
    call("POST", "/appStoreVersions", {"data": {"type": "appStoreVersions",
         "attributes": {"platform": "IOS", "versionString": wanted},
         "relationships": {"app": {"data": {"type": "apps", "id": app["id"]}}}}})
    print(f"New App Store version {wanted} opened.")
