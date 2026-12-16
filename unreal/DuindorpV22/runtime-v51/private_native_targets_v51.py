"""V5.1-only runtime allowlist. It never grants access or edits old V5 targets."""
import json
import pathlib
import re

_DATA = json.loads(pathlib.Path(__file__).with_name('private-native-targets.json').read_text())
_IDS = ['d4d434d0-1339-475c-b207-36c41fbbb735', '25adab81-caf4-4f25-b6c0-2cc3a30ba93a']
_MARKERS = ['1a01ef1f-20c2-4bab-bcdb-744dde6cd6c2', 'c5b67543-005d-42cc-9b80-1c0c36305683']
_RUNTIMES = ['/tmp/vlampie-v51-staging-plingo-20261216', '/tmp/vlampie-v51-staging-full-show-20261216']
if (_DATA.get('version') != 1 or _DATA.get('profile') != 'vlampie-v51-private-staging' or
    _DATA.get('origin') != 'https://milo-staging.dgwebservices.nl' or
    _DATA.get('ownerId') != '23258f80-b4b4-490b-84a3-81cf5ae0416e' or
    not re.fullmatch(r'[a-f0-9]{64}', _DATA.get('nativeBuildSha256') or '') or
    [v.get('gameId') for v in _DATA.get('targets', [])] != _IDS or
    [v.get('marker') for v in _DATA.get('targets', [])] != _MARKERS or
    [v.get('runtime') for v in _DATA.get('targets', [])] != _RUNTIMES):
    raise ValueError('The verified V5.1 native build/target companion is absent or altered')
BUILD = _DATA['nativeBuildSha256']


def native_target_v51(runtime):
    path = pathlib.Path(runtime)
    if path.resolve() != path:
        raise ValueError('A canonical exact V5.1 runtime is required')
    for value in _DATA['targets']:
        if str(path) == value['runtime']:
            return {**value, 'nativeBuildSha256': BUILD, 'ownerId': _DATA['ownerId'], 'origin': _DATA['origin']}
    raise ValueError('This is not one of the two new private V5.1 staging runtimes')
