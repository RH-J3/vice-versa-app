# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The two ends of a live update (engine/extras_live.py), made by the workflow that makes the downloads:

  python3 extras-tools/live_pack.py stamp            writes engine/live-build.json, before anything is packaged: the
                                                     build number, commit and repository a download was made from. Only
                                                     a copy with this file looks for newer versions
  python3 extras-tools/live_pack.py pack <folder>    writes head.json, list-<build>.json.gz and files-<build>.zip for
                                                     that stamp into <folder>, once the downloads have been tried

The build number counts the commits that changed the app itself, so the whole history has to be there (fetch-depth: 0),
and a change to a test or to the workflow is no new version. The files are the ones git knows; nothing that only lies in
the folder gets in. The notes of a version are the titles of those commits."""
import datetime
import gzip
import hashlib
import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'engine'))

import extras_live
import extras_livestart

NOTES = 60                           # titles kept in head.json: a copy further behind sees the newest of them
STAMP = ROOT / 'engine' / extras_livestart.STAMP
APP = ('engine', 'ui', 'vendor', *sorted(extras_live.TOP))      # what the app is made of: its folders, and the texts beside them


def git(*args, root=ROOT):
    return subprocess.run(['git', '-C', str(root), *args], check=True, capture_output=True).stdout.decode('utf-8')


def listed(root=ROOT):
    """The app's own files, as git holds them."""
    names = git('ls-files', '-z', '--', *APP, root=root).split('\0')
    names = [n for n in names if n and (root / n).is_file()]
    bad = [n for n in names if not extras_live.safe(n)]
    if bad:
        raise SystemExit('a name or a kind of file an update never brings: %s' % ', '.join(bad[:5]))
    return names


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def python_side(names, root=ROOT):
    """One number for everything that needs a restart: the engine, vendor/ and requirements.txt."""
    part = sorted(n for n in names if n.startswith(('engine/', 'vendor/')) or n == 'requirements.txt')
    return hashlib.sha256(''.join('%s  %s\n' % (sha(root / n), n) for n in part).encode()).hexdigest()


def version(root=ROOT):
    return re.search(r"^VERSION = '([^']+)'", (root / 'engine' / 'app.py').read_text('utf-8'), re.M).group(1)


def repository(root=ROOT):
    """"<owner>/<name>": the one the workflow runs in, else where this checkout came from."""
    r = os.environ.get('GITHUB_REPOSITORY')
    if not r:
        m = re.search(r'[/:]([^/:\s]+/[^/\s]+?)(?:\.git)?\s*$', git('remote', 'get-url', 'origin', root=root))
        r = m.group(1) if m else ''
    if not extras_live.REPO_RE.fullmatch(r):
        raise SystemExit('which repository is this? %r' % r)
    return r


def build(commit='HEAD', root=ROOT):
    """The build number of a commit."""
    return int(git('rev-list', '--count', '--full-history', commit, '--', *APP, root=root))


def stamp(root=ROOT):
    """The build stamp of this checkout."""
    if git('rev-parse', '--is-shallow-repository', root=root).strip() == 'true':
        raise SystemExit('the build number needs the whole history (actions/checkout with fetch-depth: 0)')
    names = [n for n in listed(root) if n != 'engine/' + extras_livestart.STAMP]
    return {'build': build(root=root), 'commit': git('rev-parse', 'HEAD', root=root).strip(),
            'version': version(root), 'frame': extras_livestart.FRAME, 'repo': repository(root),
            'engine': python_side(names, root)}


def notes(root=ROOT):
    """[[build, title], ...], newest first."""
    titles = git('log', '--first-parent', '--no-merges', '-n', str(NOTES), '--format=%H%x00%s', 'HEAD', '--', *APP, root=root).splitlines()
    out = []
    for line in titles:
        commit, title = line.split('\0', 1)
        out.append([build(commit, root), title.strip()])
    return out


def pack(out, root=ROOT):
    """Write the three files into out. The stamp's own numbers, so they fit the downloads made with it."""
    s = json.loads((root / 'engine' / extras_livestart.STAMP).read_text('utf-8'))
    if s['commit'] != git('rev-parse', 'HEAD', root=root).strip():
        raise SystemExit('engine/%s is from another commit' % extras_livestart.STAMP)
    names = sorted(set(listed(root)) | {'engine/' + extras_livestart.STAMP})
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    zipped = out / ('files-%d.zip' % s['build'])
    rows = []
    with zipfile.ZipFile(zipped, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n in names:
            info = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0))       # the same files make the same pack
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, (root / n).read_bytes())
        infos = {i.filename: i for i in z.infolist()}
    with open(zipped, 'rb') as f:
        for n in names:
            i = infos[n]
            f.seek(i.header_offset + 26)
            a, b = (int.from_bytes(f.read(2), 'little') for _ in range(2))
            rows.append([n, i.file_size, sha(root / n), i.header_offset + 30 + a + b, i.compress_size, i.compress_type])
    raw = gzip.compress(json.dumps({'format': extras_live.FORMAT, 'build': s['build'], 'files': rows},
                                   separators=(',', ':')).encode('utf-8'), 9, mtime=0)
    (out / ('list-%d.json.gz' % s['build'])).write_bytes(raw)
    when = datetime.datetime.fromtimestamp(int(git('log', '-1', '--format=%ct', root=root)), datetime.timezone.utc)
    head = {'format': extras_live.FORMAT, **{k: s[k] for k in ('build', 'commit', 'version', 'frame', 'engine')},
            'date': when.strftime('%Y-%m-%dT%H:%M:%SZ'),
            'list': {'name': 'list-%d.json.gz' % s['build'], 'size': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()},
            'pack': {'name': zipped.name, 'size': zipped.stat().st_size}, 'notes': notes(root)}
    raw_head = (json.dumps(head, ensure_ascii=False, indent=1) + '\n').encode('utf-8')
    extras_live.read_list(raw, extras_live.read_head(raw_head))        # what the app will do with it, before it is out
    (out / 'head.json').write_bytes(raw_head)
    return head


def main(argv):
    if argv[:1] == ['stamp'] and len(argv) == 1:
        s = stamp()
        STAMP.write_text(json.dumps(s, indent=1) + '\n', 'utf-8')
        print('build %(build)d of %(repo)s, on %(version)s' % s)
    elif argv[:1] == ['pack'] and len(argv) == 2:
        h = pack(argv[1])
        print('build %d: %.1f MB, %d titles' % (h['build'], h['pack']['size'] / 1e6, len(h['notes'])))
    else:
        raise SystemExit(__doc__)


if __name__ == '__main__':
    main(sys.argv[1:])
