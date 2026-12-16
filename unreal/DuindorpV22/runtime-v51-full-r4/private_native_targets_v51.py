"""Only the independent, unissued R4 target. No prior grant can be renewed."""
import json
import pathlib
import re
_DATA = json.loads(pathlib.Path(__file__).with_name('private-native-targets.json').read_text())
_TARGETS = [{'gameId':'6927c706-5b2c-4170-8499-9d9a90af449e','marker':'c8d8db91-117d-4ff4-89f0-7531a088f4e2','runtime':'/tmp/vlampie-v51-staging-full-show-r4-20261216','nativeDirectory':'/dev/shm/vlampie-v51-staging-full-show-r4-20261216/ipc'}]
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
    raise ValueError('Only the independent R4 four-hour full-show runtime is supported')
