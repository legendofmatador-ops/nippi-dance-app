import {BeatClock} from './clock.js'
import {draw,showFace} from './dancer.js'
import {createVisualizer} from './visualizer.js'
const $=s=>document.querySelector(s)
const error=$('#error'),warning=$('#warning'),gain=$('#gain')
const styles=[...$('#styles').children]
let style=0,beat=0
styles.forEach((button,i)=>button.onclick=()=>{
  style=i
  styles.forEach(b=>b.setAttribute('aria-pressed',b===button))
})
gain.oninput=()=>$('output').value=gain.value+'%'
const updateViz=createVisualizer($('main'))

// The original photo stays in memory only. Commit only the visible crop.
const crop=$('#crop'),thumb=$('#thumb'),dialog=$('dialog'),zoom=$('#zoom')
const size=crop.width
let saved,draft
const pointers=new Map()
function paint(){
  const {img,k}=draft
  const scale=size*k/Math.min(img.width,img.height)
  const w=img.width*scale,h=img.height*scale
  draft.dx=Math.max((size-w)/2,Math.min((w-size)/2,draft.dx))
  draft.dy=Math.max((size-h)/2,Math.min((h-size)/2,draft.dy))
  const ctx=crop.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,size,size)
  ctx.drawImage(img,(size-w)/2+draft.dx,(size-h)/2+draft.dy,w,h)
}
function openPhoto(photo){
  draft={...photo}
  zoom.value=draft.k
  paint()
  dialog.showModal()
}
document.querySelectorAll('input[type=file]').forEach(input=>input.onchange=async()=>{
  const file=input.files[0]
  if(!file)return
  input.value=''
  const url=URL.createObjectURL(file)
  try{
    const img=new Image()
    img.src=url
    await img.decode()
    openPhoto({img,k:1,dx:0,dy:0})
  }catch{error.textContent='写真を読み込めません。別の写真を選んでください。'}
  finally{URL.revokeObjectURL(url)}
})
function scalePhoto(k){
  zoom.value=k
  const ratio=zoom.value/draft.k
  draft.k=Number(zoom.value)
  draft.dx*=ratio
  draft.dy*=ratio
  paint()
}
zoom.oninput=()=>scalePhoto(zoom.value)
crop.onpointerdown=e=>{
  crop.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,e)
}
crop.onlostpointercapture=e=>pointers.delete(e.pointerId)
crop.onpointermove=e=>{
  const prev=pointers.get(e.pointerId)
  if(!prev)return
  const other=[...pointers.values()].find(p=>p.pointerId!==e.pointerId)
  if(other){
    const dist=p=>Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY)
    scalePhoto(draft.k*dist(e)/Math.max(1,dist(prev)))
  }else{
    draft.dx+=(e.clientX-prev.clientX)*size/crop.clientWidth
    draft.dy+=(e.clientY-prev.clientY)*size/crop.clientHeight
    paint()
  }
  pointers.set(e.pointerId,e)
}
$('#edit').onclick=()=>openPhoto(saved)
$('#cancel').onclick=()=>dialog.close()
dialog.onclose=()=>{draft=null;pointers.clear()}
function commit(photo){
  saved=photo
  const ctx=thumb.getContext('2d')
  ctx.clearRect(0,0,size,size)
  if(photo)ctx.drawImage(crop,0,0)
  $('#edit').disabled=!photo
  $('#optional').textContent=photo?'調整':'任意'
  showFace(!!photo)
  dialog.close()
}
$('#apply').onclick=()=>commit(draft)
$('#remove').onclick=()=>commit(null)

