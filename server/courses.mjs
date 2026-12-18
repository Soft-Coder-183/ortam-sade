// Derslerim birleştirmesi: Ortam'daki dersler + Uzak'taki ders sayfaları + Piazza sınıfları, ders koduna göre eşleşir.
// Her kaynak tek istek atar (Ortam /derslerim, Uzak ders listesi servisi, Piazza user.status); biri açılamazsa
// diğerleri yine gösterilir ve hangi kaynağın eksik olduğu bildirilir.
import * as ortam from './ortam.mjs';
import { moodle } from './moodle.mjs';
import * as piazza from './piazza.mjs';
import { LoginRequired } from './session.mjs';

// "BİL 214.1", "[BİL 214.1] Sistem Programlama", "BIL 345", "BİL 214.1-2026Güz", "PSI-103" -> "BIL214"
export const courseKey = s => courseKeys(s)[0] ?? null;
// Metindeki bütün ders kodları: ortak açılan Uzak derslerinin adında birden çok kod olabilir ("[YAP 103 / PSİ 103] ...")
export function courseKeys(s) {
  const up = String(s ?? '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C');
  return [...up.matchAll(/(?<![A-Z])([A-Z]{2,4})[\s_-]*(\d{3})(?!\d)/g)].map(m => m[1] + m[2]);
}

// Ders adı karşılaştırması: köşeli ayraçlı kod, parantezli ek, büyük/küçük harf ve Türkçe harfler önemsiz
const nameKey = s => String(s ?? '').replace(/^\s*\[[^\]]*\]/, '').replace(/\([^)]*\)/g, '').toLocaleUpperCase('tr')
  .replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/[^A-Z0-9]/g, '') || null;

const outcome = r => (r.status === 'fulfilled' ? 'ok' : r.reason instanceof LoginRequired ? 'login' : 'error');

export async function derslerim() {
  const [o, u, p] = await Promise.allSettled([ortam.courses(), moodle('uzak').courses(), piazza.classes()]);
  const list = [];
  const byKey = new Map();
  const entry = (key, code, name) => {
    if (key && byKey.has(key)) return byKey.get(key);
    const e = { key: key || code, code, name, ortamId: null, uzak: null, piazza: null };
    list.push(e);
    if (key) byKey.set(key, e);
    return e;
  };
  for (const c of o.value?.courses ?? []) entry(courseKey(c.code), c.code, c.name).ortamId = c.id;

  // Uzak: Ortam'da karşılığı olmayan ders yalnızca eşleşen derslerle aynı dönemdeyse eklenir (eski dönemler karışmasın).
  // Adda ya da kısa adda geçen kodlardan Ortam'daki bir derse uyan seçilir; hiçbiri uymazsa ders adı Ortam'dakiyle
  // karşılaştırılır (bazı Uzak derslerinin adında kod yok), o da uymazsa ilk kod
  const byName = new Map(list.map(e => [nameKey(e.name), e.key]));
  const uz = (u.value ?? []).map(c => {
    const keys = [...courseKeys(c.name), ...courseKeys(c.short)];
    return { ...c, key: keys.find(k => byKey.has(k)) ?? byName.get(nameKey(c.name)) ?? keys[0] ?? null };
  });
  const terms = uz.filter(c => byKey.has(c.key)).map(c => c.category);
  for (const c of uz) {
    if (!byKey.has(c.key) && terms.length && !terms.includes(c.category)) continue;
    const code = (c.name.match(/^\[([^\]]+)\]/) || [])[1] || c.short;
    entry(c.key, code, c.name.replace(/^\[[^\]]+\]\s*/, '')).uzak = { id: c.id, name: c.name };
  }
  for (const n of (p.value ?? []).filter(x => x.active)) {
    entry(courseKey(n.code), n.code, n.name).piazza = { id: n.id, name: n.name, fresh: n.fresh };
  }
  const why = r => (r.status === 'rejected' ? r.reason.message : null);
  return {
    courses: list,
    sources: { ortam: outcome(o), uzak: outcome(u), piazza: outcome(p) },
    errors: { ortam: why(o), uzak: why(u), piazza: why(p) },
  };
}
