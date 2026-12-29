export type Filter = [type: BiquadFilterType, from: number, to: number, q: number];
export interface Place { pan?: number; /** Share sent to the echo. */ far?: number }

/** Notes and bursts of noise on a clock. Both scores are played on this. */
export class Synth {
  protected readonly live = new Set<AudioScheduledSourceNode>();
  protected echo: AudioNode | null = null;
  constructor(protected readonly c: BaseAudioContext, protected readonly to: AudioNode, protected readonly noise: AudioBuffer) {}

  protected voice(source: AudioScheduledSourceNode, when: number, seconds: number, gain: number, attack: number, filter?: Filter, place?: Place) {
    const { c } = this, g = c.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + seconds);
    if (filter) {
      const f = c.createBiquadFilter();
      f.type = filter[0];
      f.frequency.setValueAtTime(filter[1], when);
      f.frequency.exponentialRampToValueAtTime(filter[2], when + seconds);
      f.Q.value = filter[3];
      source.connect(f).connect(g);
    } else source.connect(g);
    let end: AudioNode = g;
    if (place?.pan) {
      const p = c.createStereoPanner();
      p.pan.value = place.pan;
      end = g.connect(p);
    }
    end.connect(this.to);
    if (place?.far && this.echo) {
      const send = c.createGain();
      send.gain.value = place.far;
      end.connect(send).connect(this.echo);
    }
    source.start(when);
    source.stop(when + seconds + 0.02);
    this.live.add(source);
    source.onended = () => {
      this.live.delete(source);
      end.disconnect();
      g.disconnect();
    };
  }
  protected note(type: OscillatorType, from: number, to: number, when: number, seconds: number, gain: number, attack = 0.004, filter?: Filter, place?: Place) {
    const o = this.c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, when);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, when + Math.min(seconds, 0.12));
    this.voice(o, when, seconds, gain, attack, filter, place);
  }
  protected air(when: number, seconds: number, gain: number, attack: number, filter: Filter, place?: Place) {
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    this.voice(s, when, seconds, gain, attack, filter, place);
  }
}
