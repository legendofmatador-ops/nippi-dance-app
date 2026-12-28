// Channel order matches moves.js. Each leg has world positions for the knee
// and ankle. Arm vectors are directions, renormalized by the renderer.
const WIDTH=29
const {sin,cos,PI,floor,min,max}=Math
const smooth=x=>x*x*(3-2*x)
const lerp=(a,b,f)=>a+(b-a)*f

// Interpolate the original cyclic capture, including the last-to-first edge.
function sample(clip,frame,out,exact){
  const {count,data}=clip
  const index=floor(frame), t=frame-index
  const a=(index+count)%count, b=(a+1)%count
  const before=(a+count-1)%count, after=(b+1)%count
  for(let k=0;k<WIDTH;k++){
    const x=data[a*WIDTH+k],y=data[b*WIDTH+k]
    if(exact)out[k]=lerp(x,y,t)/4096
    else{
      const m=(y-data[before*WIDTH+k])*.5
      const n=(data[after*WIDTH+k]-x)*.5
      out[k]=(lerp(x,y,smooth(t))+t*(1-t)*((1-t)*m-t*n))/4096
    }
  }
}

// The downward weight transfer peaks on the beat. Raise the knees just
// enough on recovery, keeping the planted feet in their captured positions.
function drop(p,depth){
  p[1]-=depth
  for(const j of [11,23]){
    p[j+1]=max(.196,p[j+1]-depth*.42)
    p[j+2]+=depth*.58
  }
}
function house(p,beat,t,power){
  const hit=cos(PI*t)**4
  const lift=sin(PI*t)**2
  drop(p,power*(.095*hit-.045*lift))
  p[2]+=power*(.085*hit-.07*lift)
  p[4]+=power*.06*sin(PI*(beat+t))

  // The opening and closing bars have a wide, stationary stance. Add a
  // quick alternating step under the original arm work in just these bars.
  if(beat>=12&&beat<42)return
  const side=beat%2===0?-1:1
  const j=side<0?11:23
  const step=power*lift
  const travel=beat%4<2?.37:.23
  p[0]-=side*.16*step
  p[j]-=side*.12*step
  p[j+1]+=.32*step
  p[j+2]+=.28*step
  p[j+3]-=side*travel*step
  p[j+4]+=.32*step
  p[j+5]+=.17*step
}

function hipHop(p,beat,t,power){
  const side=beat%2===0?1:-1
  const hit=cos(PI*t)**6
  const recoil=sin(PI*t)**4
  drop(p,power*(.06+.13*hit-.02*recoil))
  p[2]+=power*(.105*hit-.055*recoil)
  p[3]+=power*.13*side*cos(PI*t)
  p[4]+=power*.068*side*cos(PI*t)
  // Carry the chest hit into the elbows, then open up on the offbeat.
  for(const j of [5,17]){
    const sign=j===5?-1:1
    p[j]+=power*sign*(.14*hit+.12*recoil)
    p[j+1]+=power*.12*recoil
    p[j+4]+=power*(.24*recoil-.085*hit)
  }
}

// Integrate a trapezoidal speed curve. A hold ends with zero velocity,
// accelerating into the transition without skipping capture frames.
function lockPhase(t,hold){
  if(t<=hold)return 0
  const x=t-hold,span=1-hold,ramp=.16
  if(x<ramp)return x*x/(2*ramp*(span-ramp))
  if(span-x<ramp)return 1-(span-x)**2/(2*ramp*(span-ramp))
  return (x-ramp*.5)/(span-ramp)
}

// Actual lock poses within the 491-frame take, one mark per beat.
const marks=[-4,12,27,42,58,73,88,103,119,134,149,165,180,195,211,226,
  242,257,273,288,303,318,334,349,364,380,395,410,426,441,456,472,487]
function locking(p,beat,t,power){
  const hit=cos(PI*t)**4
  drop(p,power*.077*hit)
  p[4]*=1+.18*power
  // Exaggerate selected points, leaving the intervening wind-ups intact.
  const near=t<.5?beat:(beat+1)%32
  const reach=min(1,.82*power)*cos(PI*t)**2
  const j=[1,5,17,25].includes(near)?5:[2,10,14,26].includes(near)?17:0
  if(!j)return
  const side=j===5?-1:1
  // Swing around the joint. Linear blending can fold a reversing forearm
  // through a near-zero direction, causing a one-frame whip.
  const dx=side*.94,dy=side<0?.55:.2,dz=.15
  const len=Math.hypot(dx,dy,dz)
  for(const k of [j,j+3]){
    const mag=Math.hypot(p[k],p[k+1],p[k+2])
    const dot=(dx*p[k]+dy*p[k+1]+dz*p[k+2])/(len*mag)
    const angle=Math.acos(max(-.99999,min(.99999,dot)))
    const a=sin(angle*(1-reach))/(sin(angle)*mag)
    const b=sin(angle*reach)/(sin(angle)*len)
    p[k]=p[k]*a+dx*b
    p[k+1]=p[k+1]*a+dy*b
    p[k+2]=p[k+2]*a+dz*b
  }
}

function prepareClip(clip,style,power){
  // An integer subdivision preserves the original keyframes in standard mode.
  const count=clip.count*4,beats=clip.beats
  const data=new Float32Array(count*WIDTH),p=new Float64Array(WIDTH)
  for(let n=0;n<count;n++){
    const time=n*beats/count,beat=floor(time),t=time-beat
    if(!power)sample(clip,n/4,p,true)
    else if(style===0){
      const phase=t-.43*power*sin(2*PI*t)/(2*PI)
      sample(clip,(beat+phase)*clip.count/beats,p)
      house(p,beat,phase,power)
    }else if(style===1){
      // In the running man clip, the foot lands about 0.30 beat late.
      const phase=t-.31*power*sin(4*PI*t)/(4*PI)
      sample(clip,(beat+phase+.30)*clip.count/beats,p)
      hipHop(p,beat,phase,power)
    }else{
      const hold=(beat%2?.165:.09)*power
      const phase=lockPhase(t,hold)
      sample(clip,lerp(marks[beat],marks[beat+1],phase),p)
      locking(p,beat,phase,power)
    }
    for(let k=0;k<WIDTH;k++)data[n*WIDTH+k]=p[k]*4096
  }
  return {count,data,beats}
}

export function prepare(clips,power){
  return clips.map((clip,i)=>prepareClip(clip,i,power))
}
