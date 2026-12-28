// Güvenlik ve oturum ayarları (.cache/settings.json). Kullanıcı Hesap > Güvenlik ve Oturumlar'dan değiştirir.
//  keepAlive:   oturumlar arka planda düzenli kontrolle açık tutulsun mu
//  autoRelogin: oturum kapanınca kendiliğinden yeniden girilsin mi (1.12.0'dan beri hep açık, ayarı yok)
//  loggedOut:   kullanıcının "Oturumu kapat" dediği siteler: kullanıcı yeniden giriş yapana kadar uygulama bu sitelere girmez
//  sifreOk:     kayıtlı şifreyi en son kabul eden siteler (Hesap > Oturumlar'daki "Şifre" sütunu); şifrenin kendisi burada yoktur
//  sifreRed:    şifresi reddedilen siteler: kullanıcı yeni şifre yazana kadar denenmez (yeniden başlatınca ve telefonun arka plan kontrolünde de)
//  lock:        isteğe bağlı giriş PIN'i (yalnızca tuzlu scrypt özeti saklanır); lockIdle: hareketsizlikte kilitlenme (dakika, 0 = kapalı)
import fs from 'node:fs';
import crypto from 'node:crypto';

const FILE = '.cache/settings.json';
const DEFAULTS = { keepAlive: true, autoRelogin: true, loggedOut: [], sifreOk: [], sifreRed: [], lock: null, lockIdle: 15 };
let s = { ...DEFAULTS };
try { s = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
// 1.12.0: ayar arayüzden kaldırıldı; oturum düşünce her zaman yeniden girilir (kullanıcı çıkış yaptığı siteler hariç)
s.autoRelogin = true;

export const get = () => s;
export function set(patch) {
  s = { ...s, ...patch };
  fs.mkdirSync('.cache', { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(s, null, 1));
  return s;
}
export const setLoggedOut = (site, on) => set({ loggedOut: on ? [...new Set([...s.loggedOut, site])] : s.loggedOut.filter(x => x !== site) });
export const setSifreOk = (site, on) => { if (s.sifreOk.includes(site) !== on) set({ sifreOk: on ? [...s.sifreOk, site] : s.sifreOk.filter(x => x !== site) }); };
export const setSifreRed = (site, on) => { if (s.sifreRed.includes(site) !== on) set({ sifreRed: on ? [...s.sifreRed, site] : s.sifreRed.filter(x => x !== site) }); };
export const isLoggedOut = site => s.loggedOut.includes(site);

// ---------- PIN ----------
const hash = (pin, salt) => crypto.scryptSync(String(pin), Buffer.from(salt, 'hex'), 32).toString('hex');
export const pinValid = pin => /^\d{4,8}$/.test(String(pin ?? ''));
export function setPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  return set({ lock: { salt, hash: hash(pin, salt) } });
}
export const clearPin = () => set({ lock: null });
export function checkPin(pin) {
  if (!s.lock) return true;
  const a = Buffer.from(hash(pin, s.lock.salt), 'hex'), b = Buffer.from(s.lock.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
