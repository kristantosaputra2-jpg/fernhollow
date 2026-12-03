/**
 * Ambient night sound, generated live with the Web Audio API (no audio file):
 * two slow detuned drones, soft filtered wind and sparse chimes.
 * Starts muted. toggleMute() fades in or out. setMuffle() closes a low-pass
 * filter for the hover transition.
 */
const VOLUME = 0.42
const FADE = 1.4 // s
const OPEN_HZ = 5200
const MUFFLED_HZ = 380

class AmbientAudio {
  isInitialized = false
  muted = true
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private lowpass: BiquadFilterNode | null = null
  private chimeTimer = 0

  initAudio() {
    if (this.isInitialized) return
    this.isInitialized = true
  }

  /** Builds the graph on first unmute (browsers only allow audio after a click). */
  private build() {
    const ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = 0
    const lowpass = ctx.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = OPEN_HZ
    lowpass.Q.value = 0.6
    lowpass.connect(master).connect(ctx.destination)

    // Drones: A2 and E3, each a pair of slightly detuned oscillators
    for (const [freq, gain] of [
      [110, 0.12],
      [164.81, 0.07],
      [220.5, 0.025],
    ] as const) {
      for (const detune of [-6, 6]) {
        const osc = ctx.createOscillator()
        osc.type = 'triangle'
        osc.frequency.value = freq
        osc.detune.value = detune
        const g = ctx.createGain()
        g.gain.value = gain
        // slow swell
        const lfo = ctx.createOscillator()
        lfo.frequency.value = 0.05 + Math.random() * 0.06
        const lfoGain = ctx.createGain()
        lfoGain.gain.value = gain * 0.5
        lfo.connect(lfoGain).connect(g.gain)
        osc.connect(g).connect(lowpass)
        osc.start()
        lfo.start()
      }
    }

    // Wind: looping noise through a wandering band-pass
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
      data[i] = last * 3.5
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    noise.loop = true
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 600
    band.Q.value = 0.7
    const windLfo = ctx.createOscillator()
    windLfo.frequency.value = 0.07
    const windDepth = ctx.createGain()
    windDepth.gain.value = 350
    windLfo.connect(windDepth).connect(band.frequency)
    const windGain = ctx.createGain()
    windGain.gain.value = 0.18
    noise.connect(band).connect(windGain).connect(lowpass)
    noise.start()
    windLfo.start()

    this.ctx = ctx
    this.master = master
    this.lowpass = lowpass
    this.scheduleChime()
  }

  private scheduleChime() {
    const ctx = this.ctx
    if (!ctx || !this.lowpass) return
    this.chimeTimer = window.setTimeout(() => {
      if (!this.muted && this.lowpass) {
        const notes = [880, 987.77, 1318.5, 1479.98, 1760]
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.value = notes[Math.floor(Math.random() * notes.length)]
        const g = ctx.createGain()
        const t = ctx.currentTime
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(0.035, t + 0.02)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5)
        osc.connect(g).connect(this.lowpass)
        osc.start(t)
        osc.stop(t + 3.6)
      }
      this.scheduleChime()
    }, 2500 + Math.random() * 5000)
  }

  /** Returns the new muted state. */
  toggleMute(): boolean {
    if (!this.ctx) this.build()
    const ctx = this.ctx!
    void ctx.resume()
    this.muted = !this.muted
    const g = this.master!.gain
    g.cancelScheduledValues(ctx.currentTime)
    g.setValueAtTime(g.value, ctx.currentTime)
    g.linearRampToValueAtTime(this.muted ? 0 : VOLUME, ctx.currentTime + FADE)
    return this.muted
  }

  /** 0 = open, 1 = muffled (hover transition). */
  setMuffle(amount: number) {
    if (!this.ctx || !this.lowpass) return
    const hz = OPEN_HZ * Math.pow(MUFFLED_HZ / OPEN_HZ, amount)
    this.lowpass.frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.25)
  }

  dispose() {
    window.clearTimeout(this.chimeTimer)
    void this.ctx?.close()
  }
}

let instance: AmbientAudio | null = null
export const audioStore = () => (instance ??= new AmbientAudio())
