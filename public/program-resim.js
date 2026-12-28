// Haftalık ders programını resim (PNG) olarak indirir. Yalnızca "Programı indir"e basınca yüklenir; resim bu cihazda çizilir, kişisel bilgi yazılmaz.
const RENK = [['#e8eefb', '#1b459b'], ['#fdeaea', '#b3202a'], ['#e8f5ec', '#1f7a44'], ['#fff1e0', '#a85a00'], ['#f1eafb', '#6b3fa0'], ['#e3f4f6', '#0f6b75'], ['#f6efe6', '#7a5a35'], ['#fbe9f3', '#a02a6b']];
const F = 'Inter, "Segoe UI", Roboto, sans-serif', W = 1400, UST = 118, SOL = 78, SATIR = 74, KENAR = 32;

// Yazıyı kutuya sığdırır: en çok n satır, sığmazsa sonuna üç nokta
export function satirla(olc, yazi, en, n) {
  const out = [];
  let s = '';
  for (const k of String(yazi).split(/\s+/).filter(Boolean)) {
    if (!s || olc(`${s} ${k}`) <= en) s = s ? `${s} ${k}` : k;
    else { out.push(s); s = k; }
  }
  if (s) out.push(s);
  const l = out.slice(0, n);
  if (out.length > n) l[n - 1] += '…';
  return l.map(x => { while (x.length > 2 && olc(x) > en) x = x.replace(/.…?$/, '') + '…'; return x; });
}

// gunler: [{ ad, dersler: [{ code, name, room, inPerson, first, last }] }], saatler: ['8:30', …]
export function ciz(gunler, saatler) {
  const c = document.createElement('canvas'), H = UST + saatler.length * SATIR + 62;
  c.width = W * 2; c.height = H * 2;
  const x = c.getContext('2d'), en = (W - SOL - KENAR) / gunler.length;
  x.scale(2, 2);
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  const yaz = (t, a, b, font, renk, yer = 'left') => { x.font = `${font} ${F}`; x.fillStyle = renk; x.textAlign = yer; x.fillText(t, a, b); };
  yaz('Haftalık Ders Programı', KENAR, 50, '700 28px', '#1b459b');
  x.strokeStyle = '#dfe3ea'; x.lineWidth = 1;
  saatler.forEach((s, i) => { const y = UST + i * SATIR; x.beginPath(); x.moveTo(SOL, y); x.lineTo(W - KENAR, y); x.stroke(); yaz(s, SOL - 12, y + 18, '500 15px', '#5d6675', 'right'); });
  const kodlar = [...new Set(gunler.flatMap(g => g.dersler.map(d => d.code)))];
  gunler.forEach((g, i) => {
    const sol = SOL + i * en;
    x.strokeStyle = '#dfe3ea'; x.beginPath(); x.moveTo(sol, UST); x.lineTo(sol, UST + saatler.length * SATIR); x.stroke();
    yaz(g.ad, sol + en / 2, UST - 16, '700 18px', '#1c2330', 'center');
    for (const d of g.dersler) {
      const [zemin, renk] = RENK[kodlar.indexOf(d.code) % RENK.length], y = UST + d.first * SATIR + 3, h = (d.last - d.first + 1) * SATIR - 6, w = en - 8, tek = d.last === d.first;
      x.save();
      x.beginPath(); x.roundRect(sol + 4, y, w, h, 9); x.fillStyle = zemin; x.fill(); x.clip();
      x.fillStyle = renk; x.fillRect(sol + 4, y, 5, h);
      yaz(d.code, sol + 18, y + 24, '700 18px', renk);
      yaz(satirla(t => x.measureText(t).width, d.room || (d.inPerson ? '' : 'Çevrimiçi'), w - 24, 1)[0] ?? '', sol + 18, y + 44, '600 15px', '#1c2330');
      x.font = `400 14px ${F}`;
      satirla(t => x.measureText(t).width, d.name, w - 24, tek ? 1 : Math.floor((h - 50) / 18)).forEach((s, k) => yaz(s, sol + 18, y + 62 + k * 18, '400 14px', '#4a5363'));
      x.restore();
    }
  });
  yaz('Program değişmiş olabilir; emin olmak için okulun programına bak.', KENAR, H - 24, '400 14px', '#5d6675');
  return c;
}
export async function indir(gunler, saatler) {
  const b = await new Promise((ok, no) => ciz(gunler, saatler).toBlob(v => (v ? ok(v) : no(new Error('Resim oluşturulamadı'))), 'image/png'));
  const url = URL.createObjectURL(b), a = Object.assign(document.createElement('a'), { href: url, download: 'ders-programim.png' });   // telefonda mobile/core.mjs yakalar
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
