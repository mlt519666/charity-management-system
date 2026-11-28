export const danceBeatSeconds = 0.5

export function playDanceTrack(audio: AudioContext, durationMs: number, remainingMs: number) {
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

  const eighth = danceBeatSeconds / 2
  const firstStep = Math.max(0, Math.ceil((start - origin - .001) / eighth))
  const roots = [55, 43.65, 65.41, 49]
  const hooks = [[440, 523.25, 659.25], [440, 523.25, 698.46], [392, 523.25, 659.25], [392, 493.88, 587.33]]
  for (let step = firstStep; origin + step * eighth < end; step++) {
    const when = Math.max(start, origin + step * eighth)
    const bar = Math.floor(step / 8)
    const chord = bar % roots.length
    const beat = step % 8
    const hook = (bar >= 4 && bar < 8) || bar >= 12
    if (beat % 2 === 0) tone('sine', 145, when, .21, .68, 43)
    if (beat === 2 || beat === 6) percussion(when, 1300, .32, .115)
    if (beat % 2 !== 0) {
      percussion(when, 6500, .16, hook ? .095 : .045)
      tone('triangle', roots[chord]! * (beat === 7 ? 2 : 1), when, .19, .29)
    }
    if (hook && (beat === 0 || beat === 3 || beat === 5 || beat === 7)) {
      const pitch = hooks[chord]![beat === 7 ? 1 : beat % 3]!
      tone('triangle', pitch, when, .19, .14)
      if (beat === 0) tone('sine', pitch / 2, when, .33, .12)
    }
  }

  return () => {
    mix.disconnect()
  }
}
