// Short control tips for the start of a fight. One shows at a time, when it is
// useful, and goes as soon as the player has done what it describes. The full
// list of controls lives in Controls and settings, which the pause menu opens.
const $ = id => document.getElementById(id);
const LONG = 9, GAP = 2.5, MOST = 3;

// when: the moment the tip helps. did: the player has found it on their own.
// Each line is written once, with k() filling in the key or the pad button.
const TIPS = [
  { id: 'beam', when: () => true, did: P => !!P.beam, text: k => `${k('Hold left click', 'fire')} charge a beam, let go to fire` },
  { id: 'strike', when: () => true, did: P => P.meleeT > 0, text: k => `${k('Right click', 'melee')} strike, hold to grab` },
  { id: 'power', urgent: true, when: P => P.energy < 22, did: P => P.pw > .3, text: k => `${k('Q', 'power')} hold to power up and refill energy` },
  { id: 'moves', when: P => P.energy > 60, did: P => !!P.tech?.active, text: k => `${k('Z', 'signature')} signature ${k('X', 'special')} special` },
  { id: 'lock', when: (P, G) => G.levelTime > 8 && G.rival && !G.rival.dead, did: (P, G) => G.track, text: k => `${k('Tab', 'lock')} lock on to your rival` },
  { id: 'travel', when: (P, G) => G.levelTime > 20, did: P => P.air, text: k => `${k('Shift', 'run')} run ${k('Space', 'up')} leap or fly` },
];

export class Tips {
  constructor(pad) { this.pad = pad; this.reset(); }
  reset() { this.now = null; this.left = 0; this.wait = 1.2; this.shown = 0; this.done = new Set(); this.seen = new Set(); this.show(false); }
  show(on) { $('keys')?.classList.toggle('on', on); }
  // Write the tip for both inputs; the stylesheet picks the one in use.
  draw() {
    if (!this.now) return;
    const pad = this.pad;
    $('keys').innerHTML = `<p>${this.now.text(key => `<kbd>${key}</kbd>`)}</p>`;
    $('padkeys').innerHTML = `<p>${this.now.text((_, action) => `<kbd>${pad.label(action)}</kbd>`)}</p>`;
  }
  step(G, dt) {
    const P = G.player;
    for (const t of TIPS) if (!this.done.has(t.id) && t.did(P, G)) this.done.add(t.id);
    if (this.now) {
      if ((this.left -= dt) > 0 && !this.done.has(this.now.id)) return;
      this.now = null; this.wait = GAP; this.show(false); return;
    }
    if ((this.wait -= dt) > 0 || P.morph || P.dead || G.outcome) return;
    const t = TIPS.find(t => !this.done.has(t.id) && !this.seen.has(t.id) && (t.urgent || this.shown < MOST) && t.when(P, G));
    if (!t) return;
    this.now = t; this.left = LONG; this.seen.add(t.id); if (!t.urgent) this.shown++;
    this.draw(); this.show(true);
  }
}
