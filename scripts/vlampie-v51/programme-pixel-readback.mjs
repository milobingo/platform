import {decodeFrameTime} from '../load/timecode.mjs';
import {FULL_NATIVE_ORIGIN,fullNativeTarget} from './full-native-targets.mjs';

export const FULL_PROOF_READBACK_PROFILE='vlampie-v51-full-strip-v1';
export function fullProofReadbackAllowed({origin:actualOrigin,publisherIdentity,profile}={}){
 const target=typeof publisherIdentity==='string'&&publisherIdentity.startsWith('programme-')?fullNativeTarget(publisherIdentity.slice(10)):null;
 return actualOrigin===FULL_NATIVE_ORIGIN&&!!target&&publisherIdentity==='programme-'+target.gameId&&profile===FULL_PROOF_READBACK_PROFILE;
}
export function fullProofReadbackConfig(config){
 return config?.origin===FULL_NATIVE_ORIGIN&&!!fullNativeTarget(config?.gameId);
}
const dimensions=source=>[source?.videoWidth??source?.width,source?.videoHeight??source?.height];
const valid=source=>{const [width,height]=dimensions(source);return width===1280&&height===720;};

/** Reads the exact unscaled source row used by the existing CRC reader.
 * Only the caller's1280×1 scratch context is changed; never the programme. */
export function readCroppedProgrammeTime(context,source){
 if(!valid(source))return null;
 context.drawImage(source,0,680,1280,1,0,0,1280,1);
 const pixels=context.getImageData(0,0,1280,1).data;
 const bits=Array.from({length:64},(_,i)=>{const x=(16+i*19+9)*4;return (pixels[x]+pixels[x+1]+pixels[x+2])/3>128?1:0;});
 return decodeFrameTime(bits);
}

/** Preserves the existing source-marker coordinate and thresholds exactly. */
export function readCroppedProgrammeSource(context,source){
 if(!valid(source))return null;
 context.drawImage(source,96,612,1,1,0,0,1,1);
 const pixel=context.getImageData(0,0,1,1).data;
 if(pixel[1]>pixel[0]+35&&pixel[1]>130)return '3d';
 if(pixel[0]>150&&pixel[1]>70&&pixel[0]>pixel[1]+20)return '2d';
 return null;
}
