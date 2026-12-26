// Tanıtımda (ekran görüntüleri, tarayıcı demosu) uygulama içi aramanın baktığı sahte "önbellek": veri.mjs'in yanıtları.
import { yanitla } from './veri.mjs';

const UCLAR = ['derslerim', 'notlar', 'exams', 'schedule', 'piazza', 'piazza-feed?nid=pz214', 'piazza-resources?nid=pz214', 'uzak', 'uzak-course?id=4102', 'uzakydb', 'webmail?mbox=INBOX', 'ubs'];
const al = (d, ad) => new Promise((ok, red) => yanitla({ request: () => ({ url: () => 'http://t.local/api/' + ad, method: () => 'GET', postData: () => null }),
  fulfill: r => ok(r.status && r.status !== 200 ? null : JSON.parse(r.body)), continue: () => ok(null) }, d).catch(red));
export const kayitlar = async d => (await Promise.all(UCLAR.map(async ad => [ad, await al(d, ad)]))).filter(x => x[1]);
