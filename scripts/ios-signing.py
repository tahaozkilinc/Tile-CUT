"""App Store signing for CI without a Mac or a registered device.

setup:   creates a distribution certificate (new key + CSR) and an App Store provisioning
         profile through the App Store Connect API, imports them into a temporary keychain
         and writes their ids to $RUNNER_TEMP/signing.json.
cleanup: revokes that certificate and deletes the profile, so each run leaves nothing behind
         (App Store builds already uploaded stay valid).

Needs ASC_KEY_ID, ASC_ISSUER_ID, the .p8 at ASC_KEY_PATH, BUNDLE_ID, RUNNER_TEMP.
"""

import base64
import json
import os
import subprocess
import sys
import time
import urllib.request
import uuid

import jwt
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

API = "https://api.appstoreconnect.apple.com/v1"
TEMP = os.environ["RUNNER_TEMP"]
STATE = os.path.join(TEMP, "signing.json")
KEYCHAIN = os.path.join(TEMP, "signing.keychain-db")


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


def call(method: str, path: str, body: dict | None = None) -> dict:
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
        sys.exit(f"App Store Connect {method} {path} failed: {e.code} {detail}")


def sh(*args: str) -> None:
    # On failure only the command name is reported, so no password reaches the log.
    if subprocess.run(args).returncode != 0:
        sys.exit(f"{args[0]} {args[1]} failed.")


def setup() -> None:
    bundle = os.environ["BUNDLE_ID"]
    found = call("GET", f"/bundleIds?filter[identifier]={bundle}&limit=200")["data"]
    ids = [b["id"] for b in found if b["attributes"]["identifier"] == bundle]
    if not ids:
        sys.exit(f"Bundle id {bundle} is not registered in the developer account.")
    # The app declares Game Center (App.entitlements), so the App ID and profile must carry it.
    caps = call("GET", f"/bundleIds/{ids[0]}/bundleIdCapabilities")["data"]
    if not any(c["attributes"].get("capabilityType") == "GAME_CENTER" for c in caps):
        call(
            "POST",
            "/bundleIdCapabilities",
            {
                "data": {
                    "type": "bundleIdCapabilities",
                    "attributes": {"capabilityType": "GAME_CENTER"},
                    "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": ids[0]}}},
                }
            },
        )
        print("Enabled Game Center on the App ID.")

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    csr = (
        x509.CertificateSigningRequestBuilder()
        .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "CI Distribution")]))
        .sign(key, hashes.SHA256())
    )
    csr_pem = csr.public_bytes(serialization.Encoding.PEM).decode()
    cert = call(
        "POST",
        "/certificates",
        {"data": {"type": "certificates", "attributes": {"certificateType": "DISTRIBUTION", "csrContent": csr_pem}}},
    )["data"]
    cert_der = base64.b64decode(cert["attributes"]["certificateContent"])
    state = {"certificate": cert["id"]}
    with open(STATE, "w") as f:
        json.dump(state, f)

    name = f"CI App Store {os.environ.get('GITHUB_RUN_ID', uuid.uuid4().hex[:8])}"
    profile = call(
        "POST",
        "/profiles",
        {
            "data": {
                "type": "profiles",
                "attributes": {"name": name, "profileType": "IOS_APP_STORE"},
                "relationships": {
                    "bundleId": {"data": {"type": "bundleIds", "id": ids[0]}},
                    "certificates": {"data": [{"type": "certificates", "id": cert["id"]}]},
                },
            }
        },
    )["data"]
    state.update(profile=profile["id"], profileName=name, profileUuid=profile["attributes"]["uuid"])
    with open(STATE, "w") as f:
        json.dump(state, f)

    folder = os.path.expanduser("~/Library/MobileDevice/Provisioning Profiles")
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, f"{profile['attributes']['uuid']}.mobileprovision"), "wb") as f:
        f.write(base64.b64decode(profile["attributes"]["profileContent"]))

    password = uuid.uuid4().hex
    p12 = pkcs12.serialize_key_and_certificates(
        b"ci",
        key,
        x509.load_der_x509_certificate(cert_der),
        None,
        # macOS `security import` only reads the older PKCS#12 encryption (3DES, SHA-1 MAC).
        serialization.PrivateFormat.PKCS12.encryption_builder()
        .kdf_rounds(50000)
        .key_cert_algorithm(pkcs12.PBES.PBESv1SHA1And3KeyTripleDESCBC)
        .hmac_hash(hashes.SHA1())
        .build(password.encode()),
    )
    p12_path = os.path.join(TEMP, "signing.p12")
    with open(p12_path, "wb") as f:
        f.write(p12)
    sh("security", "create-keychain", "-p", password, KEYCHAIN)
    sh("security", "set-keychain-settings", "-lut", "21600", KEYCHAIN)
    sh("security", "unlock-keychain", "-p", password, KEYCHAIN)
    sh("security", "import", p12_path, "-k", KEYCHAIN, "-P", password, "-T", "/usr/bin/codesign", "-T", "/usr/bin/security")
    sh("security", "set-key-partition-list", "-S", "apple-tool:,apple:,codesign:", "-s", "-k", password, KEYCHAIN)
    existing = subprocess.run(
        ["security", "list-keychains", "-d", "user"], capture_output=True, text=True, check=True
    ).stdout.split()
    sh("security", "list-keychains", "-d", "user", "-s", KEYCHAIN, *[k.strip('"') for k in existing])
    os.remove(p12_path)

    with open(os.environ["GITHUB_ENV"], "a") as f:
        f.write(f"PROFILE_NAME={name}\n")
    print(f"Signing ready: certificate {cert['id']}, profile '{name}'.")


def cleanup() -> None:
    if not os.path.exists(STATE):
        return
    with open(STATE) as f:
        state = json.load(f)
    if state.get("profile"):
        call("DELETE", f"/profiles/{state['profile']}")
    if state.get("certificate"):
        call("DELETE", f"/certificates/{state['certificate']}")
    subprocess.run(["security", "delete-keychain", KEYCHAIN], check=False)
    print("Temporary certificate and profile removed.")


if __name__ == "__main__":
    {"setup": setup, "cleanup": cleanup}[sys.argv[1]]()
