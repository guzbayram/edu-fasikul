/**
 * Soru anahtarı çakışması testleri.  Çalıştırma: node tests/soruKey.test.js
 * Gerçek geometri fasikülü JSON'u ile eski (çakışan) anahtarların doğru
 * konuya taşındığını doğrular.
 */
import fs from 'node:fs';
import { ambiguousAltIds, soruUid, legacySoruUid, altStatKey, migrateLegacyKeys, sameAlt, findParentKonu } from '../src/state/soruKey.js';

let pass = 0, fail = 0;
function ok(desc, cond, detail=''){ if(cond){ pass++; console.log(`  \x1b[32m✓\x1b[0m ${desc}`); } else { fail++; console.log(`  \x1b[31m✗ ${desc}\x1b[0m ${detail}`); } }

const geo = JSON.parse(fs.readFileSync(new URL('../1-0-Edu-Fasikul/24-Aktif - Tyt Geometri Konu Anlatımlı.json', import.meta.url), 'utf8'));
geo.id = 'aktif-tyt-geometri-konu-anlatimli';
const konu = ad => geo.konular.find(k=>k.ad===ad);
const alt = (k, ad) => k.altKonular.find(a=>a.ad===ad);
const dogruda = konu('Doğruda Açılar'), cokgen = konu('Çokgenler - Dörtgenler'), paralel = konu('Paralelkenar - Eşkenar Dörtgen');
const uyg = k => alt(k, 'Uygulama Soruları');

console.log('\n▶ Anahtar üretimi');
const amb = ambiguousAltIds(geo);
ok('uygulama-sorulari ve konu-testi-1 belirsiz', amb.has('uygulama-sorulari') && amb.has('konu-testi-1'));
const k1 = soruUid(geo, cokgen, uyg(cokgen), 3), k2 = soruUid(geo, dogruda, uyg(dogruda), 3);
ok('iki konuda aynı numaralı soru farklı anahtar alır', k1 !== k2, `${k1} / ${k2}`);
ok('anahtar fasikül önekiyle başlar', k1.startsWith(`${geo.id}__`));
const tekil = {id:'x-fas', konular:[{id:'a', ad:'A', altKonular:[{id:'t1', ad:'T1', sorular:[{no:1}]}]},{id:'b', ad:'B', altKonular:[{id:'t2', ad:'T2', sorular:[{no:1}]}]}]};
ok('çakışmayan fasikülde anahtar DEĞİŞMEZ', soruUid(tekil, tekil.konular[0], tekil.konular[0].altKonular[0], 1) === 'x-fas__t1_1');
ok('altStatKey konuya göre ayrışır', altStatKey(geo, cokgen, uyg(cokgen)) !== altStatKey(geo, dogruda, uyg(dogruda)));

