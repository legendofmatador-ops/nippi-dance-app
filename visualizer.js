// Real-time club stage audio visualizer + giant left/right PA speaker stacks
// with bass-drum (105 Hz kick) woofer cone excursion and sonic shockwaves.

const COLS=22 // 22 stereo-mirrored pairs = 44 LED spectrum columns
const bars=new Float32Array(COLS)
const peaks=new Float32Array(COLS)
const hold=new Float32Array(COLS)

function speakerSVG(side){
  return `<div class="speaker ${side}" aria-hidden="true">
  <svg viewBox="0 0 180 430">
    <defs>
      <linearGradient id="cab-${side}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#1b1b2e"/>
        <stop offset=".5" stop-color="#0d0d19"/>
        <stop offset="1" stop-color="#06060d"/>
      </linearGradient>
      <radialGradient id="cone-${side}" cx="50%" cy="44%" r="54%">
        <stop offset="0" stop-color="#2c2d44"/>
        <stop offset=".62" stop-color="#11111e"/>
        <stop offset="1" stop-color="#07070e"/>
      </radialGradient>
      <radialGradient id="cap-${side}" cx="38%" cy="34%" r="65%">
        <stop offset="0" stop-color="#474968"/>
        <stop offset=".55" stop-color="#171828"/>
        <stop offset="1" stop-color="#090912"/>
      </radialGradient>
    </defs>
    <!-- Acoustic Enclosure -->
    <rect x="10" y="10" width="160" height="408" rx="22" fill="url(#cab-${side})" stroke="rgba(255,255,255,.15)" stroke-width="2"/>
    <rect x="18" y="18" width="144" height="392" rx="16" fill="none" stroke="rgba(255,255,255,.05)" stroke-width="1.2"/>
    <!-- Neon Edge Piping -->
    <line class="pipe" x1="15" y1="38" x2="15" y2="390"/>
    <line class="pipe" x1="165" y1="38" x2="165" y2="390"/>

    <!-- Top Compression Horn Tweeter -->
    <rect x="34" y="32" width="112" height="50" rx="12" fill="#07070f" stroke="rgba(255,255,255,.14)" stroke-width="1.5"/>
    <rect x="46" y="42" width="88" height="30" rx="8" fill="#101122" stroke="rgba(255,255,255,.08)"/>
    <ellipse class="tweeter-glow" cx="90" cy="57" rx="24" ry="8"/>
    <circle cx="90" cy="57" r="6" fill="#292a40" stroke="rgba(255,255,255,.25)"/>

    <!-- Mid-High Driver -->
    <circle cx="90" cy="142" r="42" fill="#080811" stroke="rgba(255,255,255,.16)" stroke-width="2"/>
    <g class="mid-cone">
      <circle cx="90" cy="142" r="35" fill="url(#cone-${side})" stroke="rgba(255,255,255,.1)" stroke-width="1.5"/>
      <circle cx="90" cy="142" r="23" fill="none" stroke="rgba(255,255,255,.07)"/>
      <circle cx="90" cy="142" r="13" fill="url(#cap-${side})" stroke="rgba(255,255,255,.2)"/>
    </g>

    <!-- Giant 18-inch Bass-Drum Subwoofer -->
    <circle cx="90" cy="282" r="72" fill="#06060c" stroke="rgba(255,255,255,.18)" stroke-width="2.5"/>
    <circle class="sub-led" cx="90" cy="282" r="68"/>
    <!-- Mounting Bolts -->
    <g fill="rgba(255,255,255,.28)">
      <circle cx="90" cy="213" r="2.2"/><circle cx="139" cy="233" r="2.2"/>
      <circle cx="159" cy="282" r="2.2"/><circle cx="139" cy="331" r="2.2"/>
      <circle cx="90" cy="351" r="2.2"/><circle cx="41" cy="331" r="2.2"/>
      <circle cx="21" cy="282" r="2.2"/><circle cx="41" cy="233" r="2.2"/>
    </g>
    <!-- Pumping Bass Woofer Membrane -->
    <g class="woofer">
      <circle cx="90" cy="282" r="62" fill="url(#cone-${side})" stroke="#26283d" stroke-width="4.5"/>
      <circle cx="90" cy="282" r="49" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="1.3"/>
      <circle cx="90" cy="282" r="37" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="1.2"/>
      <circle class="sub-cap" cx="90" cy="282" r="24" fill="url(#cap-${side})"/>
      <path d="M75 273a20 20 0 0 1 26-5" fill="none" stroke="rgba(255,255,255,.32)" stroke-width="2" stroke-linecap="round"/>
    </g>
    <!-- Bass Drum Air Shockwave Ring -->
    <circle class="shock" cx="90" cy="282" r="58"/>

    <!-- Bottom Bass Reflex Port -->
    <rect x="38" y="374" width="104" height="20" rx="7" fill="#04040a" stroke="rgba(255,255,255,.12)"/>
    <rect class="port-glow" x="42" y="378" width="96" height="12" rx="4"/>
  </svg>
</div>`
}

