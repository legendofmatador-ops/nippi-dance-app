import {wardrobe} from './wardrobe.js'
import * as T from './vendor/three.js'
import {moves} from './moves.js'
import {makeAura} from './aura.js?v=2'

const canvas=document.querySelector('#stage')
const stageEl=canvas.parentElement
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
const scene=new T.Scene(),camera=new T.OrthographicCamera()
camera.position.set(0,2.1,10)
let dirty=true
new ResizeObserver(()=>{dirty=true}).observe(canvas)
function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const height=Math.max(5.85,4.65*h/w),width=height*w/h
  Object.assign(camera,{left:-width/2,right:width/2,top:height*.86-2.1,bottom:-height*.14-2.1,near:.1,far:30})
  camera.updateProjectionMatrix()
  renderer.setSize(w,h,false)
  dirty=false
}

// Studio lighting for 3D wardrobe accessories (crowns, shades, hats).
scene.add(new T.HemisphereLight(0xf6f8ff,0x1b1730,1.5))
function light(color,power,x,y,z){
  const lamp=new T.DirectionalLight(color,power)
  lamp.position.set(x,y,z)
  scene.add(lamp)
  return lamp
}
light(0xffffff,2.1,-2.8,6.2,4.6)
light(0xd58cff,2.4,4.2,2.4,-3.2)
light(0x6beeff,2.5,-4.2,1.8,-3.4)

