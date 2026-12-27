// Dönem ders programı (Açılan Dersler ve haftalık ders planı için): uygulamayla birlikte gelen veri dosyası.
// data/ders-programi.json: { term, updated, courses: [{ c: kod, n: ad, s: [{ s: şube, h: hoca, m: [[gün, başlangıç, bitiş]] }] }] }; derslik yok
// (scripts/program.mjs üretir)
// Dönem başında dosya yenilenir; yeni sürümle ya da tek başına (server/veri.mjs) dağıtılır, ekranda son güncelleme tarihi gösterilir.
import { oku } from './veri.mjs';

export const get = () => oku('ders-programi.json');
