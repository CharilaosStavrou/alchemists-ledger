"""
Fetches everything that the art is built from, into one folder. About three minutes and 3 GB.
usage: python3 art/fetch.py <folder>
Makes: blender-5.2.6-linux-x64 (with MPFB), ktx, mh (MakeHuman packs), anim (Quaternius), originals (Poly Haven, as named in CREDITS.md).
"""
import concurrent.futures as cf, json, os, re, shutil, subprocess, sys, urllib.request, zipfile

ROOT = os.path.abspath(sys.argv[1])
DL = f'{ROOT}/dl'
HERE = os.path.dirname(os.path.abspath(__file__))
PACKS = ['asset_packs/skins02/skins02_cc0', 'asset_packs/suits02/suits02_cc0', 'asset_packs/gloves01/gloves01_cc0', 'asset_packs/shoes01/shoes01_cc0', 'asset_packs/pants01/pants01_cc0',
         'asset_packs/bodyparts05/bodyparts05_cc0', 'functional/faceunits01', 'asset_packs/makehuman_system_assets/makehuman_system_assets_cc0']
MORE = ['wooden_stool_01', 'weed_plant_02']


def ask(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=120)


def get(url, to):
    if os.path.exists(to) and os.path.getsize(to):
        return to
    os.makedirs(os.path.dirname(to), exist_ok=True)
    for tries in range(4):
        try:
            with ask(url) as r, open(to + '.part', 'wb') as f:
                shutil.copyfileobj(r, f)
            os.rename(to + '.part', to)
            return to
        except OSError as e:
            wrong = e
    raise SystemExit(f'{url}: {wrong}')


def haven(name):
    f = json.load(ask(f'https://api.polyhaven.com/files/{name}'))
    out = f'{ROOT}/originals/{name}'
    # Plain surfaces come as gltf too. Only real models come as fbx.
    if 'fbx' in f:
        g = f['gltf']['1k']['gltf']
        return [(g['url'], f'{out}/{name}.gltf')] + [(i['url'], f'{out}/{p}') for p, i in g['include'].items()]
    jobs = []
    for kind, keys in {'diff': ['Diffuse', 'diff', 'coll1'], 'nor': ['nor_gl'], 'arm': ['arm'], 'disp': ['Displacement']}.items():
        e = f[next(k for k in keys if k in f)]['2k']
        ext = 'png' if kind == 'disp' and 'png' in e else 'jpg' if 'jpg' in e else 'png'
        jobs.append((e[ext]['url'], f'{out}/{kind}.{ext}'))
    return jobs


os.makedirs(DL, exist_ok=True)
with cf.ThreadPoolExecutor(6) as pool:
    blender = pool.submit(get, 'https://download.blender.org/release/Blender5.2/blender-5.2.6-linux-x64.tar.xz', f'{DL}/blender.tar.xz')
    ktx = pool.submit(get, 'https://github.com/KhronosGroup/KTX-Software/releases/download/v4.4.2/KTX-Software-4.4.2-Linux-x86_64.tar.bz2', f'{DL}/ktx.tar.bz2')
    listed = json.load(ask('https://extensions.blender.org/api/v1/extensions/?blender_version=5.2.0'))['data']
    mpfb = pool.submit(get, next(e['archive_url'] for e in listed if e['id'] == 'mpfb'), f'{DL}/mpfb.zip')
    packs = {p: pool.submit(get, f'https://files.makehumancommunity.org/{p}.zip', f'{DL}/{p.split("/")[-1]}.zip') for p in PACKS}
    anims = {a: pool.submit(get, f'https://opengameart.org/sites/default/files/{a}.zip', f'{DL}/{a}.zip') for a in ('universal_animation_librarystandard', 'universal_animation_library_2standard')}
    names = sorted(set(re.findall(r'polyhaven\.com/a/([A-Za-z0-9_]+)', open(f'{HERE}/../CREDITS.md').read())) | set(MORE))
    for jobs in pool.map(haven, names):
        for job in jobs:
            pool.submit(get, *job)
for p, f in packs.items():
    zipfile.ZipFile(f.result()).extractall(f'{ROOT}/mh/{p.split("/")[-1].replace("_cc0", "")}')
for a, f in anims.items():
    zipfile.ZipFile(f.result()).extractall(f'{ROOT}/anim/{a}')
os.makedirs(f'{ROOT}/ktx', exist_ok=True)
subprocess.run(['tar', '-xf', blender.result(), '-C', ROOT], check=True)
subprocess.run(['tar', '-xf', ktx.result(), '-C', f'{ROOT}/ktx'], check=True)
subprocess.run([f'{ROOT}/blender-5.2.6-linux-x64/blender', '--background', '--command', 'extension', 'install-file', '--repo', 'user_default', '--enable', mpfb.result()], check=True)
print('all there:', len(names), 'things from Poly Haven')
