export const danceBeatSeconds = 0.5

const stageTracks=[
  {name:'薄荷开场',beat:.47,key:0,melody:[0,3,7,10],wave:'triangle',swing:false},
  {name:'月下慢步',beat:.62,key:-3,melody:[0,4,7,11],wave:'sine',swing:true},
  {name:'河岸鼓点',beat:.43,key:2,melody:[0,2,7,9],wave:'triangle',swing:false},
  {name:'萤火波尔卡',beat:.51,key:5,melody:[-2,2,5,9],wave:'square',swing:true},
  {name:'星尘回声',beat:.57,key:-5,melody:[0,5,8,12],wave:'sine',swing:false},
  {name:'浅滩跳拍',beat:.46,key:7,melody:[0,4,9,12],wave:'triangle',swing:true},
  {name:'晚星漫游',beat:.59,key:3,melody:[0,3,8,10],wave:'sine',swing:true},
  {name:'银桥谢幕',beat:.49,key:-2,melody:[-3,0,5,8],wave:'triangle',swing:false},
] as const
type StageTrack=typeof stageTracks[number]

export function stageTrack(showId:string,actIndex:number):StageTrack {
  let hash=0
  for(const character of showId) hash=(Math.imul(hash,31)+character.charCodeAt(0))>>>0
  return stageTracks[(hash+actIndex*3)%stageTracks.length]!
}

export function playDanceTrack(audio: AudioContext, durationMs: number, remainingMs: number, track?:StageTrack) {
  const lead = 0.04
  const start = audio.currentTime + lead
  const end = start + remainingMs / 1000
  const origin = end - durationMs / 1000
  const mix = audio.createGain()
  mix.gain.value = .48
  mix.connect(audio.destination)

  const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * .16), audio.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  function tone(type: OscillatorType, hz: number, when: number, length: number, level: number, fall?: number) {
    const stop = Math.min(end, when + length)
    if (stop - when < .025) return
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(hz, when)
    if (fall) oscillator.frequency.exponentialRampToValueAtTime(fall, stop)
    gain.gain.setValueAtTime(.001, when)
    gain.gain.exponentialRampToValueAtTime(level, when + .009)
    gain.gain.exponentialRampToValueAtTime(.001, stop)
    oscillator.connect(gain).connect(mix)
    oscillator.start(when)
    oscillator.stop(stop)
  }

  function percussion(when: number, frequency: number, level: number, length: number) {
    const stop = Math.min(end, when + length)
    if (stop - when < .015) return
    const source = audio.createBufferSource()
    const filter = audio.createBiquadFilter()
    const gain = audio.createGain()
    source.buffer = buffer
    filter.type = 'highpass'
    filter.frequency.value = frequency
    gain.gain.setValueAtTime(level, when)
    gain.gain.exponentialRampToValueAtTime(.001, stop)
    source.connect(filter).connect(gain).connect(mix)
    source.start(when)
    source.stop(stop)
  }

  const eighth = (track?.beat??danceBeatSeconds) / 2
  const transpose=2**((track?.key??0)/12)
  const firstStep = Math.max(0, Math.ceil((start - origin - .001) / eighth))
  const roots = [55, 43.65, 65.41, 49]
  const hooks = [[440, 523.25, 659.25], [440, 523.25, 698.46], [392, 523.25, 659.25], [392, 493.88, 587.33]]
  for (let step = firstStep; origin + step * eighth < end; step++) {
    const when = Math.max(start, origin + step * eighth + (track?.swing && step%2 ? eighth*.19 : 0))
    const bar = Math.floor(step / 8)
    const chord = bar % roots.length
    const beat = step % 8
    const hook = (bar >= 4 && bar < 8) || bar >= 12
    if (beat % 2 === 0) tone('sine', 145, when, .21, .68, 43)
    if (beat === 2 || beat === 6) percussion(when, 1300, .32, .115)
    if (beat % 2 !== 0) {
      percussion(when, 6500, .16, hook ? .095 : .045)
      tone('triangle', roots[chord]! * transpose * (beat === 7 ? 2 : 1), when, .19, .29)
    }
    if ((hook || track) && (beat === 0 || beat === 3 || beat === 5 || beat === 7)) {
      const pitch=track?roots[chord]!*8*transpose*2**(track.melody[(bar+beat)%4]!/12):
        hooks[chord]![beat === 7 ? 1 : beat % 3]!
      tone(track?.wave??'triangle', pitch, when, .19, track?.wave==='square'?.07:.14)
      if (beat === 0) tone('sine', pitch / 2, when, .33, .12)
    }
  }

  return () => {
    mix.disconnect()
  }
}
