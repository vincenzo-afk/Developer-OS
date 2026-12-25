import { getConfig } from "./config";

type Tone = [frequency: number, duration: number, delay?: number];
const sounds = {
  login: [
    [392, 0.18],
    [587, 0.28, 0.09],
  ],
  open: [
    [330, 0.09],
    [494, 0.12, 0.05],
  ],
  close: [[220, 0.11]],
  notify: [
    [523, 0.1],
    [659, 0.13, 0.07],
  ],
} satisfies Record<string, Tone[]>;

let audio: AudioContext | null = null;

export function playSound(name: keyof typeof sounds) {
  const { sound, volume } = getConfig();
  if (!sound || !volume) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const peak = (volume / 100) * 0.09;
    for (const [frequency, duration, delay = 0] of sounds[name] as Tone[]) {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + delay;
      oscillator.type = "triangle";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    }
  } catch {
    // Browsers may refuse audio until the visitor interacts with the page.
  }
}