let session
const manual='画面の自動ロックを「なし」にしてください。'
if(!navigator.wakeLock)warning.textContent=manual
async function awake(run){
  if(run.lock||run.pending||document.hidden)return
  run.pending=true
  try{
    const lock=await navigator.wakeLock.request('screen')
    if(run!==session){lock.release();return}
    run.lock=lock
    warning.textContent=''
    lock.onrelease=()=>{
      run.lock=null
      if(session===run&&!document.hidden)warning.textContent=manual
    }
  }catch{if(session===run)warning.textContent=manual}
  finally{run.pending=false}
}
function stop(message=''){
  const old=session
  session=null
  old?.stream?.getTracks().forEach(t=>t.stop())
  old?.context?.close()
  old?.lock?.release()
  document.body.className=''
  $('#status').textContent='プレビュー'
  error.textContent=message
}
const fallback='マイクを使えません。Safariのマイク許可を確認するか、デモモードをお試しください。'
function start(demo){
  const run=session={demo,clock:new BeatClock(),last:-10,avg:0,prev:0,peak:0,level:0,signal:0,quiet:0,kick:0,bassAvg:0,snare:0,midAvg:0,midLevel:0}
  run.clock.phase=beat
  error.textContent=''
  document.body.className='running'+(demo?' demo':'')
  $('#status').textContent=demo?'デモ 120 BPM':'許可待ち'
  // Begin all activation-sensitive requests before yielding to the event loop.
  awake(run)
  $('#retry').hidden=true
  $('#meter').value=0
  $('#input').textContent='入力待ち'
  $('#tempo').textContent='計測中'
  if(demo)return
  if(!isSecureContext)return stop('マイクにはHTTPSが必要です。デモモードは利用できます。')
  try{
    const ctx=run.context=new (window.AudioContext||window.webkitAudioContext)()
    const ready=ctx.resume()
    const mic=navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})
    // Permission prompts can temporarily interrupt the audio context.
    ready.catch(()=>{})
    mic.then(stream=>{
      if(session!==run)stream.getTracks().forEach(t=>t.stop())
      else run.stream=stream
    }).then(()=>{
      if(session!==run)return
      run.source=ctx.createMediaStreamSource(run.stream)
      const silent=ctx.createGain()
      silent.gain.value=0
      silent.connect(ctx.destination)
      run.silent=silent
      run.bands=[105,1150].map(freq=>{
        const filter=ctx.createBiquadFilter()
        filter.type='bandpass'
        filter.frequency.value=freq
        filter.Q.value=.8
        const analyser=ctx.createAnalyser()
        analyser.fftSize=4096
        run.source.connect(filter).connect(analyser).connect(silent)
        return {analyser,data:new Float32Array(analyser.fftSize)}
      })
      const fft=ctx.createAnalyser()
      fft.fftSize=256
      fft.smoothingTimeConstant=.72
      run.source.connect(fft).connect(silent)
      run.fft=fft
      run.bins=new Uint8Array(fft.frequencyBinCount)
      run.cursor=Math.floor(ctx.currentTime*100)
      run.stream.getAudioTracks()[0].onended=()=>{if(session===run)stop(fallback)}
      $('#status').textContent='マイク ON'
      if(ctx.state!=='running')ctx.resume().catch(()=>{})
      run.stream.getAudioTracks()[0].onunmute=()=>{
        if(run===session)ctx.resume().catch(()=>{})
      }
    }).catch(()=>{if(session===run)stop(fallback)})
  }catch{stop(fallback)}
}
$('#start').onclick=()=>start(false)
$('#demo').onclick=()=>start(true)
$('#end').onclick=()=>stop()
document.addEventListener('visibilitychange',()=>{
  const run=session
  if(!document.hidden&&run){
    awake(run)
    run.context?.resume().catch(()=>{if(session===run)stop(fallback)})
  }
})
window.addEventListener('pagehide',()=>stop())
const stage=$('main')
function toggle(){
  if(session?.demo||session?.bands)document.body.classList.toggle('solo')
}
stage.onclick=toggle
new MutationObserver(()=>{
  if(warning.textContent)document.body.classList.remove('solo')
}).observe(warning,{childList:true})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')document.body.classList.remove('solo')
})

