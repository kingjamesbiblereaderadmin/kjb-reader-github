import base64, os, time
import jwt, requests

key = os.environ["ASC_KEY_P8"]
if not key.lstrip().startswith("-----BEGIN"):
    key = base64.b64decode(key).decode()
t = jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": int(time.time()),
                "exp": int(time.time()) + 600, "aud": "appstoreconnect-v1"},
               key, algorithm="ES256", headers={"kid": os.environ["ASC_KEY_ID"]})
H = {"Authorization": f"Bearer {t}"}
BASE = "https://api.appstoreconnect.apple.com"
APP = os.environ.get("ASC_APP_ID", "6813352869")

r = requests.get(f"{BASE}/v1/apps/{APP}/appStoreVersions", headers=H, params={"limit": 200})
r.raise_for_status()
rows = r.json()["data"]
for v in rows:
    a = v["attributes"]
    print(f'{a.get("platform"):7s} | {a.get("versionString"):10s} | {a.get("appStoreState"):24s} | created {a.get("createdDate")} | id {v["id"]}')
print("total", len(rows))
