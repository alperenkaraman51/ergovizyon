// =====================================================================
// env.js — Çevresel ergonomi kriterleri: gürültü, aydınlatma, ısıl konfor,
// hava kalitesi. Bu kriterler iki makalede (Aydın 2021, Kurteş & Aydın 2024)
// yer almaz; aşağıdaki yönetmelik ve standartlardan alınmıştır.
// "YORUM" etiketli bantlar kaynakta sayısal karşılığı olmayan ara
// değerlerdir ve tarafımızdan seçilmiştir.
// =====================================================================

export const ENV_SOURCES = {
  gurultu: "Çalışanların Gürültü ile İlgili Risklerden Korunmalarına Dair Yönetmelik (Resmî Gazete 28721, 28.07.2013), Madde 5 — maruziyet eylem ve sınır değerleri",
  asr37: "ASR A3.7 \"Lärm\" — Almanya İşyerleri Teknik Kuralı (BAuA): ağırlıklı zihinsel işte ≤ 55 dB(A), rutin ofis işinde ≤ 70 dB(A)",
  en12464: "TS EN 12464-1 Işık ve aydınlatma — İş yerlerinin aydınlatılması — Bölüm 1: Kapalı alanlar (Ēm, UGR, Ra değerleri)",
  iso7730: "TS EN ISO 7730 Isıl ortamın ergonomisi — PMV ve PPD indisleri ve yerel ısıl konfor kriterleri",
  asr35: "ASR A3.5 \"Raumtemperatur\" — BAuA: faaliyete göre en düşük hava sıcaklığı, 26 / 30 / 35 °C eşikleri",
  asr36: "ASR A3.6 \"Lüftung\" — BAuA: CO₂ 1000 / 2000 ppm eşikleri, sıcaklığa göre en yüksek bağıl nem",
  bina: "İşyeri Bina ve Eklentilerinde Alınacak Sağlık ve Güvenlik Önlemlerine İlişkin Yönetmelik (Resmî Gazete 28710, 17.07.2013) — aydınlatma, sıcaklık ve havalandırma genel hükümleri",
};

const lvTxt = ["UYGUN", "DİKKAT", "RİSKLİ"];
const f1 = v => (Math.round(v * 10) / 10).toFixed(1);

// ---------------------------------------------------------------------
// A ağırlıklandırma (IEC 61672-1)
// ---------------------------------------------------------------------
export function aWeightDb(f) {
  if (f <= 0) return -Infinity;
  const f2 = f * f;
  const ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return 20 * Math.log10(ra) + 2.0;
}

// ---------------------------------------------------------------------
// GÜRÜLTÜ
// ---------------------------------------------------------------------
export const NOISE_TASKS = [
  ["zihinsel", "Ağırlıklı zihinsel iş (ofis, tasarım, eğitim)", 55],
  ["rutin", "Rutin ofis işi / basit işler", 70],
  ["uretim", "Üretim / atölye (yalnız yönetmelik)", null],
];

export function evalNoise({ leq, lmax, hours, task, src }) {
  if (leq == null) return { score: "--", level: 0, label: "Ölçüm yok", action: "Mikrofonu başlatın ya da ölçülen Leq değerini girin", rows: [], na: true };
  const lex = leq + 10 * Math.log10(Math.max(hours, 0.01) / 8);
  const rows = [];
  const l1 = lex < 80 ? 0 : lex < 85 ? 1 : 2;
  const t1 = lex < 80 ? "Alt eylem değerinin (80) altında"
    : lex < 85 ? "Alt eylem değeri aşıldı: kulak koruyucu sağlanmalı, bilgilendirme ve eğitim"
    : lex < 87 ? "Üst eylem değeri aşıldı: kulak koruyucu kullanımı zorunlu, teknik/idari önlem programı"
    : "Maruziyet sınır değeri (87) aşılmış olabilir: derhal önlem (sınır değer kulak koruyucu etkisiyle değerlendirilir)";
  rows.push({ k: "Günlük maruziyet LEX,8h", m: `${f1(lex)} dB(A) · Leq ${f1(leq)} dB(A), ${hours} sa`, lim: "80 / 85 / 87 dB(A)", lv: l1, txt: t1, src, ref: "Gürültü Yön. md.5" });
  const T = NOISE_TASKS.find(t => t[0] === task);
  if (T?.[2] != null) {
    const lim = T[2], l2 = leq <= lim ? 0 : leq <= lim + 3 ? 1 : 2;
    rows.push({ k: "Ortam gürültüsü (işin türüne göre)", m: `Leq ${f1(leq)} dB(A)`, lim: `≤ ${lim} dB(A)`, lv: l2,
      txt: l2 === 0 ? "Sınırın altında" : l2 === 1 ? "Sınırda (+3 dB ölçüm belirsizliği bandı — YORUM)" : "Sınır aşıldı: kaynak, yalıtım, yerleşim önlemleri", src, ref: "ASR A3.7" });
  }
  if (lmax != null) rows.push({ k: "En yüksek 1 sn seviye", m: `${f1(lmax)} dB(A)`, lim: "bilgi", lv: null, txt: "Tepe basıncı (135/137/140 dB(C)) mikrofonla ölçülemez", src, ref: "Gürültü Yön. md.5" });
  const level = Math.max(...rows.filter(r => r.lv != null).map(r => r.lv));
  return { score: f1(leq), unit: "dB(A)", level, label: `${lvTxt[level]} · LEX,8h ${f1(lex)} dB(A)`, action: "", rows, lex };
}

