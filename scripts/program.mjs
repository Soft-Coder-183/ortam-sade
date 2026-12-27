// Açılan Dersler verisi: ders-verisi/donemler/*.json (Ortam'ın herkese açık dönem programı) → data/ders-programi.json
// `node scripts/program.mjs [2026-2027-guz]`; ad verilmezse en yeni dönem. İstek atmaz. Sonra `node scripts/dersler.mjs` koşulur.
// Derslik bilgisi bilerek yoktur (uygulamada gösterilmez). Biçim server/program.mjs'in başında.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { surumle } from './veri-surum.mjs';

const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DONEM = path.join(KOK, 'ders-verisi', 'donemler'), HEDEF = path.join(KOK, 'data', 'ders-programi.json');
const SIRA = { guz: 0, bahar: 1, yaz: 2 }, sira = f => { const [y, , m] = f.replace('.json', '').split('-'); return +y * 3 + SIRA[m]; };
const dosya = process.argv[2] ? process.argv[2] + '.json' : fs.readdirSync(DONEM).filter(f => /^\d{4}-\d{4}-(guz|bahar|yaz)\.json$/.test(f)).sort((a, b) => sira(b) - sira(a))[0];
const d = JSON.parse(fs.readFileSync(path.join(DONEM, dosya), 'utf8')), eski = JSON.parse(fs.readFileSync(HEDEF, 'utf8'));
const courses = d.dersler.map(c => ({ c: c.kod, n: c.ad, s: c.subeler.map(s => ({ s: s.sube, h: s.hoca.join(', '), m: s.saatler.map(m => m.slice(0, 3)) })) }));
// Dönem dosyasında kodu olmayan etkinlikler (yabancı dil kulüpleri) yer almaz: aynı dönemin eski dosyasındakiler korunur
if (eski.term === d.donem) for (const c of eski.courses) if (!/\d/.test(c.c) && !courses.some(x => x.c === c.c)) courses.push({ ...c, s: c.s.map(s => ({ ...s, m: s.m.map(m => m.slice(0, 3)) })) });
courses.sort((a, b) => a.c.localeCompare(b.c, 'tr'));
fs.writeFileSync(HEDEF, JSON.stringify({ term: d.donem, updated: d.guncelleme, courses }));
surumle();
console.log(`${d.donem}: ${courses.length} ders, ${courses.reduce((a, c) => a + c.s.length, 0)} şube (önce ${eski.courses.length} ders)`);
