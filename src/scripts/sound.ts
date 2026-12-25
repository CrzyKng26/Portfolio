/* Sound: a synthesised ambience plus tiny interface cues. Nothing is downloaded and nothing plays
   until the visitor asks for it (the preloader gate or the header button). */

export type Cue = 'tick' | 'whoosh';

export function createSound(button: HTMLButtonElement) {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let lastTick = 0;
  const enabled = () => button.getAttribute('aria-pressed') === 'true';

  function build(ctx: AudioContext) {
    const out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900; filter.Q.value = .4; filter.connect(out);
    // Detuned pairs give a slow, breathing chord instead of a static tone.
    [110, 110.6, 164.81, 220.1, 329.6].forEach((frequency, i) => {
      const osc = ctx.createOscillator(); osc.type = i % 2 ? 'triangle' : 'sine'; osc.frequency.value = frequency;
      const voice = ctx.createGain(); voice.gain.value = i > 3 ? .12 : .28; osc.connect(voice).connect(filter); osc.start();
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = .07; const depth = ctx.createGain(); depth.gain.value = 420;
    lfo.connect(depth).connect(filter.frequency); lfo.start();
    // One second of white noise, reused for every whoosh.
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return out;
  }

  async function set(on: boolean) {
    if (!context) { context = new AudioContext(); master = build(context); }
    const now = context.currentTime;
    if (on) { await context.resume(); master!.gain.cancelScheduledValues(now); master!.gain.setTargetAtTime(.03, now, .6); }
    else {
      master!.gain.cancelScheduledValues(now); master!.gain.setTargetAtTime(0, now, .15);
      setTimeout(() => { if (!enabled()) void context?.suspend(); }, 600);
    }
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Mute ambient sound' : 'Enable ambient sound');
  }

  /** Interface cues only sound while the ambience is on. */
  function cue(kind: Cue) {
    if (!context || !enabled() || context.state !== 'running') return;
    const now = context.currentTime;
    if (kind === 'tick') {
      if (now - lastTick < .07) return;
      lastTick = now;
      const osc = context.createOscillator(); osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now); osc.frequency.exponentialRampToValueAtTime(720, now + .05);
      const gain = context.createGain(); gain.gain.setValueAtTime(.022, now); gain.gain.exponentialRampToValueAtTime(.0001, now + .07);
      osc.connect(gain).connect(context.destination); osc.start(now); osc.stop(now + .08);
      return;
    }
    if (!noise) return;
    const source = context.createBufferSource(); source.buffer = noise;
    const band = context.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = .9;
    band.frequency.setValueAtTime(260, now); band.frequency.exponentialRampToValueAtTime(2600, now + .55);
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.05, now + .22); gain.gain.exponentialRampToValueAtTime(.0001, now + .7);
    source.connect(band).connect(gain).connect(context.destination); source.start(now); source.stop(now + .72);
  }

  button.addEventListener('click', () => void set(!enabled()));
  document.addEventListener('visibilitychange', () => { if (document.hidden && context && enabled()) void set(false); });
  return { set, cue, enabled };
}
