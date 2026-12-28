import * as T from './vendor/three.js'

// Build the wardrobe once. Only the selected group is drawn.
export function wardrobe(head){
  const items=[]
  function item(name){
    const group=new T.Group()
    group.name=name
    group.visible=false
    head.add(group)
    items.push(group)
    return group
  }
  const ink=0x19152d,gold=0xffb516,rose=0xff2265,cyan=0x16eaff,white=0xffffff
  const materials=new Map()
  function part(group,geometry,color,x,y,z){
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({
      color,roughness:.34,metalness:color===gold?.42:.08
    }))
    const mesh=new T.Mesh(geometry,materials.get(color))
    group.add(mesh)
    mesh.position.set(x,y,z)
    return mesh
  }
  function oval(g,color,x,y,z,w,h,d){
    const m=part(g,new T.SphereGeometry(1,24,14),color,x,y,z)
    m.scale.set(w,h,d)
    return m
  }
  function drum(g,color,y,top,bottom,h){
    return part(g,new T.CylinderGeometry(top,bottom,h,32),color,0,y,0)
  }
  function ring(g,color,x,y,z,r,thick,arc=Math.PI*2){
    return part(g,new T.TorusGeometry(r,thick,10,40,arc),color,x,y,z)
  }
  function box(g,color,x,y,z,w,h,d){
    return part(g,new T.BoxGeometry(w,h,d),color,x,y,z)
  }
  const cap=item('キャップ')
  oval(cap,rose,0,.235,0,.41,.28,.414)
  oval(cap,ink,.10,.23,.37,.39,.033,.32)
  oval(cap,white,0,.36,.365,.079,.075,.021)
  cap.rotation.z=.15

  const shades=item('サングラス')
  const headphones=item('ヘッドホン')
  const ears=item('猫耳')
  const stars=item('星形メガネ')
  const bunny=item('うさ耳')
  for(const s of [-1,1]){
    oval(shades,ink,s*.194,.04,.453,.193,.135,.048)
    box(shades,cyan,s*.194,.085,.499,.129,.021,.01).rotation.z=.46
    oval(headphones,ink,s*.45,0,0,.114,.214,.193)
    oval(headphones,cyan,s*.51,0,.016,.08,.164,.172)
    const ear=part(ears,new T.ConeGeometry(.194,.43,4),ink,s*.27,.432,0)
    ear.rotation.z=-s*.36
    part(ears,new T.ConeGeometry(.111,.26,4),rose,s*.29,.46,.071).rotation.z=-s*.36
    oval(bunny,white,s*.194,.615,0,.121,.31,.085).rotation.z=-s*.23
    oval(bunny,rose,s*.194,.615,.052,.066,.242,.044).rotation.z=-s*.23
    const shape=new T.Shape()
    for(let i=0;i<10;i++){
      const angle=i*Math.PI/5,r=i%2?.11:.213
      shape[i?'lineTo':'moveTo'](r*Math.sin(angle),r*Math.cos(angle))
    }
    shape.closePath()
    part(stars,new T.ExtrudeGeometry(shape,{depth:.018,bevelThickness:.007,bevelSize:.009,bevelSegments:2}),gold,s*.2,.036,.455)
    oval(stars,ink,s*.2,.036,.48,.081,.081,.018)
  }
  box(shades,ink,0,.11,.455,.805,.045,.045)
  box(stars,gold,0,.06,.454,.26,.036,.03)
  ring(headphones,ink,0,.015,0,.478,.049,Math.PI)
  ring(ears,ink,0,0,0,.439,.027,Math.PI)

  const crown=item('王冠')
  drum(crown,gold,.342,.366,.336,.133)
  for(let i=0;i<8;i++){
    const x=Math.sin(i*Math.PI/4)*.323,z=Math.cos(i*Math.PI/4)*.323
    part(crown,new T.ConeGeometry(.137,.208,6),gold,x,.483,z)
    oval(crown,rose,x,.588,z,.039,.039,.039)
  }
  crown.rotation.z=-.14
  const hat=item('シルクハット')
  drum(hat,ink,.298,.517,.517,.057)
  drum(hat,ink,.505,.36,.319,.41)
  drum(hat,rose,.386,.335,.331,.087)
  hat.rotation.z=.18
  const halo=item('天使の輪')
  ring(halo,gold,0,.609,0,.386,.034).rotation.x=1.31
  const beanie=item('ニット帽')
  oval(beanie,0x6934ef,0,.299,0,.411,.322,.425)
  drum(beanie,0x4420bd,.256,.411,.446,.119)
  oval(beanie,white,0,.661,0,.119,.119,.119)
  box(beanie,white,0,.252,.431,.134,.078,.014)

  let bag=[],current,slot=-1
  return next=>{
    if(next===slot)return
    slot=next
    if(!bag.length){
      bag=items.slice()
      for(let i=bag.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1))
        ;[bag[i],bag[j]]=[bag[j],bag[i]]
      }
      if(bag.at(-1)===current)bag.reverse()
    }
    if(current)current.visible=false
    current=bag.pop()
    current.visible=true
    document.querySelector('#stage').dataset.accessory=current.name
  }
}