console.log('\n▶ Eski kayıtların taşınması (öğrencinin gerçek durumu)');
const eski = (k, ad, no) => `${legacySoruUid(geo, alt(k, ad), no)}`;
const rec = (k, altAd, tarih, extra={}) => ({answered:true, correct:true, skipped:false, fasikulId:geo.id, konu:k.ad, altKonu:altAd, tarih, _synced:true, ...extra});
const state = {
  [eski(cokgen,'Uygulama Soruları',15)]: rec(cokgen,'Uygulama Soruları','2026-12-19T08:48:00Z'),
  [eski(dogruda,'Uygulama Soruları',3)]: rec(dogruda,'Uygulama Soruları','2026-12-19T10:03:00Z'),
  [eski(paralel,'Uygulama Soruları',1)]: rec(paralel,'Uygulama Soruları','2026-12-19T10:03:00Z'),
  [eski(dogruda,'Konu Testi 1',9)]: rec(dogruda,'Konu Testi 1','2026-12-19T09:00:00Z'),
  [eski(dogruda,'Uygulama Soruları',999)]: rec(dogruda,'Uygulama Soruları','2026-09-19T08:00:00Z'),   // o konuda böyle soru yok
  [eski(dogruda,'Uygulama Soruları',4)]: rec({ad:'Silinmiş Konu'},'Uygulama Soruları','2026-09-19T08:00:00Z'), // konu manifestte yok
  'baska-fasikul__konu-testi-1_1': rec(dogruda,'Konu Testi 1','2026-09-19T08:00:00Z'),
};
const hatalilar = [
  {soruKey: eski(cokgen,'Uygulama Soruları',15), konu:cokgen.ad, konuId:cokgen.id, fasikulId:geo.id, yanlisSayisi:1},
];
const s = migrateLegacyKeys(geo, state, hatalilar);
const yeniC = soruUid(geo, cokgen, uyg(cokgen), 15);
ok('Çokgenler 15. soru kendi konusunun anahtarına taşındı', state[yeniC]?.konu === cokgen.ad && state[yeniC]?._synced === false);
ok('Doğruda Açılar 3. soru ayrı anahtara taşındı', state[soruUid(geo, dogruda, uyg(dogruda), 3)]?.konu === dogruda.ad);
ok('Paralelkenar 1. soru ayrı anahtara taşındı', state[soruUid(geo, paralel, uyg(paralel), 1)]?.konu === paralel.ad);
ok('Konu Testi 1 / Doğruda Açılar 9 taşındı', !!state[soruUid(geo, dogruda, alt(dogruda,'Konu Testi 1'), 9)]);
ok('eski çakışan anahtarlar kalmadı (çözülenler için)', !state[eski(cokgen,'Uygulama Soruları',15)] && !state[eski(dogruda,'Uygulama Soruları',3)]);
ok('çözülemeyen kayıtlar olduğu gibi duruyor', !!state[eski(dogruda,'Uygulama Soruları',999)] && !!state[eski(dogruda,'Uygulama Soruları',4)]);
ok('çözülemeyen sayısı 2', s.cozulemeyen === 2, String(s.cozulemeyen));
ok('başka fasikülün kaydına dokunulmadı', !!state['baska-fasikul__konu-testi-1_1']);
ok('hatalı kaydın soruKey değeri güncellendi', hatalilar[0].soruKey === yeniC);
ok('toplam 4 cevap taşındı', s.cozum.length === 4, String(s.cozum.length));

console.log('\n▶ Tekrar çalıştırma (idempotent)');
const s2 = migrateLegacyKeys(geo, state, hatalilar);
ok('ikinci çalıştırmada taşınacak yeni kayıt yok', s2.cozum.length === 0 && s2.hatali.length === 0);

console.log('\n▶ Çakışma: yeni anahtarda zaten kayıt varsa yeni tarihli kalır');
const st3 = {
  [eski(cokgen,'Uygulama Soruları',2)]: rec(cokgen,'Uygulama Soruları','2026-09-01T00:00:00Z', {selected:'ESKI'}),
  [soruUid(geo, cokgen, uyg(cokgen), 2)]: rec(cokgen,'Uygulama Soruları','2026-12-19T00:00:00Z', {selected:'YENI'}),
};
migrateLegacyKeys(geo, st3, []);
ok('daha yeni kayıt korundu', st3[soruUid(geo, cokgen, uyg(cokgen), 2)].selected === 'YENI');
ok('eski anahtar silindi', !st3[eski(cokgen,'Uygulama Soruları',2)]);

console.log('\n▶ Üst konu bulma (yanlış konu adıyla kayıt hatası)');
(()=>{
  // Uygulamada reader/index.js fasikül açılırken tüm altKonulara _statKey atar.
  for(const k of geo.konular) k.altKonular.forEach(a => { a._statKey = altStatKey(geo, k, a); });
  const hepsi = [dogruda, cokgen, paralel].every(k => findParentKonu(geo, alt(k,'Uygulama Soruları'), null) === k);
  ok('her test kendi konusunu bulur (eskiden hep ilk konu)', hepsi);
  const kopya = {...alt(cokgen,'Uygulama Soruları')};
  ok('kopya nesne _statKey ile doğru konuyu bulur', findParentKonu(geo, kopya, dogruda) === cokgen);
  const kimliksiz = {id:'uygulama-sorulari'};
  ok('kimlikten başka bilgi yoksa aktif konu tercih edilir', findParentKonu(geo, kimliksiz, paralel) === paralel);
  ok('sameAlt farklı konulardaki aynı kimlikli testleri ayırır', !sameAlt(alt(cokgen,'Konu Testi 1'), alt(dogruda,'Konu Testi 1')));
  ok('sameAlt kopyayı aynı test sayar', sameAlt({...alt(cokgen,'Uygulama Soruları')}, alt(cokgen,'Uygulama Soruları')));
})();

console.log(`\n${'═'.repeat(50)}\n  Toplam: ${pass+fail} test | ${pass} geçti | ${fail} başarısız\n`);
process.exit(fail ? 1 : 0);
