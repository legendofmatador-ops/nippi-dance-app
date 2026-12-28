import * as T from './vendor/three.js'

// Render the silhouette at reduced resolution, then draw a two-radius glow
// behind the full-resolution dancer. No CSS filter on the WebGL canvas.
export function makeAura(renderer,scene,camera){
  const target=new T.WebGLRenderTarget(1,1)
  const glow=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const composite=new T.MeshBasicMaterial({map:glow.texture,depthTest:false,depthWrite:false,transparent:true})
  const mask=new T.MeshBasicMaterial()
  const screen=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const uniforms={source:{value:target.texture},radius:{value:new T.Vector2()},tint:{value:new T.Color()}}
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,transparent:true,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
    varying vec2 v;
    uniform sampler2D source;
    uniform vec2 radius;
    uniform vec3 tint;
    void main(){
      float sum=0.;
      for(int i=0;i<12;i++){
        float a=float(i)*.523598776;
        vec2 d=radius*vec2(cos(a),sin(a));
        sum+=texture2D(source,v+d*.25).a*.52+
             texture2D(source,v+d*.56).a*.31+
             texture2D(source,v+d).a*.17;
      }
      float alpha=clamp(sum*.22,0.,1.);
      gl_FragColor=vec4(tint,alpha);
      #include <colorspace_fragment>
    }`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
  screen.add(quad)
  material.transparent=false
  renderer.autoClear=false
  const size=new T.Vector2()
  return (color,accent)=>{
    renderer.getSize(size)
    target.setSize(Math.ceil(size.x/3),Math.ceil(size.y/3))
    glow.setSize(target.width,target.height)
    uniforms.radius.value.set((20+accent*9)/size.x,(20+accent*9)/size.y)
    uniforms.tint.value.set(color)
    renderer.setRenderTarget(target)
    scene.overrideMaterial=mask
    renderer.clear()
    renderer.render(scene,camera)
    scene.overrideMaterial=null
    renderer.setRenderTarget(glow)
    quad.material=material
    renderer.render(screen,flat)
    renderer.setRenderTarget(null)
    quad.material=composite
    renderer.clear()
    renderer.render(screen,flat)
    renderer.render(scene,camera)
  }
}
