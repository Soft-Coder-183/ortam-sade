// Düzenli kontroller okulun günlüğünde saat gibi tekrar eden istekler olarak görünür; her tur rastgele kaydırılır
// (ör. 60 dk yerine 55-65 dk). Kontrol sayısı değişmez, yalnızca anları düzensizleşir.
export const FRAC = 0.08;
export const jitter = (ms, frac = FRAC) => Math.round(ms * (1 - frac + Math.random() * 2 * frac));

// setInterval gibi, ama her turdan sonra bir sonrakini yeniden rastgele kurar. first: ilk turun beklemesi (ms).
export function repeat(fn, ms, { first = null, frac = FRAC } = {}) {
  let t = null, stopped = false;
  const arm = delay => {
    t = setTimeout(async () => {
      try { await fn(); } catch {}
      if (!stopped) arm(jitter(ms, frac));
    }, delay);
  };
  arm(first ?? jitter(ms, frac));
  return { stop() { stopped = true; clearTimeout(t); } };
}
