let context: AudioContext | undefined
const preferencePrefix = 'boom-island.'
export function readPreference(key: string, fallback: string) {
  try {
    // Keep settings from builds published under the old project name.
    return (
      localStorage.getItem(preferencePrefix + key) ?? localStorage.getItem('sky-isles.' + key) ?? fallback
    )
  } catch {
    return fallback
  }
}
export function savePreference(key: string, value: string) {
  try {
    localStorage.setItem(preferencePrefix + key, value)
  } catch {
    /* session-only when storage is blocked */
  }
}
export function unlockSound() {
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume().catch(() => {})
  } catch {
    /* sound is optional */
  }
}
export function playSound(kind: string) {
  const c = context
  if (!c || c.state !== 'running') return
  const note = (
    start: number,
    end: number,
    duration: number,
    gain: number,
    delay = 0,
    type: OscillatorType = 'sine',
  ) => {
    const tone = c.createOscillator(),
      volume = c.createGain(),
      now = c.currentTime + delay
    tone.type = type
    tone.frequency.setValueAtTime(start, now)
    tone.frequency.exponentialRampToValueAtTime(end, now + duration)
    volume.gain.setValueAtTime(0, now)
    volume.gain.linearRampToValueAtTime(gain, now + 0.008)
    volume.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    tone.connect(volume).connect(c.destination)
    tone.start(now)
    tone.stop(now + duration + 0.02)
  }
  if (kind === 'shot') {
    note(360, 49, 0.36, 0.25, 0, 'triangle')
    note(110, 40, 0.24, 0.21)
  } else if (kind === 'blast') {
    note(170, 28, 0.48, 0.22, 0, 'triangle')
    note(86, 40, 0.39, 0.18, 0.01)
  } else if (kind === 'pickup' || kind === 'turn') {
    note(525, 525, 0.2, 0.07)
    note(783, 783, 0.28, 0.06, 0.06)
  } else if (kind === 'knock') {
    note(330, 124, 0.13, 0.095, 0, 'triangle')
    note(721, 580, 0.065, 0.042)
  } else if (kind === 'throw') {
    note(440, 140, 0.16, 0.09, 0, 'triangle')
    note(784, 784, 0.18, 0.06, 0.03)
    note(1046, 1046, 0.28, 0.055, 0.16)
  } else if (kind === 'pass') {
    note(512, 312, 0.14, 0.05)
    note(390, 260, 0.16, 0.045, 0.085)
  } else if (kind === 'fly') {
    note(342, 770, 0.31, 0.06)
    note(476, 910, 0.28, 0.033, 0.06)
  } else if (kind === 'ready') {
    ;[392, 587, 784].forEach((n, i) => note(n, n * 1.025, 0.25, 0.065, 0.065 * i))
  } else if (kind === 'blocked') {
    note(220, 148, 0.13, 0.048, 0, 'triangle')
  } else if (kind === 'win') [523, 659, 784, 1046].forEach((n, i) => note(n, n, 0.45, 0.1, i * 0.11))
  else if (kind === 'lose') [440, 392, 294].forEach((n, i) => note(n, n, 0.45, 0.1, i * 0.14))
  else note(670, 500, 0.1, 0.05)
}
