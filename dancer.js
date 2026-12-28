import {wardrobe} from './wardrobe.js'
import * as T from './vendor/three.js'
const canvas=document.querySelector('#stage')
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
const scene=new T.Scene(), camera=new T.OrthographicCamera()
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
scene.add(new T.HemisphereLight(0xffffff,0xb697ff,1.65))
function light(color,power,x,y,z){
  const lamp=new T.DirectionalLight(color,power)
  lamp.position.set(x,y,z)
  scene.add(lamp)
}
light(0xfffaff,2.1,-3,6,4)
light(0xb99aff,4,4,2,-3)
light(0x89cfff,3,-4,1,-3)
const white=new T.MeshStandardMaterial({roughness:.59})
function add(parent,obj,x=0,y=0,z=0){
  parent.add(obj)
  obj.position.set(x,y,z)
  return obj
}
function ball(parent,x,y,z,a,b=a,c=a,mat=white){
  const mesh=add(parent,new T.Mesh(new T.SphereGeometry(1,20,14),mat),x,y,z)
  mesh.scale.set(a,b,c)
  return mesh
}
// Round, overlapping ends keep the silhouette closed at every joint.
function segment(parent,r,length){
  const m=add(parent,new T.Mesh(new T.CylinderGeometry(r,r,length,20),white))
  m.position.y=-length/2
  ball(parent,0,-length,0,r)
  return m
}
const body=add(scene,new T.Group())
const chest=add(body,new T.Group(),0,.29)
// A continuous profile from the pelvis to the neck. The lower rings
// follow the hips while the upper rings move with the shoulders.
const profile=[[0,-.51],[.21,-.48],[.35,-.4],[.414,-.28],[.42,-.14],
  [.402,.15],[.412,.32],[.463,.46],[.502,.55],[.5,.61],[.459,.676],
  [.358,.744],[.221,.793],[.162,.832],[.152,.93],[0,.97]]
const torso=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),28)
torso.rotateY(Math.PI)
torso.scale(1,1,.712)
add(body,new T.Mesh(torso,white),0,.29)
const positions=torso.attributes.position,rest=positions.array.slice()
const v=new T.Vector3()
function bendTorso(){
  for(let i=0;i<positions.count;i++){
    v.fromArray(rest,3*i)
    const weight=T.MathUtils.smoothstep(v.y,-.31,.51)
    v.applyQuaternion(chest.quaternion)
    for(let k=0;k<3;k++){
      const j=i*3+k
      positions.array[j]=rest[j]+weight*(v.getComponent(k)-rest[j])
    }
  }
  positions.needsUpdate=true
  torso.computeVertexNormals()
}
const head=add(chest,new T.Group(),0,1.29)
ball(head,0,0,0,.45)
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
const limbs=[-1,1].map(s=>{
  const arm=add(chest,new T.Group(),s*.444,.534)
  ball(arm,0,0,0,.176)
  segment(arm,.17,.61)
  const elbow=add(arm,new T.Group(),0,-.61)
  segment(elbow,.17,.649)
  const leg=()=>add(scene,new T.Mesh(new T.CylinderGeometry(.196,.196,1,20),white))
  const thigh=leg(),shin=leg()
  const knee=ball(scene,0,0,0,.196)
  const shoe=ball(scene,0,0,0,.196)
  return {s,arm,elbow,thigh,shin,knee,shoe}
})
const {sin,cos,PI,max,sqrt}=Math
const up=new T.Vector3(0,1,0)
function connect(mesh,a,b){
  mesh.position.lerpVectors(a,b,.5)
  const axis=a.clone().sub(b)
  mesh.scale.y=axis.length()
  mesh.quaternion.setFromUnitVectors(up,axis.normalize())
}
const aura=['#38ff56','#ffe82e','#ff2835']
let epoch,slot=-1
function effects(now){
  epoch??=now
  const seconds=(now-epoch)/1000
  const next=Math.floor(seconds/5)
  // Traverse one rainbow in 15 seconds, independent of the beat clock.
  white.color.setHSL((.52+seconds/15)%1,.92,.59,T.SRGBColorSpace)
  if(next===slot)return
  dress(next)
  slot=next
}
import {moves} from './moves.js'
import {makeAura} from './aura.js'
const render=makeAura(renderer,scene,camera)
const channels=new Float32Array(29)
const weights=[1,0,0],from=[1,0,0]
let current=0,elapsed=1
const direction=new T.Vector3(),down=new T.Vector3(0,-1,0),inverse=new T.Quaternion()
function orient(part,offset){
  part.parent.getWorldQuaternion(inverse).invert()
  direction.fromArray(channels,offset).applyQuaternion(inverse)
  if(direction.lengthSq()>.001)part.quaternion.setFromUnitVectors(down,direction.normalize())
}
export function draw(style,time,level,accent,dt){
  if(dirty)resize()
  effects(performance.now())
  if(current!==style){
    from.splice(0,3,...weights)
    current=style
    elapsed=0
  }
  elapsed+=dt
  const mix=T.MathUtils.smoothstep(elapsed,0,.42)
  channels.fill(0)
  moves.forEach(({data,count,beats},i)=>{
    const weight=weights[i]=from[i]*(1-mix)+(style===i?mix:0)
    if(!weight)return
    const u=(time%beats)*count/beats
    const a=Math.floor(u)%count,b=(a+1)%count,f=u%1
    for(let j=0;j<29;j++)
      channels[j]+=weight*(data[a*29+j]*(1-f)+data[b*29+j]*f)/4096
  })
  const [x,y,pitch,yaw,roll]=channels
  const power=.74+level*.38
  const bounce=.11*accent+.06*level
  body.position.set(x,y+bounce,0)
  body.rotation.z=roll*.19
  chest.rotation.set(pitch*power,yaw,roll*.78*power)
  bendTorso()
  head.quaternion.copy(chest.getWorldQuaternion(inverse)).invert()
  head.rotateZ(roll*.38)
  head.rotateY(yaw*.28)
  limbs.forEach(({s,arm,elbow,thigh,shin,knee,shoe},i)=>{
    const j=5+12*i
    orient(arm,j)
    orient(elbow,j+3)
    const hip=body.localToWorld(direction.set(s*.198,.048,0))
    knee.position.fromArray(channels,j+6)
    knee.position.y+=bounce*.6
    shoe.position.fromArray(channels,j+9)
    connect(thigh,hip,knee.position)
    connect(shin,knee.position,shoe.position)
  })
  render(aura[slot%3],accent)
}
