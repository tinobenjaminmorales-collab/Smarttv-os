#!/usr/bin/env bash
# Genera app/src/main/assets/bundled/manifest.json con la huella SHA-256, el tamaño,
# el paquete y la versión de cada APK incluido. SmartLife OS se niega a instalar
# un APK incluido si su huella no coincide (ver OsBridge.installBundled).
set -euo pipefail
dir=app/src/main/assets/bundled
bt=$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)
tool="${bt}aapt"
[ -x "$tool" ] || tool="${bt}aapt2"
python3 - "$dir" "$tool" <<'PY'
import hashlib, json, os, re, subprocess, sys
d, tool = sys.argv[1], sys.argv[2]
out = {}
for n in sorted(os.listdir(d)):
    if not n.endswith('.apk'):
        continue
    p = os.path.join(d, n)
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    b = subprocess.run([tool, 'dump', 'badging', p], capture_output=True, text=True).stdout
    m = re.search(r"package: name='([^']+)' versionCode='(\d+)' versionName='([^']*)'", b)
    if not m:
        sys.exit('No se pudo leer el paquete de ' + n)
    out[n] = {'sha256': h.hexdigest(), 'size': os.path.getsize(p), 'pkg': m.group(1), 'code': int(m.group(2)), 'ver': m.group(3)}
with open(os.path.join(d, 'manifest.json'), 'w') as f:
    json.dump(out, f, indent=1)
print(json.dumps(out, indent=1))
PY