// Read every complete 10 ms window still available in the analyser buffers.
function listen(r){
  const rate=r.context.sampleRate,now=r.context.currentTime*rate
  const end=Math.floor(now*100/rate)
  if(end<=r.cursor)return
  for(const b of r.bands)b.analyser.getFloatTimeDomainData(b.data)
  r.cursor=Math.max(r.cursor,Math.ceil((now-4096)*100/rate))
  while(r.cursor<end){
    const start=4096+Math.round(r.cursor*rate/100-now)
    const stop=4096+Math.round(++r.cursor*rate/100-now)
    const [low,mid]=r.bands.map(({data})=>{
      let sum=0
      for(let i=start;i<stop;i++)sum+=data[i]**2
      return sum/(stop-start)
    })
    r.clock.push(low,mid)
    const sensitivity=Number(gain.value)/100
    const rms=Math.sqrt(low+mid)
    r.signal=Math.max(rms,r.signal*.94)
    const bass=Math.sqrt(low)*sensitivity
    const bassFlux=Math.max(0,bass-r.bassAvg*1.16-.00022)
    r.bassAvg+=.038*(bass-r.bassAvg)
    r.kick=Math.min(1,Math.max(r.kick,bassFlux*28+Math.min(.38,bass*7.2)))
    const midE=Math.sqrt(mid)*sensitivity
    const snareFlux=Math.max(0,midE-r.midAvg*1.22-.00018)
    r.midAvg+=.045*(midE-r.midAvg)
    r.snare=Math.min(1,Math.max(r.snare,snareFlux*30))
    const midAmp=Math.min(1,midE*11)
    r.midLevel+=(midAmp-r.midLevel)*(midAmp>r.midLevel?.16:.04)
    const energy=Math.sqrt(low+.12*mid)*sensitivity
    const t=r.cursor*.01
    if(t-r.last>.27&&energy>r.avg*1.26+.00045&&energy-r.prev>.00009){
      r.last=t
      r.peak=Math.min(1,.58+energy*14)
    }
    r.avg+=.03*(energy-r.avg)
    r.prev=energy
    const volume=Math.min(1,Math.sqrt(energy*17))
    r.level+=(volume-r.level)*(volume>r.level?.095:.02)
  }
}
$('#retry').onclick=()=>{
  stop()
  start(false)
}
function monitor(r,dt){
  const paused=r.context.state!=='running'||r.stream.getAudioTracks()[0].muted
  const db=20*Math.log10(Math.max(1e-6,r.signal))
  r.quiet=paused||db < -76?r.quiet+dt:0
  $('#meter').value=paused?0:(db+76)/60
  const message=paused?'入力停止':r.quiet>2?'音声なし':r.context.currentTime-r.last<.16?'● ビート':'マイク入力'
  if($('#input').textContent!==message)$('#input').textContent=message
  const bpm=r.clock.conf>.12&&r.quiet<1?Math.round(60/r.clock.period)+' BPM':'計測中'
  if($('#tempo').textContent!==bpm)$('#tempo').textContent=bpm
  $('#retry').hidden=!paused&&r.quiet<2
}
let previous=0,accent=1,shownMix=-1
function frame(ms){
  const dt=Math.min(.06,(ms-previous)/1000)
  previous=ms
  const r=session
  let kick=0,snare=0,midHi=.35
  if(r?.bands){
    listen(r)
    monitor(r,dt)
    r.fft.getByteFrequencyData(r.bins)
    r.kick*=Math.exp(-dt*13.5)
    r.snare*=Math.exp(-dt*18)
    kick=r.kick
    snare=r.snare
    midHi=r.midLevel
  }else{
    kick=Math.pow(.5+.5*Math.cos(2*Math.PI*beat),7)
    snare=Math.pow(.5-.5*Math.cos(2*Math.PI*(beat*.5)),12)
    midHi=.24+.48*(.5+.5*Math.cos(2*Math.PI*(beat-.5)))
  }
  beat=r?r.clock.update(dt):beat+dt*2
  const strength=r?.bands?r.peak*Math.exp(-3*(r.context.currentTime-r.last)):1
  accent+=(strength-accent)*(1-Math.exp(-dt*12))
  const activeStyle=draw(style,beat,r?.bands?r.level:-1,accent,dt,kick,snare)
  const mixHighlight=style===3?activeStyle:-1
  if(mixHighlight!==shownMix){
    shownMix=mixHighlight
    for(let i=0;i<3;i++)styles[i]?.setAttribute('data-mix',i===mixHighlight)
  }
  updateViz(beat,r?.bands?r.bins:null,kick,midHi,Number(gain.value)/100,dt)
  $('#ring').style.opacity=.8+.18*Math.cos(2*Math.PI*beat)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
document.body.addEventListener('click',e=>{
  if(e.target===document.body&&document.body.classList.contains('solo'))toggle()
})
