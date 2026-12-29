import * as T from './vendor/three.js'

// Temporal ping-pong aura renderer: keeps crisp silhouette motion afterimages
// (残像) trailing behind fast moves while softly overflowing at the body's edge.
export function makeAura(renderer,scene,camera){
  const opts={depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter}
  const target=new T.WebGLRenderTarget(1,1)
  let readBuf=new T.WebGLRenderTarget(1,1,opts)
  let writeBuf=new T.WebGLRenderTarget(1,1,opts)
  const mask=new T.MeshBasicMaterial()
  const screen=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,2)

  const trailUniforms={
    source:{value:target.texture},
    history:{value:readBuf.texture},
    texel:{value:new T.Vector2()},
    radius:{value:new T.Vector2()},
    center:{value:new T.Vector2(.5,.46)},
    tint:{value:new T.Color()},
    decay:{value:.88},
    dt:{value:.016},
    time:{value:0},
    accent:{value:1}
  }

  // Stores pure colored trail energy in RGB and intensity in A (no white in
  // history, so trails stay saturated and silhouette-shaped instead of cloudy).
  const trailMat=new T.ShaderMaterial({
    uniforms:trailUniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
    varying vec2 v;
    uniform sampler2D source;
    uniform sampler2D history;
    uniform vec2 texel;
    uniform vec2 radius;
    uniform vec2 center;
    uniform vec3 tint;
    uniform float decay;
    uniform float dt;
    uniform float time;
    uniform float accent;
    void main(){
      vec2 radial=v-center;
      float dist=length(radial)+1e-4;
      vec2 dir=radial/dist;
      vec2 ripple=vec2(
        sin(v.y*28.+time*6.4)+cos(v.x*19.-time*4.7)*.5,
        cos(v.x*25.+time*5.6)+sin(v.y*22.-time*5.1)*.5
      );
      float burst=.038+accent*.042;
      vec2 flow=dir*(dt*burst*smoothstep(0.,.35,dist))
               +vec2(0.,dt*(.018+accent*.014))
               +ripple*(dt*.0075);
      vec2 p=v-flow;

      // Crisp 5-tap micro-diffusion keeps motion echoes recognizable as
      // body/limb afterimages while softly feathering older outer wisps.
      vec2 s=texel*(.78+accent*.34);
      vec4 hist=texture2D(history,p)*.44
        +(texture2D(history,p+vec2(s.x,0.))+texture2D(history,p-vec2(s.x,0.))
         +texture2D(history,p+vec2(0.,s.y))+texture2D(history,p-vec2(0.,s.y)))*.14;
      hist=max(vec4(0.),hist*decay-.011);

      // Fresh silhouette + interleaved 16-dir spiral shells (48 effective angles,
      // zero radial spoke stepping even around thin accessories like the halo)
      float body=texture2D(source,v).a;
      float sum=body*.4;
      for(int i=0;i<16;i++){
        float a1=float(i)*.392699082;
        float a2=a1+.130899694;
        float a3=a1+.261799388;
        sum+=texture2D(source,v+radius*.32*vec2(cos(a1),sin(a1))).a*.46+
             texture2D(source,v+radius*.66*vec2(cos(a2),sin(a2))).a*.33+
             texture2D(source,v+radius*vec2(cos(a3),sin(a3))).a*.21;
      }
      float freshA=clamp(max(body*.92,sum*.112),0.,1.);
      vec3 freshCol=tint*freshA;

      float outA=clamp(max(freshA,hist.a),0.,1.);
      vec3 outCol=mix(hist.rgb,freshCol, smoothstep(hist.a*.65,hist.a+.08,freshA));
      outCol=max(outCol,freshCol);
      gl_FragColor=vec4(clamp(outCol,0.,1.),outA);
    }`
  })

  const compUniforms={
    map:{value:readBuf.texture},
    source:{value:target.texture},
    radius:{value:new T.Vector2()},
    texel:{value:new T.Vector2()}
  }
  const compMat=new T.ShaderMaterial({
    uniforms:compUniforms,depthTest:false,depthWrite:false,transparent:true,
    blending:T.CustomBlending,
    blendSrc:T.OneFactor,
    blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
    varying vec2 v;
    uniform sampler2D map;
    uniform sampler2D source;
    uniform vec2 radius;
    uniform vec2 texel;
    void main(){
      vec2 h=texel*.65;
      vec4 t=(texture2D(map,v+vec2(h.x,h.y))+texture2D(map,v+vec2(-h.x,h.y))
             +texture2D(map,v+vec2(h.x,-h.y))+texture2D(map,v-h))*.25;
      // Tight white-hot rim strictly hugging the current-frame silhouette edge
      float rim=0.;
      for(int i=0;i<8;i++){
        float a=float(i)*.785398163;
        rim+=texture2D(source,v+radius*.26*vec2(cos(a),sin(a))).a;
      }
      float hot=clamp(rim*.125,0.,1.);
      hot=hot*hot*hot;
      float x=smoothstep(.01,.96,t.a);
      float a=x*(1.18-.18*x);
      vec3 col=t.rgb*1.18+vec3(hot*.34);
      gl_FragColor=vec4(clamp(col,0.,1.),a*.86);
      #include <colorspace_fragment>
    }`
  })

  const quad=new T.Mesh(new T.PlaneGeometry(2,2),trailMat)
  screen.add(quad)
  renderer.autoClear=false
  const size=new T.Vector2()
  let lastW=0,lastH=0,clock=0

  return (color,accent,dt=.016,cx=.5,cy=.46)=>{
    renderer.getSize(size)
    const w=Math.max(2,Math.ceil(size.x*.64)),h=Math.max(2,Math.ceil(size.y*.64))
    if(w!==lastW||h!==lastH){
      lastW=w;lastH=h
      target.setSize(w,h)
      readBuf.setSize(w,h)
      writeBuf.setSize(w,h)
      renderer.setRenderTarget(readBuf);renderer.clear()
      renderer.setRenderTarget(writeBuf);renderer.clear()
    }
    clock+=dt
    const reach=12+accent*6.5
    trailUniforms.history.value=readBuf.texture
    trailUniforms.texel.value.set(1/w,1/h)
    trailUniforms.radius.value.set(reach/size.x,reach/size.y)
    trailUniforms.center.value.set(cx,cy)
    trailUniforms.tint.value.set(color)
    trailUniforms.decay.value=Math.exp(-dt*5.8)
    trailUniforms.dt.value=dt
    trailUniforms.time.value=clock
    trailUniforms.accent.value=accent

    renderer.setRenderTarget(target)
    scene.overrideMaterial=mask
    renderer.clear()
    renderer.render(scene,camera)
    scene.overrideMaterial=null

    renderer.setRenderTarget(writeBuf)
    quad.material=trailMat
    renderer.clear()
    renderer.render(screen,flat)

    compUniforms.map.value=writeBuf.texture
    compUniforms.radius.value.copy(trailUniforms.radius.value)
    compUniforms.texel.value.copy(trailUniforms.texel.value)
    renderer.setRenderTarget(null)
    quad.material=compMat
    renderer.clear()
    renderer.render(screen,flat)
    renderer.render(scene,camera)

    const swap=readBuf;readBuf=writeBuf;writeBuf=swap
  }
}
