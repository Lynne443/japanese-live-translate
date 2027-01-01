// One snapshot per update. A text.done can be followed by a second response.done.
export class StreamAssembler {
  constructor() {
    this.pending = new Map();
    this.finished = new Set();
  }

  reset() {
    this.pending.clear();
    this.finished.clear();
  }

  delta(responseId, text) {
    if (this.finished.has(responseId) || typeof text !== "string" || !text.trim()) return;
    const previous = this.pending.get(responseId) ?? "";
    // Some streams send cumulative snapshots. Preserve repeated single characters.
    if (previous === text && [...text].length > 1) return;
    const merged = text.length > previous.length && text.startsWith(previous)
      ? text : previous + text;
    this.pending.set(responseId, merged);
    return { responseId, text: merged, isFinal: false };
  }

  done(responseId, text) {
    if (this.finished.has(responseId)) return;
    const final = typeof text === "string" && text.trim() ? text : this.pending.get(responseId);
    if (!final) return;
    this.pending.delete(responseId);
    this.finished.add(responseId);
    if (this.finished.size > 500) this.finished.delete(this.finished.values().next().value);
    return { responseId, text: final, isFinal: true };
  }
}
