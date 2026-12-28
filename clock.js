// Beat clock prototype: fixed 10 ms analysis grid -> tempo by autocorrelation -> phase by pulse correlation -> PLL (never jumps)
export class BeatClock{
  constructor(hop=.01,sec=8){this.hop=hop;this.n=Math.round(sec/hop);this.o=new Float32Array(this.n);this.w=0;this.count=0;this.period=.5;this.phase=0;this.err=0;this.conf=0;this.lastE=[-9,-9,-9];this.cand=0;this.votes=0;this.max=0}
  // energies for one 10 ms hop: low band and mid band (snare / clap)
  push(low,mid){
    const f=(e,i)=>{const l=Math.log(1e-7+e),d=Math.max(0,l-this.lastE[i]);this.lastE[i]+=.5*(l-this.lastE[i]);return Math.min(d,3)}
    const v=f(low,0)+.5*f(mid,1)
    this.o[this.w]=v;this.w=(this.w+1)%this.n;this.count++
    if(this.count%50===0&&this.count*this.hop>3)this.estimate()
  }
  at(i){return this.o[(this.w-1-i+2*this.n)%this.n]} // i hops ago
  estimate(){
    const N=Math.min(this.n,this.count),h=this.hop;let m=0;for(let i=0;i<N;i++)m+=this.at(i);m/=N
    const x=new Float32Array(N);for(let i=0;i<N;i++)x[i]=this.at(i)-m
    let e=1e-9;for(const q of x)e+=q*q
    const ac=l=>{const a=Math.floor(l),f=l-a;let s=0;for(let i=0;i+a+1<N;i++)s+=x[i]*((1-f)*x[i+a]+f*x[i+a+1]);return s/e*N/(N-a)}
    const score=T=>{const l=T/h;return (ac(l)+.5*ac(2*l)+.25*ac(4*l>N*.8?2*l:4*l))*Math.exp(-.5*(Math.log2(T/.52)/.45)**2)}
    let best=0,bT=this.period;for(let bpm=70;bpm<=172;bpm+=.5){const s=score(60/bpm);if(s>best){best=s;bT=60/bpm}}
    const now=score(this.period);this.conf=best
    if(best<.12)return                       // no clear pulse: keep the last tempo
    if(Math.abs(Math.log2(bT/this.period))<.04){this.period+=.35*(bT-this.period);this.votes=0}
    else if(best>1.1*now){if(Math.abs(bT-this.cand)<.02)this.votes++;else{this.cand=bT;this.votes=1};if(this.votes>=3||this.count*h<5){this.period=bT;this.votes=0}}
    // phase: offset (hops ago) whose pulse train collects the most onset energy
    const L=this.period/h;let bs=-1,bo=0
    for(let o=0;o<L;o++){let s=0,w=1;for(let k=0;o+k*L<N-1;k++){const p=Math.round(o+k*L);s+=w*(this.at(p)+.5*(this.at(p+1)+(p?this.at(p-1):0)));w*=.9}if(s>bs){bs=s;bo=o}}
    const target=bo/L,own=this.phase%1;let d=target-own;d-=Math.round(d);this.err=d
  }
  update(dt){ // steer smoothly: at most ±18 % speed, phase is monotonic
    const rate=Math.max(-.18,Math.min(.18,this.err*1.2));const step=dt/this.period
    this.phase+=step*(1+rate);this.err-=step*rate
    return this.phase
  }
}
