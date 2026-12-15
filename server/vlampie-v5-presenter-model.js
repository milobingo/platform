// Pure canonical audio-approval fields shared by the operator API and the
// private native/output projection. Never import storage or provider code here.
export const presenterSourceKey=scene=>JSON.stringify([scene.id,scene.text||'',scene.speakerId||'vlampie',scene.studio3d||null]);
export const presenterBinding=draft=>JSON.stringify([1,draft.sceneId,draft.text,draft.voice,draft.speed,draft.emotion,draft.assetId,draft.sourceKey]);
