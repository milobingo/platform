"""Exact companion of the central private-fixture map; grants no access."""
import hashlib
import json
import pathlib

BUILD = 'a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0'
ORIGIN = 'https://milo-staging.dgwebservices.nl'
COMPANION_SHA256 = 'af063442b25d39c83c895af7893e7ce4177ec4b187c49aeabefd4b22a9740c1d'
_here = pathlib.Path(__file__).resolve()
_candidates = [_here.with_name('private-native-targets.json')]
if len(_here.parents) > 3:
    _candidates.append(_here.parents[3] / 'scripts/vlampie-v5/private-native-targets.json')
_path = next((p for p in _candidates if p.is_file() and not p.is_symlink()), None)
if _path is None:
    raise ValueError('Missing pinned private native target companion')
_bytes = _path.read_bytes()
if hashlib.sha256(_bytes).hexdigest() != COMPANION_SHA256:
    raise ValueError('Private native targets differ from the pinned companion')
_data = json.loads(_bytes)
if _data.get('version') != 1 or _data.get('nativeBuildSha256') != BUILD or len(_data.get('targets', [])) != 3:
    raise ValueError('Invalid private native target companion')


def native_game(game_id):
    return next((dict(t) for t in _data['targets'] if t['gameId'] == game_id), None)


def native_target(runtime):
    target = next((dict(t) for t in _data['targets'] if t['runtime'] == str(runtime)), None)
    if target is None or pathlib.Path(target['runtime']) != pathlib.Path(runtime):
        raise ValueError('Only an exact protected native fixture is allowed')
    return target