export function createVisualizer(main){
  const oldBars=main.querySelector('#bars')
  if(oldBars)oldBars.style.display='none'

  const viz=document.createElement('canvas')
  viz.id='viz'
  viz.setAttribute('aria-hidden','true')

  const speakers=document.createElement('div')
  speakers.id='speakers'
  speakers.setAttribute('aria-hidden','true')
  speakers.innerHTML=speakerSVG('left')+speakerSVG('right')

  const floor=main.querySelector('#floor')
  main.insertBefore(viz,floor)
  main.insertBefore(speakers,main.querySelector('#ring'))

  const ctx=viz.getContext('2d')
  let w=0,h=0,dpr=1,dirty=true,auraHex='#38ff56',auraRGB=[56,255,86]
  new ResizeObserver(()=>{dirty=true}).observe(viz)

  function parseHex(hex){
    const n=parseInt(hex.slice(1),16)
    return [(n>>16)&255,(n>>8)&255,n&255]
  }

  function resize(){
    dpr=Math.min(window.devicePixelRatio||1,2)
    w=viz.clientWidth;h=viz.clientHeight
    if(!w||!h)return
    viz.width=Math.round(w*dpr)
    viz.height=Math.round(h*dpr)
    dirty=false
  }

  return function update(beat,bins,kick,midHi,gainScale,dt){
    if(dirty)resize()
    if(!w||!h)return

    const curAura=main.style.getPropertyValue('--aura').trim()||'#38ff56'
    if(curAura!==auraHex){
      auraHex=curAura
      auraRGB=parseHex(curAura)
    }

    // Drive CSS speaker excursion variables on #speakers
    speakers.style.setProperty('--kick',kick.toFixed(3))
    speakers.style.setProperty('--mid',midHi.toFixed(3))

    // Sample 22 logarithmic frequency bands (real mic FFT or 120 BPM groove)
    const boost=Math.min(2.1,Math.sqrt(Math.max(.35,gainScale)))
    for(let i=0;i<COLS;i++){
      const f=i/(COLS-1)
      let target=0
      if(bins){
        // Concentrate 50 Hz - 6 kHz musical energy across all columns, with
        // deep bass booming right beside the inner edges of both speakers!
        const bandF=Math.abs(f-.38)*1.55
        const lo=Math.max(1,Math.floor(1+Math.pow(Math.min(1,bandF),1.7)*38))
        const hi=Math.max(lo+1,Math.floor(lo+1+Math.pow(Math.min(1,bandF),1.5)*6))
        let sum=0
        for(let b=lo;b<hi&&b<bins.length;b++)sum+=bins[b]
        const norm=sum/((hi-lo)*255)
        const bassBoost=Math.exp(-((f-.36)**2)*14)*kick*.58
        target=Math.min(1,Math.pow(norm,1.18)*boost*1.45+bassBoost)
      }else{
        // Musical 120 BPM club spectrum for Preview & Demo modes
        const off=.5+.5*Math.cos(2*Math.PI*(beat-.5))
        const sixteen=.5+.5*Math.sin(4*Math.PI*beat+i*.55)
        const bassWeight=Math.exp(-f*3.1)
        const midWeight=Math.exp(-((f-.48)**2)*12)
        const hiWeight=Math.pow(f,1.4)
        target=Math.min(1,
          .10+bassWeight*(.22+kick*.74)+
          midWeight*(.18+off*.46+sixteen*.16)+
          hiWeight*(.12+off*.28+sixteen*.24)
        )
      }
      const rate=target>bars[i]?1-Math.exp(-dt*26):1-Math.exp(-dt*7.5)
      bars[i]+=(target-bars[i])*rate
      if(bars[i]>=peaks[i]){
        peaks[i]=bars[i]
        hold[i]=.22
      }else if(hold[i]>0){
        hold[i]-=dt
      }else{
        peaks[i]=Math.max(0,peaks[i]-dt*.62)
      }
    }

    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,w,h)

    const [ar,ag,ab]=auraRGB
    const horizon=h*.80
    const maxBarH=h*.56
    const cx=w*.5

    // 1. Central Sonic Bass Radar Ring behind the dancer
    const radarR=Math.min(w,h)*(.23+kick*.045)
    const radarY=h*.45
    const grad=ctx.createRadialGradient(cx,radarY,radarR*.25,cx,radarY,radarR*1.35)
    grad.addColorStop(0,`rgba(${ar},${ag},${ab},${(.05+kick*.11).toFixed(3)})`)
    grad.addColorStop(.68,`rgba(88,180,255,${(.04+kick*.07).toFixed(3)})`)
    grad.addColorStop(1,'rgba(0,0,0,0)')
    ctx.fillStyle=grad
    ctx.beginPath()
    ctx.arc(cx,radarY,radarR*1.35,0,Math.PI*2)
    ctx.fill()

    // Subtle reactive waveform halo behind the dancer
    ctx.beginPath()
    const pts=64
    for(let k=0;k<=pts;k++){
      const ang=(k/pts)*Math.PI*2
      const idx=Math.min(COLS-1,Math.floor(Math.abs(Math.sin(ang))*COLS))
      const r=radarR*(1+bars[idx]*.16+kick*.06*Math.cos(ang*4))
      const px=cx+Math.cos(ang)*r,py=radarY+Math.sin(ang)*r
      if(k===0)ctx.moveTo(px,py);else ctx.lineTo(px,py)
    }
    ctx.strokeStyle=`rgba(${ar},${ag},${ab},${(.22+kick*.36).toFixed(3)})`
    ctx.lineWidth=1.5
    ctx.stroke()

    // 2. Segmented Club LED Equalizer Wall + Mirrored Stage Floor Reflection
    const span=w*.47
    const step=span/COLS
    const barW=Math.max(3,Math.min(10,step*.56))
    const segH=Math.max(4,Math.round(h*.0095))
    const gap=2

    for(let i=0;i<COLS;i++){
      // Outer columns sit behind/above speakers; gentlyduck center behind face
      const f=i/(COLS-1)
      const centerMask=1-.42*Math.pow(f,3.2)
      const val=bars[i]*centerMask
      const pk=peaks[i]*centerMask
      const totalH=val*maxBarH
      const segs=Math.floor(totalH/(segH+gap))
      const offset=(COLS-.5-i)*step

      for(const dir of [-1,1]){
        const x=cx+dir*offset-barW*.5

        // Vertical LED segments
        for(let s=0;s<segs;s++){
          const sf=s/Math.max(1,Math.floor(maxBarH/(segH+gap)))
          const y=horizon-(s+1)*(segH+gap)
          let r,g,b,alpha=.28+sf*.62
          if(sf<.45){
            const t=sf/.45
            r=Math.round(64*(1-t)+ar*t)
            g=Math.round(215*(1-t)+ag*t)
            b=Math.round(255*(1-t)+ab*t)
          }else{
            const t=(sf-.45)/.55
            r=Math.round(ar*(1-t*.55)+255*t*.55)
            g=Math.round(ag*(1-t*.55)+255*t*.55)
            b=Math.round(ab*(1-t*.55)+255*t*.55)
          }
          ctx.fillStyle=`rgba(${r},${g},${b},${alpha.toFixed(3)})`
          ctx.fillRect(x,y,barW,segH)
        }

        // Floating Peak-Hold LED Cap
        if(pk>.03){
          const py=horizon-Math.max((segs)*(segH+gap),pk*maxBarH)-segH
          ctx.fillStyle=`rgba(255,255,255,${(.55+kick*.38).toFixed(3)})`
          ctx.fillRect(x,py,barW,Math.max(2.5,segH*.65))
        }

        // Glossy Floor Reflection below horizon
        if(totalH>4){
          const refH=Math.min(h-horizon,totalH*.32)
          const rg=ctx.createLinearGradient(0,horizon+2,0,horizon+2+refH)
          rg.addColorStop(0,`rgba(${ar},${ag},${ab},.20)`)
          rg.addColorStop(1,'rgba(0,0,0,0)')
          ctx.fillStyle=rg
          ctx.fillRect(x,horizon+2,barW,refH)
        }
      }
    }
  }
}
