"""Uploads the store screenshots in store/screenshots to App Store Connect.

store/screenshots/<lang>/<size>/<n>.png, lang 'tr' or 'en', size '6.9' or '6.5'.
Turkish files go to the 'tr' localization (created if missing, with the Turkish store text),
English files to every English localization (en-US, en-GB, ...). Each screenshot set that gets
new files is emptied first, so running it again replaces rather than adds.
Only the version that is still editable (Prepare for Submission or rejected) is touched.

Needs ASC_KEY_ID, ASC_ISSUER_ID and the .p8 at ASC_KEY_PATH.
"""

import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request

import jwt

API = "https://api.appstoreconnect.apple.com/v1"
BUNDLE_ID = "com.fayansustasi.app"
ROOT = os.path.join(os.path.dirname(__file__), "..", "store", "screenshots")
DISPLAY = {"6.9": "APP_IPHONE_67", "6.5": "APP_IPHONE_65"}
EDITABLE = {"PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED"}

TR_TEXT = {
    "name": "Tile Cut: Fayans Ustası",
    "subtitle": "Kes, yerleştir, odayı bitir",
    "promotionalText": "45 farklı fayans deseni ve 168 bölüm! Tek parmakla kes, boşluğa tam oturt, "
    "müşterinin odasını bitir.",
    "description": "Usta bir fayansçı ol! Müşteriler odalarını sana emanet ediyor: her bölümde "
    "zemindeki boşlukları ölç, fayansı tek parmakla kes ve parçayı tam yerine oturt.\n\n"
    "- 168 bölüm, 28 farklı ev: mutfak, banyo, hamam, avlu, teras ve daha fazlası\n"
    "- Ustalar için zor bölümler: her kesim sayılı\n"
    "- 45 fayans deseni: İznik, Fas, Portekiz, Japon, Meksika ve dünyanın dört bir yanından motifler\n"
    "- Kare, çapraz, sekizgen ve yuvarlak döşemeler\n"
    "- Cam kesici, ıslak kesme, taşlama ve lazer: her alet farklı keser\n"
    "- Kesim %90 uyunca çizgi yeşile döner, doğru kestiğini hemen görürsün\n"
    "- Kolonlar, kirişler, havuzlar: her oda yeni bir bulmaca\n"
    "- Kendi evini döşe, atölyeni geliştir, günlük hediyeleri topla\n"
    "- İnternetsiz oynanır, hesap gerekmez\n\n"
    "Kısa bölümler, rahatlatıcı oynanış. Ölç, kes, döşe!",
    "keywords": "fayans,kesme,bulmaca,usta,döşeme,ev,tadilat,seramik,karo,zeka,rahatlatıcı,çevrimdışı",
}


def token() -> str:
    with open(os.environ["ASC_KEY_PATH"], "rb") as f:
        key = f.read()
    now = int(time.time())
    return jwt.encode(
        {"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 900, "aud": "appstoreconnect-v1"},
        key,
        algorithm="ES256",
        headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"},
    )


def call(method: str, path: str, body: dict | None = None, fatal: bool = True) -> dict | None:
    req = urllib.request.Request(
        API + path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": f"Bearer {token()}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")
        msg = f"App Store Connect {method} {path} failed: {e.code} {detail}"
        if fatal:
            sys.exit(msg)
        print("WARNING " + msg)
        return None


def upload(set_id: str, path: str) -> None:
    data = open(path, "rb").read()
    res = call(
        "POST",
        "/appScreenshots",
        {
            "data": {
                "type": "appScreenshots",
                "attributes": {"fileName": os.path.basename(path), "fileSize": len(data)},
                "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": set_id}}},
            }
        },
    )["data"]
    for op in res["attributes"]["uploadOperations"]:
        chunk = data[op["offset"] : op["offset"] + op["length"]]
        headers = {h["name"]: h["value"] for h in op.get("requestHeaders", [])}
        req = urllib.request.Request(op["url"], method=op["method"], data=chunk, headers=headers)
        with urllib.request.urlopen(req) as r:
            r.read()
    call(
        "PATCH",
        f"/appScreenshots/{res['id']}",
        {
            "data": {
                "type": "appScreenshots",
                "id": res["id"],
                "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(data).hexdigest()},
            }
        },
    )


def fill_set(loc_id: str, display: str, files: list[str]) -> None:
    sets = call("GET", f"/appStoreVersionLocalizations/{loc_id}/appScreenshotSets")["data"]
    found = [s for s in sets if s["attributes"]["screenshotDisplayType"] == display]
    if found:
        set_id = found[0]["id"]
        for shot in call("GET", f"/appScreenshotSets/{set_id}/appScreenshots")["data"]:
            call("DELETE", f"/appScreenshots/{shot['id']}")
    else:
        set_id = call(
            "POST",
            "/appScreenshotSets",
            {
                "data": {
                    "type": "appScreenshotSets",
                    "attributes": {"screenshotDisplayType": display},
                    "relationships": {
                        "appStoreVersionLocalization": {
                            "data": {"type": "appStoreVersionLocalizations", "id": loc_id}
                        }
                    },
                }
            },
        )["data"]["id"]
    for f in files:
        upload(set_id, f)
    print(f"  {display}: {len(files)} screenshots")


