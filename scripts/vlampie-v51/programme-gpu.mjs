const origin='https://milo-staging.dgwebservices.nl';
const fullShow='25adab81-caf4-4f25-b6c0-2cc3a30ba93a';
// The first recording and earlier R1–R4 senders retain their measured setup.
// This candidate was probed on the existing NVIDIA RunPod before live use.
export function programmeGpuArguments(config){
 return config?.origin===origin&&config?.gameId===fullShow?['--enable-gpu','--use-angle=gl-egl']:[];
}
export async function inspectProgrammeGpu(page){
 return page.evaluate(()=>{
  const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2');
  const extension=gl?.getExtension('WEBGL_debug_renderer_info');
  const result={version:1,webGL:!!gl,vendor:extension?gl.getParameter(extension.UNMASKED_VENDOR_WEBGL):null,renderer:extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):null,userAgent:navigator.userAgent};
  gl?.getExtension('WEBGL_lose_context')?.loseContext();return result;
 });
}
