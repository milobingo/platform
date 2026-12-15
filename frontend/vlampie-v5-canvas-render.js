// Only the already authorised local programme capture can hold this lease.
// Keep a real 2D frame each second for output receipts and a fresh fallback.
const canvases=new WeakMap();
export function registerProgrammeCanvas(canvas){
 const state={frames:0,lastAt:-Infinity,holds:new Set(),waiters:new Set(),disposed:false};canvases.set(canvas,state);
 return ()=>{state.disposed=true;for(const waiter of state.waiters)waiter.reject(Error('De 2D-uitvoer is gesloten.'));state.waiters.clear();if(canvases.get(canvas)===state)canvases.delete(canvas);};
}
export function programmeCanvasMayRender(canvas,at){const state=canvases.get(canvas);return !state?.holds.size||at-state.lastAt>=1000;}
export function programmeCanvasRendered(canvas,at){const state=canvases.get(canvas);if(!state||state.disposed)return;state.frames++;state.lastAt=at;for(const waiter of state.waiters)waiter.resolve(state.frames);state.waiters.clear();}
export function programmeCanvasLease(canvas){
 const state=canvases.get(canvas),holder=Symbol();let released=false;
 if(!state||state.disposed)return null;
 const release=()=>{released=true;state.holds.delete(holder);};
 return {
  background(){if(released||state.disposed)throw Error('De 2D-renderverbinding is verlopen.');state.holds.add(holder);},
  async foreground(){
   if(released||state.disposed)throw Error('De 2D-renderverbinding is verlopen.');state.holds.delete(holder);
   // The next real Stage render must complete before taking 2D on programme.
   await new Promise((resolve,reject)=>{let timer;const clear=fn=>value=>{clearTimeout(timer);state.waiters.delete(waiter);fn(value);};const waiter={resolve:clear(resolve),reject:clear(reject)};state.waiters.add(waiter);timer=setTimeout(()=>waiter.reject(Error('Het verse 2D-uitzendbeeld is nog niet bevestigd.')),1500);});
   if(released||state.disposed||state.holds.size)throw Error('De 2D-uitvoer is intussen gewijzigd.');
  },
  release,
 };
}
