/** Counts the moves of a run while it lasts, and cuts to black when she falls. */
export class FlowHud {
  private readonly count = document.createElement('div');
  private readonly dark = document.createElement('div');
  private readonly big = document.createElement('div');
  private bigLeft = 0;
  private shown = 0;
  private left = 0;

  constructor(parent: HTMLElement) {
    this.count.className = 'flow';
    this.dark.className = 'blackout';
    this.big.className = 'big-word';
    parent.append(this.count, this.dark, this.big);
  }

  reset() {
    this.shown = this.left = this.bigLeft = 0;
    this.count.classList.remove('on');
    this.dark.classList.remove('on');
  }

  link(links: number) {
    if (links < 2) return;
    this.shown = links;
    this.left = 1.6;
    this.count.replaceChildren(Object.assign(document.createElement('b'), { textContent: String(links) }), ' in one flow');
    // Restarts the little jump of the number.
    this.count.classList.remove('beat');
    void this.count.offsetWidth;
    this.count.classList.add('beat');
  }

  /** Something rare is said in the middle of the screen. */
  say(text: string, seconds = 2) {
    this.big.textContent = text;
    this.bigLeft = seconds;
  }

  black() {
    this.dark.classList.remove('on');
    void this.dark.offsetWidth;
    this.dark.classList.add('on');
  }

  update(dt: number, playing: boolean, links: number) {
    this.left = links >= this.shown && links > 1 ? Math.max(this.left - dt, 0.4) : this.left - dt;
    this.count.classList.toggle('on', playing && this.left > 0);
    this.big.classList.toggle('on', playing && (this.bigLeft -= dt) > 0);
  }
}