// ---------------------------------------------------------------------
// AYDINLATMA
// ---------------------------------------------------------------------
export const LIGHT_TASKS = [ // [anahtar, iş, Ēm lx, UGR_L, Ra]
  ["ofis", "Yazma, okuma, veri işleme (ofis)", 500, 19, 80],
  ["cad", "CAD istasyonu", 500, 19, 80],
  ["teknik", "Teknik çizim", 750, 16, 80],
  ["toplanti", "Toplantı / konferans", 500, 19, 80],
  ["dosya", "Dosyalama, fotokopi", 300, 19, 80],
  ["resepsiyon", "Resepsiyon masası", 300, 22, 80],
  ["arsiv", "Arşiv", 200, 25, 80],
  ["mutfak", "Mutfak (restoran)", 500, 22, 80],
  ["koridor", "Koridor / dolaşım alanı", 100, 28, 40],
];

export function evalLight({ lux, task, cam }) {
  const T = LIGHT_TASKS.find(t => t[0] === task) ?? LIGHT_TASKS[0];
  const [, name, Em, ugr, ra] = T;
  const rows = [];
  let main = null;
  if (lux > 0) {
    const l = lux >= Em ? 0 : lux >= 0.75 * Em ? 1 : 2;
    rows.push({ k: "Çalışma yüzeyi aydınlık düzeyi", m: `${Math.round(lux)} lx`, lim: `Ēm ≥ ${Em} lx`, lv: l,
      txt: l === 0 ? "Yeterli" : l === 1 ? "Gerekenin %75'i ile %100'ü arası (bant: YORUM)" : "Yetersiz aydınlatma: göz yorgunluğu, öne eğilme riski", src: "MANUEL", ref: "TS EN 12464-1" });
    if (lux > 4 * Em) rows.push({ k: "Aşırı aydınlık", m: `${Math.round(lux)} lx`, lim: `> ${4 * Em} lx (YORUM)`, lv: 1, txt: "Doğrudan güneş / kamaşma olasılığı", src: "MANUEL", ref: "YORUM" });
    main = l;
  } else {
    rows.push({ k: "Çalışma yüzeyi aydınlık düzeyi", m: "ölçülmedi", lim: `Ēm ≥ ${Em} lx`, lv: null, txt: "Lüksmetre (ya da telefon ışık ölçer) ile masa üzerinde ölçüp girin", src: "MANUEL", ref: "TS EN 12464-1" });
  }
  rows.push({ k: "Kamaşma sınırı / renk", m: "kamerayla ölçülemez", lim: `UGR ≤ ${ugr} · Ra ≥ ${ra}`, lv: null, txt: "Armatür ve lamba kataloğundan kontrol edilir", src: "", ref: "TS EN 12464-1" });
  if (cam) {
    const lb = cam.mean < 50 ? 2 : cam.mean < 80 ? 1 : 0;
    rows.push({ k: "Kamera: sahne parlaklığı", m: `${Math.round(cam.mean)} / 255`, lim: "≥ 80 (YORUM)", lv: lb,
      txt: lb === 0 ? "Sahne yeterince aydınlık görünüyor" : "Sahne loş görünüyor (kamera otomatik pozlaması nedeniyle yalnız gösterge)", src: "KAMERA", ref: "YORUM" });
    if (cam.ratio != null) {
      const lr = cam.ratio > 3 ? 2 : cam.ratio > 2 ? 1 : 0;
      rows.push({ k: "Kamera: arka plan / yüz parlaklık oranı", m: `${cam.ratio.toFixed(2)}×`, lim: "≤ 2× (YORUM)", lv: lr,
        txt: lr === 0 ? "Belirgin arka ışık yok" : "Arkada parlak kaynak (pencere/lamba): kamaşma ve yüksek kontrast — ekranı/masayı pencereye dik konumlayın", src: "KAMERA", ref: "YORUM" });
      main = Math.max(main ?? 0, lr);
    }
    if (main == null) main = lb;
  }
  const level = main ?? 0;
  return { score: lux > 0 ? Math.round(lux) : "--", unit: "lx", level, label: lux > 0 || cam ? `${lvTxt[level]} · ${name}` : "Ölçüm yok", action: `Gereken Ēm ${Em} lx`, rows, na: !(lux > 0) && !cam };
}

