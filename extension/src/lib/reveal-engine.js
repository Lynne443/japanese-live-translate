function interval(count) {
  return count > 18 ? 10 : count > 8 ? 16 : 28;
}

// Receives cumulative snapshots. Replace only the unrevealed tail.
export class RevealEngine {
  constructor(render) {
    this.render = render;
    this.reset();
  }

  push(id, text) {
    if (this.destroyed || !text.trim()) return;
    if (id !== this.id) {
      if (this.pending.length) this.render(this.id, this.visible + this.pending.join(""));
      this.reset();
      this.id = id;
    }
    if (!text.startsWith(this.visible)) return;
    this.pending = Array.from(text.slice(this.visible.length));
    if (this.timer == null) {
      this.tick();
    } else if (!this.pending.length || interval(this.pending.length) < this.delay) {
      clearTimeout(this.timer);
      this.schedule();
    }
  }

  tick() {
    if (this.pending.length) {
      this.visible += this.pending.shift();
      this.render(this.id, this.visible);
    }
    this.schedule();
  }

  schedule() {
    this.timer = null;
    if (!this.pending.length) return;
    this.delay = interval(this.pending.length);
    this.timer = setTimeout(() => this.tick(), this.delay);
  }

  reset() {
    clearTimeout(this.timer);
    this.timer = null;
    this.id = null;
    this.visible = "";
    this.pending = [];
  }

  destroy() {
    this.reset();
    this.destroyed = true;
  }
}
