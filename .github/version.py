"""Set the public desktop version independently of Cargo's three-part version."""
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
file = root / 'ui/scripts/release.js'
if len(sys.argv) != 2:
    raise SystemExit('Usage: python .github/version.py v1.0.1 | --deb')
if sys.argv[1] == '--deb':
    version = re.search(r"version: '([^']+)'", file.read_text(encoding='utf-8')).group(1)
    print(version.replace('-', '~'))
else:
    version = sys.argv[1].removeprefix('v')
    if not re.fullmatch(r'[0-9]{1,9}(?:\.[0-9]{1,9}){2,3}(?:-(?:alpha|beta|rc)(?:\.?[0-9]{1,9})?)?', version):
        raise SystemExit('Invalid version')
    file.write_text(
        "// Public desktop version. Set with .github/version.py.\n"
        f"window.BurnStudioRelease = {{ version: '{version}', badge: '' }};\n",
        encoding='utf-8')
