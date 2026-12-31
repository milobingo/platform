/*
 * Vlampie B • causal Dutch acoustic visemes.
 * Six weights BEFORE the V22 articulation constraints, in the order
 * jaw, rounded lips, spread lips, bilabial seal, F/V, raised tongue.
 * Source energy only gates silence and gives brief closure context.
 * No word list, transcript, WAV-specific alignment or amplitude-to-jaw curve.
 */
const unit=x=>Math.min(1,Math.max(0,x));
function ramp(x,a,b){const t=unit((x-a)/(b-a));return t*t*(3-2*t);}
const db=x=>10*Math.log10(Math.max(1e-20,x));
const edges=[65,330,530,950,1550,2140,3300,5100,8800];
export const VISEMES=Object.freeze({
  REST:[0,0,0,0,0,0],
  MBP:[0,0,0,1,0,0],
  FV:[.11,0,.14,0,.94,.06],
  SZ:[.12,0,.45,0,.06,.36],
  SJ:[.17,.54,.04,0,.08,.42],
  LNT:[.24,.04,.20,0,.02,.78],
  AA:[.89,.04,.24,0,0,.13],
  EH:[.60,.01,.59,0,0,.12],
  IE:[.32,.01,.91,0,0,.10],
  OO:[.46,.82,.01,0,0,.03],
  OE:[.24,.98,0,0,0,.02],
  UH:[.36,.18,.16,0,0,.17]
});
export class KlankModel {
  constructor(rate){
    if(!Number.isFinite(rate)||rate<16000||rate>192000)throw Error('Ongeldige samplefrequentie');
    this.rate=rate;
    const W=this.width=Math.round(rate*.032);
    const N=this.n=2**Math.ceil(Math.log2(W));
    this.re=new Float64Array(N);this.im=new Float64Array(N);
    this.win=Float64Array.from({length:W},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(W-1)));
    this.co=Float64Array.from({length:N/2},(_,i)=>Math.cos(2*Math.PI*i/N));
    this.si=Float64Array.from({length:N/2},(_,i)=>-Math.sin(2*Math.PI*i/N));
    this.ix=Int32Array.from({length:N},(_,i)=>{let j=0;for(let t=N;t>1;t>>=1){j=(j<<1)|(i&1);i>>=1;}return j;});
    this.bins=edges.map(f=>Math.min(N/2,Math.ceil(f*N/rate)));
    this.bands=new Float64Array(8);
    this.last=new Float64Array(6);
    this.reset();
  }
  reset(){this.last.fill(0);this.peak=-100;this.silent=8;this.label='REST';this.voiced=false;}
  frame(x){
    const W=this.width,N=this.n,i0=x.length-W,R=this.re,I=this.im;
    if(i0<0)throw Error('Te weinig audiosamples');
    let mean=0,power=0;
    for(let i=i0;i<x.length;i++){mean+=x[i];power+=x[i]*x[i];}
    mean/=W;power=power/W-mean*mean;
    const level=db(power);
    if(!Number.isFinite(level)||level<Math.max(-69,this.peak-43)){
      this.peak=Math.max(-100,this.peak-1.6);
      if(++this.silent>=3){this.last.fill(0);this.label='REST';this.voiced=false;return [0,0,0,0,0,0];}
      return this.smooth(this.voiced?'MBP':'REST',this.voiced?VISEMES.MBP:VISEMES.REST,.84);
    }
    const dip=this.peak-level;
    this.silent=0;
    this.peak=Math.max(this.peak-1.45,level);
    I.fill(0);R.fill(0);
    for(let i=0;i<W;i++)R[this.ix[i]]=(x[i+i0]-mean)*this.win[i];
    for(let m=2;m<=N;m*=2){
      const h=m>>1,step=N/m;
      for(let base=0;base<N;base+=m){
        for(let j=0,k=0;j<h;j++,k+=step){
          const a=base+j,b=a+h,cr=this.co[k],ci=this.si[k];
          const r=R[b]*cr-I[b]*ci,s=R[b]*ci+I[b]*cr;
          R[b]=R[a]-r;I[b]=I[a]-s;R[a]+=r;I[a]+=s;
        }
      }
    }
    let total=0,hsum=0,hn=0,logHigh=0;
    const b=this.bands;
    for(let j=0;j<8;j++){
      let pow=0;
      for(let k=this.bins[j];k<this.bins[j+1];k++){
        const a=R[k]*R[k]+I[k]*I[k];pow+=a;
        if(j>=6){logHigh+=Math.log(Math.max(a,1e-20));hsum+=a;hn++;}
      }
      b[j]=pow;total+=pow;
    }
    if(total<1e-12){this.reset();return [0,0,0,0,0,0];}
    const [low,mid,vowel,back,front,high,breath,hiss]=b;
    const rel=a=>db(a/total),ratio=(a,d)=>db((a+1e-12)/(d+1e-12));
    const bright=rel(front+high), midOpen=rel(vowel), backTone=rel(back);
    const slope=ratio(high+front*.72,back+vowel*.10);
    const flat=Math.exp(logHigh/hn)*hn/Math.max(hsum,1e-18);
    const frication=ramp(rel(breath+hiss),-21,-6)*(.35+.65*ramp(flat,.03,.20));
    const sibilant=ramp(rel(breath+hiss),-5,-.35);
    const lowFocus=ramp(ratio(low,mid+vowel+back),2.1,10.6);
    const loss=ramp(dip,.65,6);
    const seal=lowFocus*ramp(bright,-21,-31)*(.81+.19*loss)*(1-ramp(backTone,-30,-16))*(1-frication);
    const narrow=ramp(slope,-3,11)*ramp(bright,-35,-16);
    const round=ramp(-slope,4,19)*ramp(backTone,-30,-12)*(1-ramp(midOpen,-15,-4));
    const open=ramp(midOpen,-23,-5);
    const smile=narrow*(1-.38*open);
    const tongue=ramp(dip,3,11)*ramp(bright,-35,-19)*(1-open)*(.55+.45*lowFocus);
    const weights=[],names=[];
    function add(label,weight){
      if(weight>0){names.push(label);weights.push(weight);}
    }
    const v=(1-frication)*(1-seal), ob=v*(1-tongue);
    add('MBP',seal*(1-frication));
    add('FV',frication*(1-sibilant));
    const sh=ramp(ratio(breath,hiss),-2,7);
    add('SJ',frication*sibilant*sh);
    add('SZ',frication*sibilant*(1-sh));
    add('LNT',v*tongue);
    const frontness=ramp(rel(mid+vowel),-12,-1)*.52+open*.48;
    add('EH',ob*smile*frontness);
    add('IE',ob*smile*(1-frontness));
    const remaining=ob*(1-smile);
    const oo=ramp(rel(mid+vowel),-16,-6);
    add('OO',remaining*round*oo);
    add('OE',remaining*round*(1-oo));
    add('AA',remaining*(1-round)*open);
    add('UH',remaining*(1-round)*(1-open));
    const out=[0,0,0,0,0,0];let mode=0;
    for(let j=0;j<names.length;j++){
      if(weights[j]>weights[mode])mode=j;
      for(let k=0;k<6;k++)out[k]+=weights[j]*VISEMES[names[j]][k];
    }
    this.voiced=frication<.45;
    return this.smooth(names[mode]||'REST',out,seal>.44||frication>.4?.83:.62);
  }
  smooth(label,v,alpha){
    this.label=label;
    const out=[];
    for(let k=0;k<6;k++){
      this.last[k]+=((k===3&&v[k]>.68)?.96:alpha)*(v[k]-this.last[k]);
      out[k]=Math.round(100*unit(this.last[k]));
    }
    return out;
  }
}
