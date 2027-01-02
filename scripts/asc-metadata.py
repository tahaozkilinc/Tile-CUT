"""Fills in what App Store Connect needs before a version can be added for review.

- category (Games > Puzzle, Casual), content rights, copyright
- Turkish and English description, keywords and promotional text where they are empty
- support and privacy policy URLs copied across languages from whichever language has them
  (or SUPPORT_URL / PRIVACY_URL from the environment when none has them)
- the newest processed build attached to the editable version, whose version number follows it

Never overwrites a filled-in text. Needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH.
"""

import importlib.util
import os
import sys
import time

spec = importlib.util.spec_from_file_location("shots", os.path.join(os.path.dirname(__file__), "asc-screenshots.py"))
shots = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shots)
call, EDITABLE, TR_TEXT, BUNDLE_ID = shots.call, shots.EDITABLE, shots.TR_TEXT, shots.BUNDLE_ID

EN_TEXT = {
    "promotionalText": "45 tile designs and 210 levels! Cut with one finger, fit the piece perfectly and "
    "finish every room.",
    "description": "Become a master tiler! Customers trust you with their rooms: in every level, measure the "
    "gaps in the floor, cut the tile with one finger and fit the piece right into place.\n\n"
    "- 210 levels across 35 homes: kitchens, bathrooms, hammams, courtyards, terraces and more\n"
    "- Master levels for experts: every cut counts\n"
    "- 45 tile designs inspired by traditions from around the world\n"
    "- Square, diagonal, octagon and round layouts\n"
    "- Glass cutter, wet saw, grinder and laser: every tool cuts differently\n"
    "- The cut line turns green at a 90% fit, so you know it is right\n"
    "- Columns, beams and pools: every room is a new puzzle\n"
    "- Decorate your own home, upgrade your workshop, collect daily gifts\n"
    "- Plays offline, no account needed\n\n"
    "Short levels, relaxing play. Measure, cut, tile!",
    "keywords": "tile,cut,puzzle,master,floor,home,renovation,ceramic,brain,relaxing,offline,makeover",
}
WHATS_NEW = {
    "tr": "- Zorluk artık her evde düzenli artıyor; her evin son bölümü ZOR olarak işaretli\n"
    "- Kesimi bitirme alanı: parmağını fayansın etrafındaki çerçevenin dışına çıkar, kesim hemen biter\n"
    "- 210 bölüm, 35 ev\n"
    "- Enerji sistemi ve enerji dolunca hatırlatma\n"
    "- Açılış sesi ve hata düzeltmeleri",
    "en": "- Difficulty now rises evenly through every home; the last level of each home is marked HARD\n"
    "- Finish zone: carry your finger out past the frame around the tile and the cut ends right there\n"
    "- 210 levels across 35 homes\n"
    "- Energy with a reminder when it is full again\n"
    "- Opening sound and bug fixes",
}
# With UPDATE_TEXT set (when sending a new version to review) the store texts are brought up to
# date even where they are already filled in, since a live version keeps its old texts.
UPDATE_TEXT = bool(os.environ.get("UPDATE_TEXT"))
problems: list[str] = []


def patch(kind: str, id_: str, attributes: dict | None = None, relationships: dict | None = None) -> bool:
    data = {"type": kind, "id": id_}
    if attributes:
        data["attributes"] = attributes
    if relationships:
        data["relationships"] = relationships
    return call("PATCH", f"/{kind}/{id_}", {"data": data}, fatal=False) is not None