def ensure_turkish(app_id: str, version_id: str, locs: list[dict]) -> None:
    if any(l["attributes"]["locale"].startswith("tr") for l in locs):
        return
    # The app name and subtitle live on the app info; add Turkish there too if it is missing.
    infos = call("GET", f"/apps/{app_id}/appInfos")["data"]
    info = next((i for i in infos if i["attributes"].get("appStoreState") in EDITABLE), infos[0] if infos else None)
    if info:
        names = call("GET", f"/appInfos/{info['id']}/appInfoLocalizations")["data"]
        if not any(n["attributes"]["locale"].startswith("tr") for n in names):
            call(
                "POST",
                "/appInfoLocalizations",
                {
                    "data": {
                        "type": "appInfoLocalizations",
                        "attributes": {"locale": "tr", "name": TR_TEXT["name"], "subtitle": TR_TEXT["subtitle"]},
                        "relationships": {"appInfo": {"data": {"type": "appInfos", "id": info["id"]}}},
                    }
                },
                fatal=False,
            )
    # Adding the Turkish app info can add the Turkish version localization along with it.
    fresh = call("GET", f"/appStoreVersions/{version_id}/appStoreVersionLocalizations")["data"]
    tr = next((l for l in fresh if l["attributes"]["locale"].startswith("tr")), None)
    text = {k: TR_TEXT[k] for k in ("description", "keywords", "promotionalText")}
    if tr:
        empty = {k: v for k, v in text.items() if not tr["attributes"].get(k)}
        if empty:
            call(
                "PATCH",
                f"/appStoreVersionLocalizations/{tr['id']}",
                {"data": {"type": "appStoreVersionLocalizations", "id": tr["id"], "attributes": empty}},
            )
        locs.append(tr)
    else:
        created = call(
            "POST",
            "/appStoreVersionLocalizations",
            {
                "data": {
                    "type": "appStoreVersionLocalizations",
                    "attributes": {"locale": "tr", **text},
                    "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": version_id}}},
                }
            },
        )
        locs.append(created["data"])
    print("Added the Turkish (tr) localization with the Turkish store text.")


def main() -> None:
    apps = call("GET", f"/apps?filter[bundleId]={BUNDLE_ID}")["data"]
    if not apps:
        sys.exit(f"No app with bundle id {BUNDLE_ID} in App Store Connect.")
    app_id = apps[0]["id"]
    versions = call("GET", f"/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
    editable = [v for v in versions if v["attributes"]["appStoreState"] in EDITABLE]
    if not editable:
        states = ", ".join(f"{v['attributes']['versionString']}={v['attributes']['appStoreState']}" for v in versions)
        # Already sent for review: report which build went with it and stop without changing anything.
        for v in versions[:1]:
            build = call("GET", f"/appStoreVersions/{v['id']}/build")["data"]
            num = build["attributes"]["version"] if build else "none"
            print(f"Version {v['attributes']['versionString']} is {v['attributes']['appStoreState']}, build {num}.")
        latest = call("GET", f"/builds?filter[app]={apps[0]['id']}&sort=-uploadedDate&limit=1")["data"]
        if latest:
            print(f"Newest uploaded build: {latest[0]['attributes']['version']} ({latest[0]['attributes']['processingState']})")
        print(f"No editable App Store version (found: {states}); nothing to change.")
        sys.exit(0)
    version = editable[0]
    print(f"Version {version['attributes']['versionString']} ({version['attributes']['appStoreState']})")
    locs = call("GET", f"/appStoreVersions/{version['id']}/appStoreVersionLocalizations")["data"]
    ensure_turkish(app_id, version["id"], locs)
    for loc in locs:
        locale = loc["attributes"]["locale"]
        lang = "tr" if locale.startswith("tr") else "en" if locale.startswith("en") else None
        if not lang:
            print(f"{locale}: skipped (no screenshots for this language)")
            continue
        print(f"{locale}: using '{lang}' screenshots")
        for size, display in DISPLAY.items():
            folder = os.path.join(ROOT, lang, size)
            if not os.path.isdir(folder):
                continue
            files = sorted(os.path.join(folder, f) for f in os.listdir(folder) if f.endswith(".png"))
            fill_set(loc["id"], display, files)
    print("Done.")


if __name__ == "__main__":
    main()
