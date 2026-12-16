"""One separately authorised full-show fixture. Never renew a prior grant."""
import json
import pathlib
import re
_DATA = json.loads(pathlib.Path(__file__).with_name('private-native-targets.json').read_text())
_RUNTIME = '/tmp/vlampie-v51-staging-full-show-20261216'
if (_DATA.get('version') != 1 or _DATA.get('profile') != 'vlampie-v51-full-private-staging' or
    _DATA.get('origin') != 'https://milo-staging.dgwebservices.nl' or
    _DATA.get('ownerId') != '23258f80-b4b4-490b-84a3-81cf5ae0416e' or
    not re.fullmatch(r'[a-f0-9]{64}', _DATA.get('nativeBuildSha256') or '') or
    not re.fullmatch(r'[a-f0-9]{64}', _DATA.get('renderAssetManifestSha256') or '') or
    not re.fullmatch(r'[a-f0-9]{64}', _DATA.get('shadowQueuePluginSha256') or '') or
    not re.fullmatch(r'[a-f0-9]{64}', _DATA.get('shadowQueueManifestSha256') or '') or
    _DATA.get('targets') != [{'gameId':'25adab81-caf4-4f25-b6c0-2cc3a30ba93a','marker':'c5b67543-005d-42cc-9b80-1c0c36305683','runtime':_RUNTIME}]):
    raise ValueError('The actual full-show native build/target companion is absent or altered')
BUILD = _DATA['nativeBuildSha256']
ASSETS = _DATA['renderAssetManifestSha256']
PLUGIN = _DATA['shadowQueuePluginSha256']
SHADERS = _DATA['shadowQueueManifestSha256']
def native_target_v51(runtime):
    path = pathlib.Path(runtime)
    if path.resolve() != path or str(path) != _RUNTIME:
        raise ValueError('Only the separate new four-hour full-show runtime is supported')
    return {**_DATA['targets'][0], 'nativeBuildSha256':BUILD, 'ownerId':_DATA['ownerId'], 'origin':_DATA['origin']}
