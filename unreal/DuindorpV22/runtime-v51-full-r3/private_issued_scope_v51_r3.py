"""Validate the future ordinary R3 installation/adoption, without issuing it."""
import re
GAME = 'fe57ac30-6154-4f65-8c5a-59709715438b'
MARKER = 'b2a9ee00-4733-4992-b3c3-497dc70d7112'
OWNER = '23258f80-b4b4-490b-84a3-81cf5ae0416e'
ORIGIN = 'https://milo-staging.dgwebservices.nl'
BUILD = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
UUID = re.compile(r'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')

def validate_r3_issued_scope(scope, metadata, now):
    if not isinstance(scope, dict) or type(now) is not int:
        raise ValueError('Actual issued R3 scope required')
    if any(scope.get(k) != v for k, v in {'version': 1, 'gameId': GAME, 'marker': MARKER, 'ownerId': OWNER, 'origin': ORIGIN}.items()):
        raise ValueError('Only the separately issued R3 fixture is accepted')
    start, end, generation = scope.get('installedAt'), scope.get('expiresAt'), scope.get('generation')
    if type(start) is not int or type(end) is not int or end != start + 14400000 or start > now + 500 or not now + 30000 < end or type(generation) is not int or generation < 1 or not all(UUID.fullmatch(scope.get(k) or '') for k in ['clientId', 'instanceId']):
        raise ValueError('Original four-hour installation and actual authority tuple required')
    if not isinstance(metadata, dict) or any(metadata.get(k) != v for k, v in {'version': 1, 'gameId': GAME, 'ownerId': OWNER, 'origin': ORIGIN, 'nativeBuildSha256': BUILD, 'generation': generation, 'expiresAt': end}.items()) or metadata.get('fixtureMarker', metadata.get('marker')) != MARKER or not UUID.fullmatch(metadata.get('engineId') or ''):
        raise ValueError('Actual adoption must match the original issued R3 scope')
    return metadata
