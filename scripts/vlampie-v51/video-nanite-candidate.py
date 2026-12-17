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



def create_bubble_material(unreal):
    path = '/Game/DuindorpLive/V51/M_BubbleGlass'
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        # A failed commandlet may already have saved this new, separate asset.
        # Reuse only its actual recorded bytes, without touching its graph.
        request = json.loads((CANDIDATE.parent / 'candidate-request.json').read_text())
        file = CANDIDATE / 'Content/DuindorpLive/V51/M_BubbleGlass.uasset'
        if hashlib.sha256(file.read_bytes()).hexdigest() != request.get('existingBubbleMaterialSha256'):
            raise ValueError('Refuse to replace an unrecorded candidate bubble material')
        return path
    material = unreal.AssetToolsHelpers.get_asset_tools().create_asset('M_BubbleGlass', '/Game/DuindorpLive/V51', unreal.Material, unreal.MaterialFactoryNew())
    if not material:
        raise ValueError('Cannot create the separate soap-bubble glass material')
    material.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT)
    material.set_editor_property('two_sided', True)
    library = unreal.MaterialEditingLibrary
    tint = library.create_material_expression(material, unreal.MaterialExpressionVectorParameter, -650, -200)
    tint.set_editor_property('parameter_name', 'BubbleTint')
    tint.set_editor_property('default_value', unreal.LinearColor(.4, .8, 1, 1))
    fresnel = library.create_material_expression(material, unreal.MaterialExpressionFresnel, -650, 200)
    def scalar(value, x, y):
        node = library.create_material_expression(material, unreal.MaterialExpressionConstant, x, y)
        node.set_editor_property('r', value)
        return node
    rim = library.create_material_expression(material, unreal.MaterialExpressionMultiply, -420, 200)
    library.connect_material_expressions(fresnel, '', rim, 'A')
    library.connect_material_expressions(scalar(.6, -650, 350), '', rim, 'B')
    opacity = library.create_material_expression(material, unreal.MaterialExpressionAdd, -210, 200)
    library.connect_material_expressions(rim, '', opacity, 'A')
    library.connect_material_expressions(scalar(.025, -420, 420), '', opacity, 'B')
    library.connect_material_property(tint, '', unreal.MaterialProperty.MP_BASE_COLOR)
    library.connect_material_property(opacity, '', unreal.MaterialProperty.MP_OPACITY)
    library.connect_material_property(scalar(.06, -210, -40), '', unreal.MaterialProperty.MP_ROUGHNESS)
    library.connect_material_property(scalar(.85, -210, -120), '', unreal.MaterialProperty.MP_SPECULAR)
    library.connect_material_property(scalar(1.02, -210, -200), '', unreal.MaterialProperty.MP_REFRACTION)
    library.recompile_material(material)
    if not unreal.EditorAssetLibrary.save_loaded_asset(material, only_if_is_dirty=False):
        raise ValueError('The actual bubble material did not save')
    return path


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
    static_prefixes = ['/Game/DuindorpLive/Meshes/SM_', '/Game/DuindorpLive/V6StageHeads/SM_', '/Game/DuindorpLive/V7Decor/SM_']
    if request.get('casterGroup') != 'static-studio' or not isinstance(assets, list) or not 1 <= len(assets) <= 128 or len(set(assets)) != len(assets) or any(not ASSET.fullmatch(a) or not any(a.startswith(prefix) for prefix in static_prefixes) for a in assets):
        raise ValueError('Explicit bounded studio asset catalog required')
    before = request['sourceContentSha256']
    for asset in assets:
        relative = 'Content/' + asset.split('.', 1)[0].removeprefix('/Game/') + '.uasset'
        file = CANDIDATE / relative
        if file.is_symlink() or hashlib.sha256(file.read_bytes()).hexdigest() != before.get(relative):
            raise ValueError('Candidate source content differs before conversion')
    bubble_material = create_bubble_material(unreal)
    results = []
    for asset in assets:
        mesh = unreal.load_asset(asset)
        if not isinstance(mesh, unreal.StaticMesh):
            raise ValueError('Requested asset is not a static mesh')
        # UE 5.9 commandlets do not instantiate StaticMeshEditorSubsystem.
        # The pinned Engine/StaticMesh.h exposes this EditAnywhere property;
        # set_editor_property emits the normal PostEditChange rebuild.
        settings = mesh.get_editor_property('nanite_settings')
        settings.set_editor_property('enabled', True)
        # Preserve source triangles and high precision; retain the complete
        # fallback mesh. This is a render-path candidate, not an LOD reduction.
        for key, value in {'keep_percent_triangles': 1.0, 'trim_relative_error': 0.0,
                           'fallback_percent_triangles': 1.0, 'fallback_relative_error': 0.0,
                           'position_precision': 10, 'normal_precision': 16,
                           'explicit_tangents': True, 'tangent_precision': 16}.items():
            settings.set_editor_property(key, value)
        settings.set_editor_property('fallback_target', unreal.NaniteFallbackTarget.PERCENT_TRIANGLES)
        settings.set_editor_property('generate_fallback', unreal.NaniteGenerateFallback.ENABLED)
        mesh.set_editor_property('nanite_settings', settings)
        if not unreal.EditorAssetLibrary.save_loaded_asset(mesh, only_if_is_dirty=False):
            raise ValueError('The candidate asset could not be saved')
        applied = mesh.get_editor_property('nanite_settings')
        results.append({'asset': asset, 'enabled': applied.get_editor_property('enabled'),
                        'keepPercentTriangles': applied.get_editor_property('keep_percent_triangles'),
                        'trimRelativeError': applied.get_editor_property('trim_relative_error'),
                        'fallbackPercentTriangles': applied.get_editor_property('fallback_percent_triangles'),
                        'fallbackRelativeError': applied.get_editor_property('fallback_relative_error'),
                        'positionPrecision': applied.get_editor_property('position_precision'),
                        'normalPrecision': applied.get_editor_property('normal_precision'),
                        'explicitTangents': applied.get_editor_property('explicit_tangents'),
                        'tangentPrecision': applied.get_editor_property('tangent_precision')})
        unreal.log('V51_NANITE_ASSET_BUILT ' + str(len(results)) + ' ' + asset)
    receipt = {'version': 1, 'at': int(time.time() * 1000), 'candidateOnly': True,
               'renderQualityQualified': False, 'shadowCastingChanged': False,
               'lightsChanged': False, 'originalProjectModified': False, 'bubbleMaterial': bubble_material,
               'scriptSha256': hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
               'casterGroup': 'static-studio', 'excludedEngineAssets': request.get('excludedEngineAssets', []),
               'preservedOtherCasterAssets': request.get('preservedOtherCasterAssets', []), 'results': results}
    target = CANDIDATE.parent / 'candidate-build-receipt.json'
    with target.open('x') as out:
        json.dump(receipt, out, indent=2)
    target.chmod(0o600)
    unreal.log('V51_NANITE_CANDIDATE_BUILT ' + str(len(results)))


if __name__ == '__main__':
    main()