// Velvety soft-matte clay shader for the dancer: Half-Lambert wrap shading
// with zero harsh shadow creases or glossy plastic highlights so joints vanish.
const bodyUniforms={
  baseColor:{value:new T.Color(0xffffff)},
  auraTint:{value:new T.Color(0x38ff56)}
}
const matte=new T.ShaderMaterial({
  uniforms:bodyUniforms,
  vertexShader:`
  varying vec3 vN;
  void main(){
    vN=normalize(normalMatrix*normal);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
  fragmentShader:`
  varying vec3 vN;
  uniform vec3 baseColor;
  uniform vec3 auraTint;
  void main(){
    vec3 n=normalize(vN);
    vec3 key=normalize(vec3(-.34,.68,.65));
    float wrap=dot(n,key)*.5+.5;
    float shade=.73+.27*smoothstep(.04,.96,wrap);
    float contour=.84+.16*smoothstep(0.,.68,max(0.,n.z));
    float vd=max(0.,dot(n,normalize(key+vec3(0.,0.,1.))));
    float velvet=vd*vd*vd*vd*.045;
    vec3 bounce=auraTint*(max(0.,-n.y)*.085);
    gl_FragColor=vec4(baseColor*(shade*contour)+velvet+bounce,1.);
    #include <colorspace_fragment>
  }`
})

function add(parent,obj,x=0,y=0,z=0){
  parent.add(obj)
  obj.position.set(x,y,z)
  return obj
}

const body=add(scene,new T.Group())
const chest=add(body,new T.Group(),0,.29)

// Closed-ring seamless torso geometry (no longitudinal UV seam) tapering
// smoothly through the pelvis and neck.
const profile=[
  [0,-.48],[.19,-.46],[.33,-.39],[.405,-.27],[.422,-.13],
  [.405,.15],[.416,.32],[.464,.46],[.502,.55],[.498,.61],[.454,.678],
  [.352,.746],[.224,.798],[.174,.848],[.168,.95],[0,.99]
]
function buildTorso(rings,sides){
  const pos=[],idx=[]
  const rows=rings.length
  pos.push(0,rings[0][1],0)
  for(let j=1;j<rows-1;j++){
    const [r,y]=rings[j]
    for(let i=0;i<sides;i++){
      const a=2*Math.PI*i/sides
      pos.push(r*Math.cos(a),y,r*Math.sin(a)*.725)
    }
  }
  const topPole=1+(rows-2)*sides
  pos.push(0,rings[rows-1][1],0)
  for(let i=0;i<sides;i++){
    const ni=(i+1)%sides
    idx.push(0,1+i,1+ni)
  }
  for(let j=0;j<rows-3;j++){
    const r0=1+j*sides,r1=r0+sides
    for(let i=0;i<sides;i++){
      const ni=(i+1)%sides
      idx.push(r0+i,r1+i,r1+ni,r0+i,r1+ni,r0+ni)
    }
  }
  const last=1+(rows-3)*sides
  for(let i=0;i<sides;i++){
    const ni=(i+1)%sides
    idx.push(last+i,topPole,last+ni)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const torso=buildTorso(profile,30)
const torsoMesh=add(body,new T.Mesh(torso,matte),0,.29)
const torsoPos=torso.attributes.position,torsoRest=torsoPos.array.slice()
const v=new T.Vector3()
function bendTorso(){
  for(let i=0;i<torsoPos.count;i++){
    v.fromArray(torsoRest,3*i)
    const weight=T.MathUtils.smoothstep(v.y,-.31,.51)
    v.applyQuaternion(chest.quaternion)
    for(let k=0;k<3;k++){
      const j=i*3+k
      torsoPos.array[j]=torsoRest[j]+weight*(v.getComponent(k)-torsoRest[j])
    }
  }
  torsoPos.needsUpdate=true
  torso.computeVertexNormals()
}

const head=add(chest,new T.Group(),0,1.29)
add(head,new T.Mesh(new T.SphereGeometry(.45,32,24),matte))
const dress=wardrobe(head)

// Project the crop onto the front hemisphere, feathering the photo edge.
const texture=new T.CanvasTexture(document.querySelector('#thumb'))
texture.colorSpace=T.SRGBColorSpace
const vertices=[],uv=[],indices=[]
const rings=24,sides=64
for(let j=0;j<=rings;j++){
  const r=j/rings
  for(let i=0;i<=sides;i++){
    const a=2*Math.PI*i/sides,x=r*Math.cos(a),y=r*Math.sin(a)
    vertices.push(.397*x,.397*y,.453*Math.sqrt(1-(.397*r/.453)**2))
    uv.push(.5+.5*x,.5+.5*y)
    if(j&&i){
      const n=j*(sides+1)+i
      indices.push(n-sides-2,n-1,n,n-sides-2,n,n-sides-1)
    }
  }
}
const surface=new T.BufferGeometry()
surface.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
surface.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
surface.setIndex(indices)
const edge=document.createElement('canvas')
edge.width=edge.height=128
const ctx=edge.getContext('2d'),fade=ctx.createRadialGradient(64,64,42,64,64,64)
fade.addColorStop(0,'white')
fade.addColorStop(1,'black')
ctx.fillStyle=fade
ctx.fillRect(0,0,128,128)
const face=add(head,new T.Mesh(surface,new T.MeshBasicMaterial({
  map:texture,alphaMap:new T.CanvasTexture(edge),transparent:true,depthWrite:false
})))
export function showFace(on){
  face.visible=on
  texture.needsUpdate=true
}
showFace(false)

// Continuous jointless curved-capsule limb builder: closed hemispherical dome
// at BOTH the root (shoulder/hip) and tip (hand/foot) around a smooth Bezier
// elbow/knee arc, with root normals fused to the torso so joints disappear.
const CAP=4,SPINE=15,RING_SIDES=20,TOTAL_RINGS=CAP+SPINE+CAP
function createSeamlessLimb(rRoot,rMid,rTip){
  const vertCount=TOTAL_RINGS*RING_SIDES+2
  const rootPole=0,firstRing=1,tipPole=vertCount-1
  const pos=new Float32Array(vertCount*3)
  const idx=[]
  for(let i=0;i<RING_SIDES;i++){
    const ni=(i+1)%RING_SIDES
    idx.push(rootPole,firstRing+ni,firstRing+i)
  }
  for(let j=0;j<TOTAL_RINGS-1;j++){
    const r0=firstRing+j*RING_SIDES,r1=r0+RING_SIDES
    for(let i=0;i<RING_SIDES;i++){
      const ni=(i+1)%RING_SIDES
      idx.push(r0+i,r0+ni,r1+ni,r0+i,r1+ni,r1+i)
    }
  }
  const last=firstRing+(TOTAL_RINGS-1)*RING_SIDES
  for(let i=0;i<RING_SIDES;i++){
    const ni=(i+1)%RING_SIDES
    idx.push(last+i,last+ni,tipPole)
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.BufferAttribute(pos,3))
  geom.setIndex(idx)
  const mesh=new T.Mesh(geom,matte)
  mesh.frustumCulled=false
  scene.add(mesh)

  const centers=Array.from({length:TOTAL_RINGS},()=>new T.Vector3())
  const tangents=Array.from({length:TOTAL_RINGS},()=>new T.Vector3())
  const radii=new Float32Array(TOTAL_RINGS)
  const pA=new T.Vector3(),pC=new T.Vector3()
  const d1=new T.Vector3(),d2=new T.Vector3()
  const N=new T.Vector3(),B=new T.Vector3(),tmp=new T.Vector3(),blendN=new T.Vector3()

  function update(p0,p1,p2,anchor){
    d1.subVectors(p1,p0).normalize()
    d2.subVectors(p2,p1).normalize()
    const bend=1-Math.max(-1,Math.min(1,d1.dot(d2)))
    pA.lerpVectors(p0,p1,.60)
    pC.lerpVectors(p1,p2,.40)

    for(let c=0;c<CAP;c++){
      const theta=(Math.PI*.5)*(CAP-c)/(CAP+1)
      centers[c].copy(p0).addScaledVector(d1,-rRoot*Math.sin(theta))
      tangents[c].copy(d1)
      radii[c]=rRoot*Math.cos(theta)
    }

    for(let k=0;k<SPINE;k++){
      const idxR=CAP+k,c=centers[idxR]
      let bulge=0
      if(k<=3){
        c.lerpVectors(p0,pA,k/3)
      }else if(k<=11){
        const u=(k-3)/8,iu=1-u
        c.set(
          iu*iu*pA.x+2*iu*u*p1.x+u*u*pC.x,
          iu*iu*pA.y+2*iu*u*p1.y+u*u*pC.y,
          iu*iu*pA.z+2*iu*u*p1.z+u*u*pC.z
        )
        bulge=.045*bend*Math.sin(Math.PI*u)
      }else{
        c.lerpVectors(pC,p2,(k-11)/3)
      }
      const f=k/(SPINE-1)
      const baseR=f<.22?T.MathUtils.lerp(rRoot,rMid,f/.22):T.MathUtils.lerp(rMid,rTip,(f-.22)/.78)
      radii[idxR]=baseR*(1+bulge)
    }

    for(let k=0;k<SPINE;k++){
      const idxR=CAP+k
      if(k===0)tangents[idxR].copy(d1)
      else if(k===SPINE-1)tangents[idxR].copy(d2)
      else tangents[idxR].subVectors(centers[idxR+1],centers[idxR-1]).normalize()
    }

    for(let c=0;c<CAP;c++){
      const idxR=CAP+SPINE+c
      const theta=(Math.PI*.5)*(c+1)/(CAP+1)
      centers[idxR].copy(p2).addScaledVector(d2,rTip*Math.sin(theta))
      tangents[idxR].copy(d2)
      radii[idxR]=rTip*Math.cos(theta)
    }

    const t0=tangents[0]
    tmp.set(0,0,1)
    if(Math.abs(t0.dot(tmp))>.92)tmp.set(1,0,0)
    N.copy(tmp).addScaledVector(t0,-tmp.dot(t0)).normalize()
    B.crossVectors(t0,N).normalize()

    pos[0]=p0.x-d1.x*rRoot
    pos[1]=p0.y-d1.y*rRoot
    pos[2]=p0.z-d1.z*rRoot

    for(let j=0;j<TOTAL_RINGS;j++){
      const tj=tangents[j]
      if(j>0){
        N.addScaledVector(tj,-N.dot(tj))
        if(N.lengthSq()<1e-6)N.crossVectors(B,tj)
        N.normalize()
        B.crossVectors(tj,N).normalize()
      }
      const cj=centers[j],rj=radii[j],base=(firstRing+j*RING_SIDES)*3
      for(let i=0;i<RING_SIDES;i++){
        const a=2*Math.PI*i/RING_SIDES,ca=Math.cos(a)*rj,sa=Math.sin(a)*rj
        const o=base+i*3
        pos[o]=cj.x+ca*N.x+sa*B.x
        pos[o+1]=cj.y+ca*N.y+sa*B.y
        pos[o+2]=cj.z+ca*N.z+sa*B.z
      }
    }
    const po=tipPole*3
    pos[po]=p2.x+d2.x*rTip
    pos[po+1]=p2.y+d2.y*rTip
    pos[po+2]=p2.z+d2.z*rTip

    geom.attributes.position.needsUpdate=true
    geom.computeVertexNormals()

    const norms=geom.attributes.normal.array
    blendN.set(pos[0]-anchor.x,(pos[1]-anchor.y)*.38,(pos[2]-anchor.z)*1.35).normalize()
    norms[0]=blendN.x;norms[1]=blendN.y;norms[2]=blendN.z
    const fuseCount=CAP+4
    for(let j=0;j<fuseCount;j++){
      const w=1-T.MathUtils.smoothstep(j,CAP-1,fuseCount)
      const base=(firstRing+j*RING_SIDES)*3
      for(let i=0;i<RING_SIDES;i++){
        const o=base+i*3
        blendN.set(pos[o]-anchor.x,(pos[o+1]-anchor.y)*.38,(pos[o+2]-anchor.z)*1.35).normalize()
        tmp.set(norms[o],norms[o+1],norms[o+2]).lerp(blendN,w*.88).normalize()
        norms[o]=tmp.x;norms[o+1]=tmp.y;norms[o+2]=tmp.z
      }
    }
    geom.attributes.normal.needsUpdate=true
  }
  return update
}

const limbs=[-1,1].map(s=>({
  s,
  arm:createSeamlessLimb(.184,.17,.166),
  leg:createSeamlessLimb(.216,.196,.194),
  p0:new T.Vector3(),p1:new T.Vector3(),p2:new T.Vector3(),anchor:new T.Vector3()
}))

const aura=['#38ff56','#ffe82e','#ff2835']
let epoch,slot=-1
function effects(now){
  epoch??=now
  const seconds=(now-epoch)/1000
  const next=Math.floor(seconds/5)
  bodyUniforms.baseColor.value.setHSL((.52+seconds/15)%1,.86,.63,T.SRGBColorSpace)
  if(next===slot)return
  dress(next)
  slot=next
  const tint=aura[slot%3]
  bodyUniforms.auraTint.value.set(tint)
  stageEl?.style.setProperty('--aura',tint)
}

// Smooth C1 bell envelope: 0 outside [a,d], 1 inside [b,c], zero slope at ends
function bell(x,a,b,c,d){
  if(x<=a||x>=d)return 0
  if(x<b)return T.MathUtils.smoothstep(x,a,b)
  if(x>c)return 1-T.MathUtils.smoothstep(x,c,d)
  return 1
}

// Spherical direction interpolation so arm accents swing cleanly without folding
function slerpDir(vec,tx,ty,tz,w){
  if(w<=.0001)return
  const len=Math.hypot(tx,ty,tz)||1
  const bx=tx/len,by=ty/len,bz=tz/len
  const dot=Math.max(-.9995,Math.min(.9995,vec.x*bx+vec.y*by+vec.z*bz))
  const ang=Math.acos(dot)
  if(ang<.001){
    vec.set(vec.x+(bx-vec.x)*w,vec.y+(by-vec.y)*w,vec.z+(bz-vec.z)*w).normalize()
    return
  }
  const s=Math.sin(ang)
  const k1=Math.sin(ang*(1-w))/s,k2=Math.sin(ang*w)/s
  vec.set(vec.x*k1+bx*k2,vec.y*k1+by*k2,vec.z*k1+bz*k2).normalize()
}

const render=makeAura(renderer,scene,camera)
const channels=new Float32Array(29)
const weights=[1,0,0],from=[1,0,0]
const autoCycle=[0,1,2,0,2,1]
let current=0,elapsed=1,hype=.82,squash=0,autoPhrase=-1,autoPick=0
const dirA=new T.Vector3(),dirB=new T.Vector3(),inverse=new T.Quaternion(),proj=new T.Vector3()

export function draw(style,time,rawLevel,accent,dt,kick=0,snare=0){
  if(dirty)resize()
  effects(performance.now())

  // 1. Musical Dynamics (Quiet Breakdown Groove <-> High-Energy Chorus Drop)
  const isMic=rawLevel>=0
  const level=isMic?rawLevel:.8
  const b16=((time%16)+16)%16
  const b8=b16%8
  if(isMic){
    const want=Math.min(1,Math.max(.08,(rawLevel-.06)*1.25+kick*.25+snare*.15))
    hype+=(want-hype)*(1-Math.exp(-dt*(want>hype?3.8:1.35)))
  }else{
    const demoWant=.72+.28*T.MathUtils.smoothstep(b16,7.5,13.5)
    hype+=(demoWant-hype)*(1-Math.exp(-dt*4))
  }
  const calm=isMic?Math.max(0,1-hype*1.35)*.52:0

  // 2. AUTO MIX DJ Mode (style === 3): seamlessly cycles styles on 8/16-beat bars
  let targetStyle=style
  if(style===3){
    const phraseLen=hype>.72?8:16
    const p=Math.floor(time/phraseLen)
    if(p!==autoPhrase){
      autoPhrase=p
      let next=autoCycle[((p%6)+6)%6]
      if(next===autoPick)next=(next+1)%3
      autoPick=next
    }
    targetStyle=autoPick
  }

  if(current!==targetStyle){
    from.splice(0,3,...weights)
    current=targetStyle
    elapsed=0
  }
  elapsed+=dt
  const mix=T.MathUtils.smoothstep(elapsed,0,.52)

  // 3. 8-Beat Locking Freeze & Phrase Signature Accents
  const lockFreeze=bell(b8,6.74,7.02,7.48,7.94)*(.55+.38*hype)
  const lockedBeat=Math.floor(time/8)*8+7.08

  channels.fill(0)
  moves.forEach(({data,count,beats},i)=>{
    const weight=weights[i]=from[i]*(1-mix)+(targetStyle===i?mix:0)
    if(!weight)return
    const tClip=i===2?time*(1-lockFreeze)+lockedBeat*lockFreeze:time
    const u=(((tClip%beats)+beats)%beats)*count/beats
    const a=Math.floor(u)%count,b=(a+1)%count,f=u%1
    for(let j=0;j<29;j++)
      channels[j]+=weight*(data[a*29+j]*(1-f)+data[b*29+j]*f)/4096
  })

  const w8=bell(b16,6.7,7.05,7.62,7.96)*(.38+.62*hype)*(1-calm)
  const w16=bell(b16,14.55,14.98,15.58,15.96)*(.35+.65*hype)*(1-calm)

  // 4. Frequency-Split Reactivity:
  //    - Bass Drum (kick 105 Hz) -> heavy hip/knee pocket drop
  //    - Upbeat + Climax -> energetic air bounce
  //    - Snare/Clap (1150 Hz) -> crisp upper-body chest pop & shoulder snap
  const upbeat=Math.max(0,-Math.cos(2*Math.PI*time))
  const kickDrop=kick*(.095+.05*hype)
  const airLift=upbeat*(.038+.072*hype)*(.35+.65*accent)+w16*upbeat*.075*hype
  const hipDelta=airLift-kickDrop

  const [rawX,rawY,pitch,yaw,roll]=channels
  const swayScale=1-calm*.45
  const x=rawX*swayScale
  const power=(.64+hype*.46)*(1-calm*.28)
  const jackWave=w8*weights[0]*.16*Math.sin(2*Math.PI*b16)
  const doublePop=w8*weights[1]*.11*Math.cos(4*Math.PI*b16)
  const chestPop=-snare*.145-doublePop+jackWave

  body.position.set(x,rawY+hipDelta,0)
  body.rotation.z=roll*.19*swayScale
  chest.position.set(0,.29,snare*.042+doublePop*.18)
  chest.rotation.set(pitch*power+chestPop,yaw*swayScale,roll*.78*power)

  // 5. Rubbery Squash & Stretch (volume-preserving elasticity)
  const wantSquash=Math.max(-.085,Math.min(.085,-kick*.074+airLift*.48+snare*.026))
  squash+=(wantSquash-squash)*(1-Math.exp(-dt*22))
  const sy=1+squash,sxz=1/Math.sqrt(sy)
  torsoMesh.scale.set(sxz,sy,sxz)
  torsoMesh.position.y=.29*sy

  body.updateMatrixWorld(true)
  bendTorso()

  // 6. Neck Groove & Isolation (keeps face front-readable while nodding & sliding!)
  const styleIso=.45*weights[0]+.95*weights[1]+.85*weights[2]
  const nod=(.075+.065*hype)*Math.cos(2*Math.PI*(time-.11))+snare*.08
  const isoX=(.028+.028*hype)*styleIso*Math.sin(Math.PI*(time-.16))*(1-calm*.5)
  head.position.set(isoX,1.29*sy-Math.abs(nod)*.035,Math.max(0,nod)*.20+snare*.02)
  head.quaternion.copy(chest.getWorldQuaternion(inverse)).invert()
  head.rotateZ(roll*.40*swayScale+isoX*1.35)
  head.rotateY(yaw*.28*swayScale)
  head.rotateX(Math.max(-.16,Math.min(.20,nod)))
  const hsy=1+squash*.28,hsxz=1/Math.sqrt(hsy)
  head.scale.set(hsxz,hsy,hsxz)

  const shoulderPop=snare*.028
  limbs.forEach(({s,arm,leg,p0,p1,p2,anchor},i)=>{
    const j=5+12*i
    chest.localToWorld(p0.set(s*.426*sxz,.534*sy+shoulderPop,0))
    chest.localToWorld(anchor.set(0,.49*sy,0))
    dirA.fromArray(channels,j)
    if(dirA.lengthSq()<1e-5)dirA.set(0,-1,0);else dirA.normalize()
    dirB.fromArray(channels,j+3)
    if(dirB.lengthSq()<1e-5)dirB.copy(dirA);else dirB.normalize()

    // Quiet breakdown cool pocket groove
    if(calm>.001){
      slerpDir(dirA,s*.32,-.91,.22,calm*.65)
      slerpDir(dirB,-s*.08,-.32,.94,calm*.55)
    }
    // 8-beat signature style accents
    if(w8>.001){
      if(weights[0]>.2){
        // House: wide open club wings
        slerpDir(dirA,s*.82,-.14,.36,w8*weights[0]*.68)
        slerpDir(dirB,s*.58,.42,.52,w8*weights[0]*.62)
      }
      if(weights[1]>.2){
        // Hip-Hop: cross-chest hype bounce
        const pump=Math.cos(4*Math.PI*b16)
        slerpDir(dirA,s*.54,-.58,.52,w8*weights[1]*.58)
        slerpDir(dirB,-s*.48,.18+.22*pump,.82,w8*weights[1]*.64)
      }
    }
    // 16-beat climax move: Hands-Up Roof-Raise (House/Hip-Hop) or Sky-Point Lock
    if(w16>.001){
      const partyW=w16*(weights[0]+weights[1])
      if(partyW>.001){
        const wave=.14*Math.sin(4*Math.PI*b16)*s
        slerpDir(dirA,s*.56+wave,.75,.32,partyW*.82)
        slerpDir(dirB,s*.34+wave,.88,.30,partyW*.85)
      }
      const lockW=w16*weights[2]
      if(lockW>.001){
        if(s>0){
          slerpDir(dirA,.68,.66,.30,lockW*.88)
          slerpDir(dirB,.72,.65,.24,lockW*.90)
        }else{
          slerpDir(dirA,-.68,-.42,.58,lockW*.82)
          slerpDir(dirB,.44,-.08,.89,lockW*.84)
        }
      }
    }

    p1.copy(p0).addScaledVector(dirA,.61)
    p2.copy(p1).addScaledVector(dirB,.649)
    arm(p0,p1,p2,anchor)

    // Leg: hip -> curved knee -> grounded/jumping foot
    body.localToWorld(p0.set(s*.194*sxz,.075,0))
    body.localToWorld(anchor.set(0,.16,0))
    p1.fromArray(channels,j+6)
    p2.fromArray(channels,j+9)
    p1.x*=swayScale;p2.x*=swayScale

    const planted=1-T.MathUtils.smoothstep(p2.y,.20,.38)
    if(hipDelta<0){
      const drop=-hipDelta
      p2.y=Math.max(.195,p2.y-drop*(1-planted)*.5)
      p1.y=Math.max(.42,p1.y-drop*(.48+.25*planted))
      p1.z+=drop*.56*planted
    }else{
      p2.y+=hipDelta*(.38+.45*hype)
      p1.y+=hipDelta*.78
    }
    leg(p0,p1,p2,anchor)
  })

  if(stageEl){
    const pulse=accent*(.32+.68*(.5+.5*Math.cos(2*Math.PI*time)))
    stageEl.style.setProperty('--pulse',pulse.toFixed(3))
    stageEl.style.setProperty('--energy',(.22+level*.78).toFixed(3))
  }
  proj.set(body.position.x,body.position.y+.75,0).project(camera)
  render(aura[slot%3],accent,dt,proj.x*.5+.5,proj.y*.5+.5)
  return targetStyle
}
