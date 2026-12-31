export function playReadyBell() {
  try {
    const audio = new window.AudioContext()
    const ring = () => {
      const oscillator = audio.createOscillator()
      const volume = audio.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(880, audio.currentTime)
      oscillator.frequency.setValueAtTime(1175, audio.currentTime + 0.12)
      volume.gain.setValueAtTime(0.0001, audio.currentTime)
      volume.gain.exponentialRampToValueAtTime(0.08, audio.currentTime + 0.025)
      volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.42)
      oscillator.connect(volume)
      volume.connect(audio.destination)
      oscillator.start()
      oscillator.stop(audio.currentTime + 0.43)
      oscillator.onended = () => { void audio.close() }
    }
    if (audio.state === 'suspended') void audio.resume().then(ring).catch(() => { void audio.close() })
    else ring()
  } catch {
    // El aviso visual sigue disponible si el navegador bloquea el sonido.
  }
}