def main() -> None:
    versions0 = call("GET", f"/apps?filter[bundleId]={BUNDLE_ID}")["data"]
    vs = call("GET", f"/apps/{versions0[0]['id']}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
    if not any(v["attributes"]["appStoreState"] in EDITABLE for v in vs):
        print("No editable version: nothing to fill in.")
        return
    app = call("GET", f"/apps?filter[bundleId]={BUNDLE_ID}")["data"][0]
    app_id = app["id"]
    if patch("apps", app_id, {"contentRightsDeclaration": "DOES_NOT_USE_THIRD_PARTY_CONTENT"}):
        print("Content rights: does not use third-party content")

    infos = call("GET", f"/apps/{app_id}/appInfos")["data"]
    info = next((i for i in infos if i["attributes"].get("appStoreState") in EDITABLE), infos[0])
    cat = lambda c: {"data": {"type": "appCategories", "id": c}}
    if patch(
        "appInfos",
        info["id"],
        relationships={
            "primaryCategory": cat("GAMES"),
            "primarySubcategoryOne": cat("GAMES_PUZZLE"),
            "primarySubcategoryTwo": cat("GAMES_CASUAL"),
        },
    ):
        print("Category: Games > Puzzle, Casual")
    else:
        problems.append("category")

    names = call("GET", f"/appInfos/{info['id']}/appInfoLocalizations")["data"]
    privacy = os.environ.get("PRIVACY_URL") or next(
        (n["attributes"].get("privacyPolicyUrl") for n in names if n["attributes"].get("privacyPolicyUrl")), None
    )
    for n in names:
        if not n["attributes"].get("privacyPolicyUrl"):
            if privacy and patch("appInfoLocalizations", n["id"], {"privacyPolicyUrl": privacy}):
                print(f"{n['attributes']['locale']}: privacy policy URL set")
            else:
                problems.append(f"privacy policy URL ({n['attributes']['locale']})")

    if os.environ.get("WAIT_BUILD"):
        # Right after an upload the newest build is still processing; wait for it (up to 45 min).
        for _ in range(90):
            last = call("GET", f"/builds?filter[app]={app_id}&sort=-uploadedDate&limit=1")["data"]
            state = last[0]["attributes"]["processingState"] if last else "NONE"
            if state != "PROCESSING":
                print(f"Newest build {last[0]['attributes']['version'] if last else '-'}: {state}")
                break
            time.sleep(30)

    versions = call("GET", f"/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
    version = next(v for v in versions if v["attributes"]["appStoreState"] in EDITABLE)
    # An update (a version already went live) needs "What's New" in every language.
    updating = any(v["attributes"]["appStoreState"] == "READY_FOR_SALE" for v in versions)
    builds = call(
        "GET", f"/builds?filter[app]={app_id}&filter[processingState]=VALID&sort=-uploadedDate&limit=5&include=preReleaseVersion"
    )
    attrs = {}
    if not version["attributes"].get("copyright"):
        attrs["copyright"] = "2026 Tile Cut"
    if builds["data"]:
        newest = builds["data"][0]
        pre = {i["id"]: i for i in builds.get("included", [])}
        pre_id = newest["relationships"]["preReleaseVersion"]["data"]["id"]
        marketing = pre[pre_id]["attributes"]["version"]
        if marketing != version["attributes"]["versionString"]:
            attrs["versionString"] = marketing
    if attrs and patch("appStoreVersions", version["id"], attrs):
        print(f"Version: {attrs}")
    if builds["data"]:
        if patch(
            "appStoreVersions",
            version["id"],
            relationships={"build": {"data": {"type": "builds", "id": builds["data"][0]["id"]}}},
        ):
            print(f"Build {builds['data'][0]['attributes']['version']} attached ({marketing})")
        else:
            problems.append("build")
    else:
        problems.append("no processed build yet")

    locs = call("GET", f"/appStoreVersions/{version['id']}/appStoreVersionLocalizations")["data"]
    support = os.environ.get("SUPPORT_URL") or next(
        (l["attributes"].get("supportUrl") for l in locs if l["attributes"].get("supportUrl")), None
    ) or privacy
    for loc in locs:
        locale = loc["attributes"]["locale"]
        text = TR_TEXT if locale.startswith("tr") else EN_TEXT
        fill = {
            k: text[k]
            for k in ("description", "keywords", "promotionalText")
            if not loc["attributes"].get(k) or (UPDATE_TEXT and loc["attributes"].get(k) != text[k])
        }
        if updating and not loc["attributes"].get("whatsNew"):
            fill["whatsNew"] = WHATS_NEW["tr" if locale.startswith("tr") else "en"]
        if not loc["attributes"].get("supportUrl"):
            if support:
                fill["supportUrl"] = support
            else:
                problems.append(f"support URL ({locale})")
        if fill and patch("appStoreVersionLocalizations", loc["id"], fill):
            print(f"{locale}: filled {', '.join(fill)}")

    if problems:
        print("STILL MISSING: " + "; ".join(problems))
        sys.exit(1)
    print("Ready to add for review.")


if __name__ == "__main__":
    main()