// ---------------------------------------------------------------------
// ISIL KONFOR — ISO 7730 PMV/PPD (Ek D algoritması)
// ---------------------------------------------------------------------
export function pmvPpd(ta, tr, vel, rh, met, clo, wme = 0) {
  const pa = rh * 10 * Math.exp(16.6536 - 4030.183 / (ta + 235));
  const icl = 0.155 * clo, m = met * 58.15, w = wme * 58.15, mw = m - w;
  const fcl = icl <= 0.078 ? 1 + 1.29 * icl : 1.05 + 0.645 * icl;
  const hcf = 12.1 * Math.sqrt(vel);
  const taa = ta + 273, tra = tr + 273;
  const tcla = taa + (35.5 - ta) / (3.5 * icl + 0.1);
  const p1 = icl * fcl, p2 = p1 * 3.96, p3 = p1 * 100, p4 = p1 * taa;
  const p5 = 308.7 - 0.028 * mw + p2 * Math.pow(tra / 100, 4);
  let xn = tcla / 100, xf = tcla / 50, hc = hcf, n = 0;
  while (Math.abs(xn - xf) > 0.00015 && n++ < 150) {
    xf = (xf + xn) / 2;
    const hcn = 2.38 * Math.pow(Math.abs(100 * xf - taa), 0.25);
    hc = Math.max(hcf, hcn);
    xn = (p5 + p4 * hc - p2 * Math.pow(xf, 4)) / (100 + p3 * hc);
  }
  const tcl = 100 * xn - 273;
  const hl1 = 3.05e-3 * (5733 - 6.99 * mw - pa);
  const hl2 = mw > 58.15 ? 0.42 * (mw - 58.15) : 0;
  const hl3 = 1.7e-5 * m * (5867 - pa);
  const hl4 = 0.0014 * m * (34 - ta);
  const hl5 = 3.96 * fcl * (Math.pow(xn, 4) - Math.pow(tra / 100, 4));
  const hl6 = fcl * hc * (tcl - ta);
  const ts = 0.303 * Math.exp(-0.036 * m) + 0.028;
  const pmv = ts * (mw - hl1 - hl2 - hl3 - hl4 - hl5 - hl6);
  const ppd = 100 - 95 * Math.exp(-0.03353 * pmv ** 4 - 0.2179 * pmv ** 2);
  return { pmv, ppd };
}

export const ACTIVITIES = [ // ASR A3.5 Tablo 1: en düşük hava sıcaklığı
  ["otur_hafif", "Oturarak · hafif iş", 20], ["otur_orta", "Oturarak · orta iş", 19],
  ["ayak_hafif", "Ayakta / yürüyerek · hafif iş", 19], ["ayak_orta", "Ayakta / yürüyerek · orta iş", 17],
  ["ayak_agir", "Ayakta / yürüyerek · ağır iş", 12],
];
export const MET = [[1.0, "Oturarak, dinlenme (1,0 met)"], [1.2, "Oturarak ofis işi (1,2 met)"], [1.6, "Ayakta hafif iş (1,6 met)"], [2.0, "Ayakta orta iş (2,0 met)"], [3.0, "Ağır iş (3,0 met)"]];
export const CLO = [[0.5, "Yazlık (0,5 clo)"], [0.7, "Hafif mevsimlik (0,7 clo)"], [1.0, "Kışlık / takım elbise (1,0 clo)"], [1.3, "Kalın kışlık (1,3 clo)"]];

