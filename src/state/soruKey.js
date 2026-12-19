// ── Soru anahtarı (benzersiz _uid) ─────────────────────────
// Bazı fasiküllerde (ör. Tyt Geometri Konu Anlatımlı) aynı altKonu kimliği
// ("konu-testi-1", "uygulama-sorulari"...) onlarca üst konuda tekrar eder.
// Eski anahtar `${fasikulId}__${altKonuId}_${soruNo}` bu yüzden konular
// arasında ÇAKIŞIYORDU: bir konudaki cevap öbür konunun aynı numaralı
// sorusunu "çözülmüş" gösteriyor, "Testi sıfırla" tüm konulardaki cevapları
// siliyordu. Çakışan (belirsiz) altKonu kimlikleri için anahtara konu kimliği
// eklenir; çakışmayan fasiküllerin anahtarı DEĞİŞMEZ (eski kayıtlar geçerli).
//
// Saf fonksiyonlar — DOM/Firestore bilmez, node ile test edilebilir.

const _ambCache = new WeakMap();

// Birden fazla üst konuda bulunan altKonu kimlikleri.
export function ambiguousAltIds(fasikul){
  if(!fasikul) return new Set();
  const cached = _ambCache.get(fasikul);
  if(cached && cached.n === (fasikul.konular || []).length) return cached.set;
  const sayac = new Map();
  (fasikul.konular || []).forEach(k=>{
    const gorulen = new Set();
    (k.altKonular || []).forEach(ak=>{
      if(ak.id == null || gorulen.has(ak.id)) return;
      gorulen.add(ak.id);
      sayac.set(ak.id, (sayac.get(ak.id) || 0) + 1);
    });
  });
  const set = new Set([...sayac].filter(([,n])=>n > 1).map(([id])=>id));
  _ambCache.set(fasikul, {n:(fasikul.konular || []).length, set});
  return set;
}

export function legacySoruUid(fasikul, ak, no){
  return `${fasikul.id}__${ak.id}_${no}`;
}

export function soruUid(fasikul, konu, ak, no){
  if(konu?.id != null && ambiguousAltIds(fasikul).has(ak.id)){
    return `${fasikul.id}__${konu.id}__${ak.id}_${no}`;
  }
  return legacySoruUid(fasikul, ak, no);
}

// altKonu başına oturum içi istatistik anahtarı (appState.altKonuStats).
export function altStatKey(fasikul, konu, ak){
  if(konu?.id != null && ambiguousAltIds(fasikul).has(ak.id)) return `${konu.id}/${ak.id}`;
  return ak.id;
}

function _tarihYeni(a, b){ return String(a?.tarih || '') >= String(b?.tarih || ''); }

