function rms(samples) {
  let energy = 0;
  for (const s of samples) energy += s * s;
  return Math.sqrt(energy / samples.length);
}

// Keep the state explicit so two captures never share a crossfade.
export function mixBinauralSafe([left, right = left], state = {}) {
  const mono = new Float32Array(left.length);
  const l = rms(left);
  const r = rms(right);
  const target = l + r > 0 ? l / (l + r) : undefined;
  const from = state.leftWeight ?? target ?? 0.5;
  const to = target ?? from;
  const fade = Math.max(1, Math.round(left.length * 0.05)); // 5 ms per 100 ms frame
  for (let i = 0; i < left.length; i++) {
    const weight = from + (to - from) * Math.min(1, i / fade);
    const sample = left[i] * weight + right[i] * (1 - weight);
    mono[i] = Math.max(-1, Math.min(1, sample));
  }
  return { mono, state: { leftWeight: target } };
}
