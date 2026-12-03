import { Valley } from './valley/Valley'
import { audioStore } from './valley/audio'

// Boot the night valley under the interface, wired exactly like the prompt's boot script.
const loader = document.getElementById('loader')!
const ui = document.getElementById('ui')!
const sound = document.getElementById('sound')!
const go = document.getElementById('go')!

let introShown = false
const valley = new Valley(
  document.getElementById('valley')!,
  () => loader.classList.add('gone'), // onLoaded
  () => {
    // onIntroDone, called every frame after the intro
    if (!introShown) {
      introShown = true
      ui.classList.add('on')
    }
  },
)

audioStore().initAudio()
sound.onclick = () => {
  const s = audioStore()
  if (!s.isInitialized) return
  const muted = s.toggleMute()
  sound.setAttribute('aria-pressed', String(!muted))
}

// Hovering the arrow eases the flight to a stop, scatters the flowers and muffles the sound.
go.addEventListener('pointerenter', () => valley.startHoverTransition())
go.addEventListener('pointerleave', () => valley.stopHoverTransition())