// Eski (çakışan) anahtarlarla kaydedilmiş cevapları ve hatalıları, kaydın
// KENDİ konu adına bakarak yeni anahtara taşır. Yerinde (in-place) değiştirir.
// Dönüş: {cozum:[{from,to}], hatali:[{from,to}], cozulemeyen:n}
//  - Konusu bulunamayan / o konuda böyle bir sorusu olmayan kayıt DEĞİŞTİRİLMEZ.
//  - Yeni anahtarda zaten kayıt varsa daha yeni tarihli olan kalır.
//  - Taşınan cevap _synced:false olur (yeni anahtarla buluta yeniden yazılır).
export function migrateLegacyKeys(fasikul, sorularState, hatalilar){
  const sonuc = {cozum:[], hatali:[], cozulemeyen:0};
  const belirsiz = ambiguousAltIds(fasikul);
  if(!fasikul?.id || !belirsiz.size) return sonuc;

  // altKonuId → o kimliği taşıyan konular
  const adaylar = new Map();
  (fasikul.konular || []).forEach(k=>{
    (k.altKonular || []).forEach(ak=>{
      if(!belirsiz.has(ak.id)) return;
      if(!adaylar.has(ak.id)) adaylar.set(ak.id, []);
      adaylar.get(ak.id).push({konu:k, ak});
    });
  });

  const konuBul = (altId, konuAd, konuId) => {
    const liste = adaylar.get(altId) || [];
    return liste.find(c => (konuId != null && c.konu.id === konuId))
        || liste.find(c => konuAd && c.konu.ad === konuAd)
        || null;
  };
  // Soru numarası main.js'deki ile aynı kuralla bulunur: no ?? soruNo ?? sıra
  const soruVarMi = (ak, no) =>
    !Array.isArray(ak.sorular) || !ak.sorular.length
    || ak.sorular.some((s, i) => String(s.no ?? s.soruNo ?? (i + 1)) === String(no));

  // "<fasikulId>__<altKonuId>_<no>" → {altId, no}
  const eskiAnahtariCoz = (key) => {
    const onEk = `${fasikul.id}__`;
    if(typeof key !== 'string' || !key.startsWith(onEk)) return null;
    const kalan = key.slice(onEk.length);
    for(const altId of belirsiz){
      if(kalan.startsWith(`${altId}_`)){
        const no = kalan.slice(altId.length + 1);
        if(no && !no.includes('__')) return {altId, no};
      }
    }
    return null;
  };

  Object.keys(sorularState || {}).forEach(key=>{
    const p = eskiAnahtariCoz(key);
    if(!p) return;
    const kayit = sorularState[key];
    if(!kayit || !kayit.answered) return;
    const hedef = konuBul(p.altId, kayit.konu, null);
    if(!hedef || !soruVarMi(hedef.ak, p.no)){ sonuc.cozulemeyen++; return; }
    const yeni = soruUid(fasikul, hedef.konu, hedef.ak, p.no);
    if(yeni === key) return;
    const mevcut = sorularState[yeni];
    if(!mevcut || !mevcut.answered || !_tarihYeni(mevcut, kayit)){
      sorularState[yeni] = {...kayit, _synced:false};
    }
    delete sorularState[key];
    sonuc.cozum.push({from:key, to:yeni});
  });

  if(Array.isArray(hatalilar)){
    for(let i = hatalilar.length - 1; i >= 0; i--){
      const h = hatalilar[i];
      const p = h && eskiAnahtariCoz(h.soruKey);
      if(!p) continue;
      const hedef = konuBul(p.altId, h.konu, h.konuId);
      if(!hedef || !soruVarMi(hedef.ak, p.no)){ sonuc.cozulemeyen++; continue; }
      const yeni = soruUid(fasikul, hedef.konu, hedef.ak, p.no);
      if(hatalilar.some((x, j) => j !== i && x.soruKey === yeni)){
        sonuc.hatali.push({from:h.soruKey, to:yeni, silindi:true});
        hatalilar.splice(i, 1);
        continue;
      }
      sonuc.hatali.push({from:h.soruKey, to:yeni});
      h.soruKey = yeni;
      h.konuId = hedef.konu.id ?? h.konuId;
    }
  }
  return sonuc;
}

// İki altKonu nesnesi AYNI konudaki AYNI test mi? Çakışan kimliklerde yalnız
// id karşılaştırmak farklı konulardaki "Konu Testi 1"leri aynı sanıyordu.
// ({...alt} kopyaları _statKey ile tanınır.)
export function sameAlt(a, b){
  if(a === b) return true;
  if(!a || !b) return false;
  return a.id === b.id && (a._statKey || a.id) === (b._statKey || b.id);
}

// Bir altKonu nesnesinin ait olduğu üst konu. Eskiden `ak.id === altKonu.id`
// ile ilk eşleşen konu dönüyordu: çakışan kimliklerde HER ZAMAN ilk konu
// ("Doğruda Açılar") bulunuyor, cevaplar yanlış konu adıyla kaydediliyordu.
// Sıra: nesne kimliği → _statKey (kopya nesne) → aktif konu → ilk id eşleşmesi.
export function findParentKonu(fasikul, altKonu, aktifKonu){
  const konular = fasikul?.konular || [];
  if(!konular.length || !altKonu) return null;
  const tam = konular.find(k => (k.altKonular || []).some(ak => ak === altKonu));
  if(tam) return tam;
  if(altKonu._statKey){
    const m = konular.find(k => (k.altKonular || []).some(ak => ak._statKey === altKonu._statKey));
    if(m) return m;
  }
  const idVar = k => (k.altKonular || []).some(ak => ak.id === altKonu.id);
  if(aktifKonu && konular.includes(aktifKonu) && idVar(aktifKonu)) return aktifKonu;
  return konular.find(idVar) || null;
}
