import { soundBank } from './audio-bank'

type Cue = keyof typeof soundBank
const buffers = new Map<Cue,AudioBuffer>()
const playing = new Map<AudioBufferSourceNode,{key:Cue;gain:GainNode}>()
let audio:AudioContext|undefined
let bus:GainNode|undefined
// The standalone web shell owns the persisted preference and sends it after every attach.
let selected=false
let active=false
let primed=false
let epoch=0
export const soundIsOn=()=>selected
export const audioEpoch=()=>epoch

function release(voice:AudioBufferSourceNode, stop:boolean){
  const entry=playing.get(voice)
  if(!entry)return
  playing.delete(voice)
  voice.onended=null
  if(stop)try { voice.stop() } catch { /* Finished voice. */ }
  voice.disconnect()
  entry.gain.disconnect()
}
export function silence(only?:Cue) {
  for(const [voice,{key}] of playing) {
    if(!only||only===key)release(voice,true)
  }
}
function disarm(){
  epoch++
  primed=false
  silence()
}
export function setAudioActive(on:boolean){
  const previous=active
  active=on&&!document.hidden
  if(!active)disarm()
  // An already unlocked context may remain running across a lease change.
  // Never create/resume one on a projection; interrupted browsers need a gesture.
  else if(!previous)primed=selected&&audio?.state==='running'
}
export function setSoundPreference(enabled:boolean){
  if(selected===enabled)return
  selected=enabled
  if(!enabled)disarm()
  else if(active&&audio?.state==='running')primed=true
}
export function toggleSound(event:Event){
  if(!event.isTrusted||!active||document.hidden)return
  selected=!selected
  if(selected)unlock(event)
  else disarm()
}
export function play(key:Cue, strength=1):boolean {
  const buffer=buffers.get(key)
  if(!active||!selected||!primed||document.hidden||audio?.state!=='running'||!bus||!buffer)return false
  try {
    const source=audio.createBufferSource()
    source.buffer=buffer
    const gain=audio.createGain()
    gain.gain.value=Math.max(.2,Math.min(1,strength))
    gain.connect(bus)
    source.connect(gain)
    source.onended=()=>release(source,false)
    const oldest=playing.size>=5?playing.keys().next().value:undefined
    if(oldest)release(oldest,true)
    playing.set(source,{key,gain})
    try { source.start() } catch { release(source,false);return false }
    return true
  } catch { return false /* Playback cannot change turn or touch semantics. */ }
}
function unlock(e:Event) {
  if(!active||!selected||document.hidden||!e.isTrusted)return
  try {
    if(!audio) {
      const context=new AudioContext()
      const output=context.createGain()
      output.gain.value=.78
      output.connect(context.destination)
      try {
        for(const [name,b64] of Object.entries(soundBank)){
          // The generated bank is canonical mono PCM16 WAV with a 44-byte header.
          const raw=atob(b64)
          const clip=context.createBuffer(1,(raw.length-44)/2,22050)
          const pcm=clip.getChannelData(0)
          for(let i=0,j=44;i<pcm.length;i++,j+=2){
            const sample=raw.charCodeAt(j)|(raw.charCodeAt(j+1)<<8)
            pcm[i]=(sample>=32768?sample-65536:sample)/32768
          }
          buffers.set(name as Cue,clip)
        }
      } catch {
        void context.close().catch(()=>{})
        return
      }
      audio=context
      bus=output
      let previous=audio.state
      audio.addEventListener('statechange',()=>{
        if(audio?.state!=='running'&&previous==='running')disarm()
        previous=audio?.state??'closed'
      })
    }
    primed=true
    // Do not queue any cue across the asynchronous resume. The next fresh
    // gesture/projection may play it only if the context is actually running.
    if(audio.state!=='running')void audio.resume().catch(()=>{})
  } catch { /* Silent fallback if Web Audio is unavailable. */ }
}
for(const name of ['pointerdown','touchend','keydown','click'])document.addEventListener(name,unlock,{capture:true,passive:true})
document.addEventListener('visibilitychange',()=>{if(document.hidden)setAudioActive(false)})
window.addEventListener('pagehide',()=>setAudioActive(false))