export function evalThermal({ ta, tr, rh, vel, met, clo, activity }) {
  const { pmv, ppd } = pmvPpd(ta, tr, vel, rh, met, clo);
  const a = Math.abs(pmv);
  const cat = a <= 0.2 ? "A" : a <= 0.5 ? "B" : a <= 0.7 ? "C" : "C dışı";
  const lp = a <= 0.5 ? 0 : a <= 0.7 ? 1 : 2;
  const feel = pmv <= -2.5 ? "soğuk" : pmv <= -1.5 ? "serin" : pmv <= -0.5 ? "hafif serin" : pmv < 0.5 ? "nötr" : pmv < 1.5 ? "hafif ılık" : pmv < 2.5 ? "ılık" : "sıcak";
  const rows = [
    { k: "PMV (öngörülen ortalama oy)", m: `${pmv.toFixed(2)} · ${feel}`, lim: "B: −0,5…+0,5 · C: −0,7…+0,7", lv: lp, txt: `ISO 7730 kategori ${cat}`, src: "MANUEL", ref: "TS EN ISO 7730" },
    { k: "PPD (memnun olmayan oranı)", m: `%${ppd.toFixed(1)}`, lim: "B: < %10 · C: < %15", lv: ppd < 10 ? 0 : ppd < 15 ? 1 : 2, txt: "", src: "MANUEL", ref: "TS EN ISO 7730" },
  ];
  const A = ACTIVITIES.find(x => x[0] === activity) ?? ACTIVITIES[0];
  const lmin = ta < A[2] ? 2 : 0;
  rows.push({ k: "En düşük hava sıcaklığı", m: `${f1(ta)} °C · ${A[1].toLowerCase()}`, lim: `≥ ${A[2]} °C`, lv: lmin, txt: lmin ? "Faaliyet için en düşük sıcaklığın altında" : "Uygun", src: "MANUEL", ref: "ASR A3.5" });
  const lmax = ta <= 26 ? 0 : ta <= 30 ? 1 : 2;
  rows.push({ k: "Yüksek sıcaklık", m: `${f1(ta)} °C`, lim: "≤ 26 · 30 · 35 °C", lv: lmax,
    txt: ta <= 26 ? "Uygun" : ta <= 30 ? "26 °C üstü: önlem alınmalı (güneş koruma, havalandırma, giyim esnekliği)" : ta <= 35 ? "30 °C üstü: etkili önlemler gerekli" : "35 °C üstü: teknik/organizasyonel önlem olmadan çalışma alanı olarak uygun değil",
    src: "MANUEL", ref: "ASR A3.5" });
  const level = Math.max(...rows.map(r => r.lv));
  return { score: pmv.toFixed(2), unit: "PMV", level, label: `${lvTxt[level]} · PPD %${ppd.toFixed(0)} · kategori ${cat}`, action: "", rows, pmv, ppd };
}

// ---------------------------------------------------------------------
// HAVA KALİTESİ
// ---------------------------------------------------------------------
export function rhMax(ta) { // ASR A3.6 Tablo 1 — sıcaklığa göre en yüksek bağıl nem
  return ta <= 20 ? 80 : ta <= 22 ? 70 : ta <= 24 ? 62 : 55;
}
export function evalAir({ co2, rh, ta }) {
  const rows = [];
  if (co2 > 0) {
    const l = co2 < 1000 ? 0 : co2 <= 2000 ? 1 : 2;
    rows.push({ k: "CO₂ konsantrasyonu", m: `${Math.round(co2)} ppm`, lim: "< 1000 · ≤ 2000 ppm", lv: l,
      txt: l === 0 ? "İyi hava kalitesi" : l === 1 ? "Havalandırma artırılmalı (pencere açma planı, mekanik havalandırma kontrolü)" : "Yetersiz havalandırma: ek önlemler gerekli", src: "MANUEL", ref: "ASR A3.6" });
  } else rows.push({ k: "CO₂ konsantrasyonu", m: "ölçülmedi", lim: "< 1000 ppm", lv: null, txt: "CO₂ ölçer ile solunum yüksekliğinde ölçüp girin", src: "MANUEL", ref: "ASR A3.6" });
  const mx = rhMax(ta);
  const lh = rh > mx ? 2 : rh < 30 ? 1 : 0;
  rows.push({ k: "Bağıl nem", m: `%${Math.round(rh)} · ${f1(ta)} °C`, lim: `≥ %30 (YORUM) · ≤ %${mx}`, lv: lh,
    txt: lh === 2 ? `${f1(ta)} °C için en yüksek nemin (%${mx}) üstünde: bunaltıcı` : lh === 1 ? "Kuru hava: göz ve mukoza tahrişi, ekran işinde göz kuruluğu" : "Uygun", src: "MANUEL", ref: lh === 1 ? "YORUM" : "ASR A3.6" });
  const lvs = rows.map(r => r.lv).filter(x => x != null);
  const level = Math.max(...lvs);
  return { score: co2 > 0 ? Math.round(co2) : "--", unit: "ppm CO₂", level, label: lvTxt[level], action: "", rows };
}
