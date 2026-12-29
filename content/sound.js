// Keep Rolling — the sound chain, shared by the video boost (media.js) and the tab boost (offscreen).
// sound in → tone → gain → limiter → speakers. With nothing to change it goes straight to the speakers.
(function () {
  const TONES = {
    normal: { type: 'peaking', frequency: 1000, Q: 1, gain: 0 },
    voice: { type: 'peaking', frequency: 2200, Q: 0.8, gain: 7 }, // lifts speech
    bass: { type: 'lowshelf', frequency: 180, Q: 1, gain: 8 },
  };

  const isPlain = ({ volume, sound }) => volume === 100 && sound === 'normal';

  function createChain() {
    const ctx = new AudioContext();
    const input = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor(); // holds peaks back, so loud parts distort less
    limiter.threshold.value = -3;
    limiter.knee.value = 3;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    tone.connect(gain).connect(limiter).connect(ctx.destination);
    input.connect(ctx.destination);
    let boosted = false;

    // settings = { volume: 100 to 600, sound: 'normal' | 'voice' | 'bass' }
    function set(settings) {
      const boost = !isPlain(settings);
      if (boost !== boosted) {
        input.disconnect();
        input.connect(boost ? tone : ctx.destination);
        boosted = boost;
      }
      const t = TONES[settings.sound] || TONES.normal;
      tone.type = t.type;
      tone.frequency.value = t.frequency;
      tone.Q.value = t.Q;
      tone.gain.value = t.gain;
      const percent = Math.min(600, Math.max(100, Number(settings.volume) || 100));
      gain.gain.setTargetAtTime(percent / 100, ctx.currentTime, 0.03); // no click
    }

    return { ctx, input, output: limiter, set };
  }

  globalThis.KRSound = { createChain, isPlain };
})();
