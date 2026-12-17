"""Exact separate full-show fixtures. This never renews a prior grant."""
import json
import pathlib
import re
_DATA = json.loads(pathlib.Path(__file__).with_name('private-native-targets.json').read_text())
_TARGETS = [
    {'gameId':'25adab81-caf4-4f25-b6c0-2cc3a30ba93a','marker':'c5b67543-005d-42cc-9b80-1c0c36305683','runtime':'/tmp/vlampie-v51-staging-full-show-20261216'},
    {'gameId':'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6','marker':'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0','runtime':'/tmp/vlampie-v51-staging-full-show-r2-20261216'}
]
if (_DATA.get('version') != 1 or _DATA.get('profile') != 'vlampie-v51-full-private-staging' or
    _DATA.get('origin') != 'https://milo-staging.dgwebservices.nl' or
    _DATA.get('ownerId') != '23258f80-b4b4-490b-84a3-81cf5ae0416e' or
    not re.fullmatch(r'[a-f0-9]{64}', _DATA.get('nativeBuildSha256') or '') or
    not re.fullmatch(r'[a-f0-9]{64}', _DATA.get('renderAssetManifestSha256') or '') or
    not re.fullmatch(r'[a-f0-9]{64}', _DATA.get('shadowQueuePluginSha256') or '') or
    not re.fullmatch(r'[a-f0-9]{64}', _DATA.get('shadowQueueManifestSha256') or '') or
    _DATA.get('targets') != _TARGETS):
    raise ValueError('The actual full-show native build/target companion is absent or altered')
BUILD = _DATA['nativeBuildSha256']
ASSETS = _DATA['renderAssetManifestSha256']
PLUGIN = _DATA['shadowQueuePluginSha256']
SHADERS = _DATA['shadowQueueManifestSha256']
def native_target_v51(runtime):
    path = pathlib.Path(runtime)
    if path.resolve() != path:
        raise ValueError('Only exact canonical full-show runtime paths are supported')
    for target in _DATA['targets']:
        if str(path) == target['runtime']:
            return {**target, 'nativeBuildSha256':BUILD, 'ownerId':_DATA['ownerId'], 'origin':_DATA['origin']}
    raise ValueError('Only the two separately scoped four-hour full-show runtimes are supported')
