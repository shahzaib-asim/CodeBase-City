// City sounds made in the browser, so there are no audio files to download or license.

/** Starts a low city hum with the odd car horn and chime. Returns a function that stops it. */
export function startCitySounds(): () => void {
  const audio = new AudioContext();
  const master = audio.createGain();
  master.gain.setValueAtTime(0, audio.currentTime);
  master.gain.linearRampToValueAtTime(0.5, audio.currentTime + 1.5);
  master.connect(audio.destination);

  // Distant traffic: deep filtered noise that slowly swells.
  const noise = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0, last = 0; i < samples.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    samples[i] = last * 3.5;
  }
  const traffic = audio.createBufferSource();
  traffic.buffer = noise;
  traffic.loop = true;
  const muffle = audio.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = 420;
  const hum = audio.createGain();
  hum.gain.value = 0.35;
  const swell = audio.createOscillator();
  swell.frequency.value = 0.08;
  const depth = audio.createGain();
  depth.gain.value = 0.12;
  swell.connect(depth).connect(hum.gain);
  traffic.connect(muffle).connect(hum).connect(master);
  traffic.start();
  swell.start();

  const note = (frequency: number, at: number, length: number, type: OscillatorType, volume: number) => {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.type = type;
    tone.frequency.value = frequency;
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(volume, at + 0.03);
    level.gain.exponentialRampToValueAtTime(0.001, at + length);
    tone.connect(level).connect(master);
    tone.start(at);
    tone.stop(at + length);
  };
  const timer = setInterval(() => {
    if (document.hidden) return;
    const now = audio.currentTime;
    if (Math.random() < 0.4) {
      // A far-off horn: two notes together.
      note(330, now, 0.35, 'square', 0.015);
      note(415, now, 0.35, 'square', 0.012);
    } else {
      const start = [523, 587, 659, 784][Math.floor(Math.random() * 4)];
      note(start, now, 1.4, 'sine', 0.05);
      note(start * 1.5, now + 0.18, 1.6, 'sine', 0.035);
    }
  }, 4200);

  return () => {
    clearInterval(timer);
    void audio.close();
  };
}
