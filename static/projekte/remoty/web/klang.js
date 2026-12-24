// Kurzes, selbst geschriebenes Tanzstück aus dem Synthesizer, damit man beim Drehen etwas hört.
const TAKT = 60 / 122 / 2;                                             // Achtel bei 122 bpm
const AKKORD = [[43, 55, 59, 62], [48, 55, 60, 64], [50, 54, 57, 62], [43, 55, 59, 62]];   // G C D G
const MELODIE = [74, 76, 79, 76, 74, 71, 74, 0, 76, 79, 84, 79, 76, 72, 76, 0, 78, 81, 78, 74, 69, 74, 78, 81, 79, 74, 71, 74, 79, 0, 67, 71,
  74, 0, 71, 74, 79, 78, 79, 83, 84, 83, 79, 76, 72, 76, 79, 0, 81, 78, 74, 78, 81, 84, 81, 78, 79, 83, 79, 74, 79, 0, 0, 0];
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export class Musik {
  laeuft = false; lautstaerke = 0.5;
  setze(v) { this.lautstaerke = v; if (this.regler) this.regler.gain.setTargetAtTime(this.pegel(), this.ctx.currentTime, 0.02); }
  pegel() { return 0.02 + 0.75 * this.lautstaerke ** 1.8; }              // 20 kΩ ist leise, nicht stumm
  start() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.regler = this.ctx.createGain(); this.regler.connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 0.05, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
      this.rauschen = b;
    }
    this.ctx.resume(); this.setze(this.lautstaerke);
    this.laeuft = true; this.i = 0; this.naechste = this.ctx.currentTime + 0.06;
    this.uhr = setInterval(() => this.plane(), 40); this.plane();
  }
  stopp() { this.laeuft = false; clearInterval(this.uhr); this.ctx?.suspend(); }
  ton(n, t, dauer, form, staerke, grenze) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
    o.type = form; o.frequency.value = hz(n); f.frequency.value = grenze;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(staerke, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + dauer);
    o.connect(f).connect(g).connect(this.regler); o.start(t); o.stop(t + dauer + 0.02);
  }
  plane() {
    while (this.naechste < this.ctx.currentTime + 0.15) {
      const t = this.naechste, i = this.i % 64, a = AKKORD[Math.floor(i / 8) % 4];
      if (i % 4 === 0) this.ton(i % 8 ? a[0] + 7 - 12 : a[0] - 0, t, 0.36, 'triangle', 0.5, 700);
      if (i % 4 === 2) {
        for (const n of a.slice(1)) this.ton(n, t, 0.15, 'square', 0.055, 2400);
        const q = this.ctx.createBufferSource(), g = this.ctx.createGain(); q.buffer = this.rauschen; g.gain.value = 0.12; q.connect(g).connect(this.regler); q.start(t);
      }
      if (MELODIE[i]) this.ton(MELODIE[i], t, 0.3, 'sawtooth', 0.12, 2800);
      this.naechste += TAKT; this.i++;
    }
  }
}
