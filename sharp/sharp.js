import {moves} from '../moves.js'
import {prepare} from './steps.js'
import '../app.js'

// The renderer reads this page's ES module instance on each frame. Prepare
// the three variations once and keep the original audio clock running.
const presets=[0,1,1.38].map(power=>prepare(moves,power))
const copy=clips=>clips.map(c=>({...c,data:c.data.slice()}))
const live=copy(presets[1])
moves.splice(0,moves.length,...live)
const from=copy(live)
const buttons=[...document.querySelectorAll('#intensity button')]
let selected=1,transition
buttons.forEach((button,i)=>button.onclick=()=>{
  if(selected===i)return
  selected=i
  buttons.forEach(b=>b.setAttribute('aria-pressed',b===button))
  cancelAnimationFrame(transition)
  from.forEach((clip,j)=>clip.data.set(live[j].data))
  const start=performance.now()
  function blend(now){
    const x=Math.max(0,Math.min(1,(now-start)/310))
    const w=x*x*(3-2*x)
    live.forEach(({data},j)=>{
      const a=from[j].data,b=presets[i][j].data
      for(let k=0;k<data.length;k++)data[k]=a[k]+(b[k]-a[k])*w
    })
    if(x<1)transition=requestAnimationFrame(blend)
  }
  transition=requestAnimationFrame(blend)
})
