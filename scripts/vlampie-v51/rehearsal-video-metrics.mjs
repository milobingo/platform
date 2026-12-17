const counter=value=>Number.isSafeInteger(value)&&value>=0?value:null;
/** Browser compositor counters are independent of observed rVFC callbacks and
 * pixel timecodes. A skipped callback is never labelled a dropped video frame. */
export function v51VideoMetrics(previous,metadata,video){
 let quality=null;try{quality=video?.getVideoPlaybackQuality?.()||null;}catch{}
 const presentedFrames=counter(metadata?.presentedFrames),totalVideoFrames=counter(quality?.totalVideoFrames),droppedVideoFrames=counter(quality?.droppedVideoFrames),corruptedVideoFrames=counter(quality?.corruptedVideoFrames);
 const delta=(key,value)=>value!==null&&Number.isSafeInteger(previous?.[key])&&value>=previous[key]?value-previous[key]:null;
 const presentedFramesDelta=delta('presentedFrames',presentedFrames);
 return {presentedFrames,presentedFramesDelta,missedCallbackFrames:presentedFramesDelta===null?null:Math.max(0,presentedFramesDelta-1),presentedCounterReset:presentedFrames!==null&&Number.isSafeInteger(previous?.presentedFrames)&&presentedFrames<previous.presentedFrames,totalVideoFrames,totalVideoFramesDelta:delta('totalVideoFrames',totalVideoFrames),droppedVideoFrames,droppedVideoFramesDelta:delta('droppedVideoFrames',droppedVideoFrames),corruptedVideoFrames,playbackCounterReset:totalVideoFrames!==null&&Number.isSafeInteger(previous?.totalVideoFrames)&&totalVideoFrames<previous.totalVideoFrames};
}
