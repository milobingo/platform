#!/usr/bin/env python3
"""Run inside Unreal Editor Python, only in the separate V5.1 Nanite candidate.

This builds actual Nanite data; it neither disables shadowcasters nor changes
studio lighting. The original source and the first V5.1 Plingo build stay intact.
No network, programme, game, consent or audio API is called.
"""
import hashlib
import json
import pathlib
import re
import time

CANDIDATE = pathlib.Path('/tmp/vlampie-v51-nanite-candidate-20261216/project')
ASSET = re.compile(r'^/Game/DuindorpLive/(?:[A-Za-z0-9_]+/)*([A-Za-z0-9_]+)\.\1$')


def main():
    import unreal
    actual = pathlib.Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())).resolve()
    if actual != CANDIDATE or CANDIDATE.is_symlink():
        raise ValueError('Only the separately copied V5.1 candidate project can be modified')
    request_path = CANDIDATE.parent / 'candidate-request.json'
    request = json.loads(request_path.read_text())
    if request.get('version') != 1 or request.get('originalProjectModified') is not False or request.get('shadowCastingChanged') is not False:
        raise ValueError('A source-preserving explicit candidate request is required')
    assets = request.get('assets')
    if not isinstance(assets, list) or not 1 <= len(assets) <= 128 or len(set(assets)) != len(assets) or any(not ASSET.fullmatch(a) for a in assets):
        raise ValueError('Explicit bounded studio asset catalog required')
    before = request['sourceContentSha256']
    for asset in assets:
        relative = 'Content/' + asset.split('.', 1)[0].removeprefix('/Game/') + '.uasset'
        file = CANDIDATE / relative
        if file.is_symlink() or hashlib.sha256(file.read_bytes()).hexdigest() != before.get(relative):
            raise ValueError('Candidate source content differs before conversion')
    subsystem = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    results = []
    for asset in assets:
        mesh = unreal.load_asset(asset)
        if not isinstance(mesh, unreal.StaticMesh):
            raise ValueError('Requested asset is not a static mesh')
        settings = subsystem.get_nanite_settings(mesh)
        settings.set_editor_property('enabled', True)
        # Preserve source triangles and high precision; retain the complete
        # fallback mesh. This is a render-path candidate, not an LOD reduction.
        for key, value in {'keep_percent_triangles': 1.0, 'trim_relative_error': 0.0,
                           'fallback_percent_triangles': 1.0, 'fallback_relative_error': 0.0,
                           'position_precision': 10, 'normal_precision': 16,
                           'explicit_tangents': True, 'tangent_precision': 16}.items():
            settings.set_editor_property(key, value)
        settings.set_editor_property('fallback_target', unreal.NaniteFallbackTarget.PERCENT_TRIANGLES)
        subsystem.set_nanite_settings(mesh, settings, True)
        if not unreal.EditorAssetLibrary.save_loaded_asset(mesh, only_if_is_dirty=False):
            raise ValueError('The candidate asset could not be saved')
        applied = subsystem.get_nanite_settings(mesh)
        results.append({'asset': asset, 'enabled': applied.get_editor_property('enabled'),
                        'keepPercentTriangles': applied.get_editor_property('keep_percent_triangles'),
                        'trimRelativeError': applied.get_editor_property('trim_relative_error'),
                        'fallbackPercentTriangles': applied.get_editor_property('fallback_percent_triangles')})
    receipt = {'version': 1, 'at': int(time.time() * 1000), 'candidateOnly': True,
               'renderQualityQualified': False, 'shadowCastingChanged': False,
               'lightsChanged': False, 'originalProjectModified': False, 'results': results}
    target = CANDIDATE.parent / 'candidate-build-receipt.json'
    with target.open('x') as out:
        json.dump(receipt, out, indent=2)
    target.chmod(0o600)
    unreal.log('V51_NANITE_CANDIDATE_BUILT ' + str(len(results)))


if __name__ == '__main__':
    main()
