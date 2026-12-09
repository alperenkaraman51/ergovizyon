// =====================================================================
// risk.js — İki makaledeki ergonomik risk yöntemlerinin tabloları ve
// kamera ölçümlerinden risk hesabı.
//
//  [A] Aydın, S. (2021). NIOSH ve REBA yöntemleri kullanılarak ergonomik
//      risk analizi vaka çalışması. BAUN Fen Bil. Enst. Derg. 23(2), 414–433.
//  [B] Kurteş, C. Y. & Aydın, S. (2024). Bir yemekhane işletmesinin
//      ergonomik çalışma koşulları açısından değerlendirilmesi.
//      Ergonomi 7(3), 273–290.
//
// Tablolar makalelerde basıldığı gibi aktarılmıştır (makaleler arasındaki
// farklar dahil). "YORUM" etiketli eşikler makalede sayısal verilmediği için
// tarafımızdan seçilmiştir.
// =====================================================================

export const SOURCES = {
  A: { short: "Aydın (2021)",
       full: "Aydın, S. (2021). NIOSH ve REBA yöntemleri kullanılarak ergonomik risk analizi vaka çalışması. BAUN Fen Bilimleri Enstitüsü Dergisi, 23(2), 414–433. doi:10.25092/baunfbed.887802" },
  B: { short: "Kurteş & Aydın (2024)",
       full: "Kurteş, C. Y. & Aydın, S. (2024). Bir yemekhane işletmesinin ergonomik çalışma koşulları açısından değerlendirilmesi. Ergonomi, 7(3), 273–290. doi:10.33439/ergonomi.1485943" },
};

// MediaPipe nokta indeksleri
const NOSE = 0, L_EAR = 7, R_EAR = 8, L_SH = 11, R_SH = 12, L_EL = 13, R_EL = 14, L_WR = 15, R_WR = 16,
      L_PK = 17, R_PK = 18, L_IX = 19, R_IX = 20, L_HIP = 23, R_HIP = 24, L_KN = 25, R_KN = 26,
      L_AN = 27, R_AN = 28, L_HE = 29, R_HE = 30, L_FI = 31, R_FI = 32;

const deg = r => r * 180 / Math.PI;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------------
// 3B vektör yardımcıları (MediaPipe dünya koordinatları: metre, y aşağı)
// ---------------------------------------------------------------------
const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  mid: (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
  horiz: a => [a[0], 0, a[2]],
};
V.norm = a => { const l = V.len(a) || 1; return V.mul(a, 1 / l); };
V.ang = (a, b) => deg(Math.acos(clamp(V.dot(V.norm(a), V.norm(b)), -1, 1)));
V.ortho = (a, n) => V.norm(V.sub(a, V.mul(n, V.dot(a, n))));
const UP = [0, -1, 0];

// =====================================================================
// 1) Kameradan vücut açıları (3B)
// =====================================================================
export function computeBody(w, vis, neutral) {
  const ok = (...ids) => ids.every(i => vis[i] > 0.5);
  if (!ok(L_SH, R_SH)) return null;
  const out = { arm: { l: {}, r: {} }, knee: {} };
  const shMid = V.mid(w[L_SH], w[R_SH]);
  const hipsOk = ok(L_HIP, R_HIP);
  const hipMid = V.mid(w[L_HIP], w[R_HIP]);

  // kişinin sağ yönü ve öne bakış yönü
  const Rn = V.norm(V.horiz(hipsOk ? V.sub(w[R_HIP], w[L_HIP]) : V.sub(w[R_SH], w[L_SH])));
  let F = V.norm(V.cross(UP, Rn));
  const earPt = ok(L_EAR, R_EAR) ? V.mid(w[L_EAR], w[R_EAR]) : ok(L_EAR) ? w[L_EAR] : ok(R_EAR) ? w[R_EAR] : null;
  if (earPt && ok(NOSE) && V.dot(V.horiz(V.sub(w[NOSE], earPt)), F) < 0) F = V.mul(F, -1);

  // gövde
  let T = UP;
  if (hipsOk) {
    T = V.norm(V.sub(shMid, hipMid));
    out.trunkFlexRaw = deg(Math.atan2(V.dot(T, F), V.dot(T, UP)));
    out.trunkFlex = out.trunkFlexRaw - (neutral?.trunk ?? 0);
    out.trunkLat = Math.abs(deg(Math.atan2(V.dot(T, Rn), V.dot(T, UP))));
    const a = V.ang(V.horiz(V.sub(w[R_SH], w[L_SH])), V.horiz(V.sub(w[R_HIP], w[L_HIP])));
    out.trunkTwist = Math.min(a, 180 - a);
  }
  const trunkFlex0 = out.trunkFlexRaw ?? 0;

  // boyun (gövdeye göre)
  if (earPt) {
    const N = V.sub(earPt, shMid);
    out.neckFlexRaw = deg(Math.atan2(V.dot(N, F), V.dot(N, UP))) - trunkFlex0;
    out.neckFlex = out.neckFlexRaw - (neutral?.neck ?? 0);
    const tLat = deg(Math.atan2(V.dot(T, Rn), V.dot(T, UP)));
    out.neckLat = Math.abs(deg(Math.atan2(V.dot(N, Rn), V.dot(N, UP))) - tLat);
  }

  // kollar (gövde eksenine göre)
  const D = V.mul(T, -1), Ft = V.ortho(F, D), Rt = V.ortho(Rn, D);
  for (const [s, SH, EL, WR, IX, PK, sign] of [["l", L_SH, L_EL, L_WR, L_IX, L_PK, -1], ["r", R_SH, R_EL, R_WR, R_IX, R_PK, 1]]) {
    if (!ok(SH, EL)) continue;
    const a = out.arm[s];
    const A = V.norm(V.sub(w[EL], w[SH]));
    const fd = V.dot(A, Ft), dd = V.dot(A, D);
    a.flex = Math.hypot(fd, dd) > 0.35 ? deg(Math.atan2(fd, dd)) : 0;   // + öne (fleksiyon), − geriye (ekstansiyon)
    const lat = V.dot(A, Rt) * sign;
    a.abd = lat > 0 ? deg(Math.asin(Math.min(1, lat))) : 0;           // yana açılma
    a.cross = lat < -0.25;                                             // orta hattı geçiyor
    if (ok(WR)) {
      a.elbowFlex = 180 - V.ang(V.sub(w[SH], w[EL]), V.sub(w[WR], w[EL]));
      if (ok(IX, PK)) {
        const f = V.norm(V.sub(w[WR], w[EL]));
        const h = V.norm(V.sub(V.mid(w[IX], w[PK]), w[WR]));
        const total = V.ang(f, h);
        const l = V.ortho(V.sub(w[IX], w[PK]), f);
        const dev = Math.abs(deg(Math.atan2(V.dot(h, l), V.dot(h, f))));
        a.wristDev = Math.min(dev, total);
        a.wristFlex = Math.sqrt(Math.max(0, total * total - a.wristDev * a.wristDev));
      }
    }
  }

  // dizler
  for (const [s, H, K, An] of [["l", L_HIP, L_KN, L_AN], ["r", R_HIP, R_KN, R_AN]])
    if (ok(H, K, An)) out.knee[s] = 180 - V.ang(V.sub(w[H], w[K]), V.sub(w[An], w[K]));

  // NIOSH geometrisi: ayaklar ve eller görünüyorsa H, V, A (cm / derece)
  const feet = [L_AN, R_AN, L_HE, R_HE, L_FI, R_FI].filter(i => vis[i] > 0.5);
  const wr = [L_WR, R_WR].filter(i => vis[i] > 0.5);
  if (ok(L_AN, R_AN) && feet.length >= 4 && wr.length) {
    const floorY = Math.max(...feet.map(i => w[i][1]));
    const hands = wr.length === 2 ? V.mid(w[L_WR], w[R_WR]) : w[wr[0]];
    const ank = V.mid(w[L_AN], w[R_AN]);
    const hv = V.horiz(V.sub(hands, ank));
    out.nioshV = Math.max(0, (floorY - hands[1]) * 100);
    out.nioshH = V.len(hv) * 100;
    let Ff = V.norm(V.cross(UP, V.horiz(V.sub(w[R_AN], w[L_AN]))));
    if (V.dot(Ff, F) < 0) Ff = V.mul(Ff, -1);
    out.nioshA = out.nioshH > 8 ? V.ang(Ff, hv) : 0;
  }
  return out;
}

// =====================================================================
// 2) REBA — iki makalenin tabloları ayrı ayrı
// =====================================================================
// Tablo A: [gövde 1-5][boyun 1-3][bacak 1-4]
const REBA_TA_A2021 = [   // [A] Ek-3 "A grubu puan tablosu"
  [[1, 2, 3, 4], [1, 2, 3, 4], [3, 3, 5, 6]],
  [[2, 3, 4, 5], [3, 4, 5, 6], [4, 5, 6, 7]],
  [[2, 4, 5, 6], [4, 5, 6, 7], [5, 6, 7, 8]],
  [[3, 5, 6, 7], [5, 6, 7, 8], [6, 7, 8, 9]],
  [[4, 6, 7, 8], [6, 7, 8, 9], [7, 8, 9, 9]],
];
const REBA_TA_B2024 = [   // [B] Tablo 1 "A Grubu Skoru Tablosu" (gövde 1 / boyun 2 / bacak 4 = 5)
  [[1, 2, 3, 4], [1, 2, 3, 5], [3, 3, 5, 6]],
  ...REBA_TA_A2021.slice(1),
];
// Tablo B: [üst kol 1-6][alt kol 1-2][bilek 1-3]
const REBA_TB_A2021 = [   // [A] Ek-3 "B grubu puan tablosu"
  [[1, 2, 2], [1, 2, 3]],
  [[1, 2, 3], [2, 3, 4]],
  [[3, 4, 5], [4, 5, 6]],
  [[4, 5, 5], [4, 5, 5]],
  [[6, 7, 8], [7, 8, 8]],
  [[6, 7, 8], [8, 9, 9]],
];
const REBA_TB_B2024 = [   // [B] Tablo 2 "B Grubu Skoru Tablosu"
  [[1, 2, 2], [1, 2, 3]],
  [[1, 2, 3], [2, 3, 4]],
  [[3, 4, 5], [4, 5, 5]],
  [[4, 5, 5], [5, 6, 7]],
  [[6, 7, 8], [7, 8, 8]],
  [[7, 8, 8], [8, 9, 9]],
];
// Tablo C: aynı sayı matrisi. [B] Tablo 3'te satır = A skoru, sütun = B skoru;
// [A] Ek-4'te satır = "B Puanı", sütun = "A Puanı" olarak etiketlenmiş.
const REBA_TC = [
  [1, 1, 1, 2, 3, 3, 4, 5, 6, 7, 7, 7],
  [1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 7, 8],
  [2, 3, 3, 3, 4, 5, 6, 7, 7, 8, 8, 8],
  [3, 4, 4, 4, 5, 6, 7, 8, 8, 9, 9, 9],
  [4, 4, 4, 5, 6, 7, 8, 8, 9, 9, 9, 9],
  [6, 6, 6, 7, 8, 8, 9, 9, 10, 10, 10, 10],
  [7, 7, 7, 8, 9, 9, 9, 10, 10, 11, 11, 11],
  [8, 8, 8, 9, 10, 10, 10, 10, 10, 11, 11, 11],
  [9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12, 12],
  [10, 10, 10, 11, 11, 11, 11, 12, 12, 12, 12, 12],
  [11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 12],
  [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12],
];

export const REBA_SETS = {
  B2024: { src: "B", TA: REBA_TA_B2024, TB: REBA_TB_B2024, C: (a, b) => REBA_TC[a - 1][b - 1],
           ref: { a: "Şekil 1", b: "Şekil 2", ta: "Tablo 1", tb: "Tablo 2", tc: "Tablo 3", risk: "Tablo 4" } },
  A2021: { src: "A", TA: REBA_TA_A2021, TB: REBA_TB_A2021, C: (a, b) => REBA_TC[b - 1][a - 1],
           ref: { a: "Ek-1", b: "Ek-2", ta: "Ek-3", tb: "Ek-3", tc: "Ek-4", risk: "Tablo 7" } },
};

const REBA_RISK = [ // [A] Tablo 7, [B] Tablo 4
  [1, 1, "İhmal edilebilir", "Gerekli değil", 0],
  [2, 3, "Düşük", "Gerekli olabilir", 0],
  [4, 7, "Orta", "Gerekli", 1],
  [8, 10, "Yüksek", "Kısa süre içinde gerekli", 2],
  [11, 15, "Çok yüksek", "Derhal gerekli", 2],
];

const rebaTrunk = f => { const a = Math.abs(f); if (a < 5) return 1; if (f >= 0) return a <= 20 ? 2 : a <= 60 ? 3 : 4; return a <= 20 ? 2 : 3; };
const rebaNeck = f => (f > 20 || f < -5) ? 2 : 1;
const rebaUpper = f => { if (f < -20) return 2; if (Math.abs(f) <= 20) return 1; if (f <= 45) return 2; if (f <= 90) return 3; return 4; };
const rebaLower = e => (e >= 60 && e <= 100) ? 1 : 2;
const rebaWrist = f => f <= 15 ? 1 : 2;

const pick = (cam, fb) => cam != null ? { v: cam, src: "KAMERA" } : { v: fb, src: "MANUEL" };
const fa = v => `${Math.round(v)}°`;
const flexTxt = v => v < -5 ? `${fa(-v)} ekstansiyon` : `${fa(v)} fleksiyon`;
const maxDef = (...xs) => { const d = xs.filter(x => x != null); return d.length ? Math.max(...d) : null; };

function commonPosture(body, inp) {
  const tr = pick(body?.trunkFlex, inp.fbTrunk);
  const trSideCam = body ? ((body.trunkLat ?? 0) > 10 || (body.trunkTwist ?? 0) > 20) : false;
  const nk = pick(body?.neckFlex, inp.fbNeck);
  const nkSideCam = body ? (body.neckLat ?? 0) > 10 : false;
  return { tr, trSide: trSideCam || inp.trunkTwist, trSideCam, nk, nkSide: nkSideCam || inp.neckTwist, nkSideCam };
}

function armInputs(body, inp, s) {
  const a = body?.arm?.[s] ?? {};
  return {
    ua: pick(a.flex, inp.fbUpperArm), abd: a.abd ?? 0, cross: !!a.cross,
    el: pick(a.elbowFlex, inp.fbElbow), wr: pick(a.wristFlex, inp.fbWrist), dev: a.wristDev ?? 0,
    seen: a.flex != null,
  };
}

const sideName = { l: "Sol", r: "Sağ" };

export function reba(body, inp, ctx, setKey) {
  const S = REBA_SETS[setKey], R = S.ref, rows = [];
  const P = commonPosture(body, inp);
  // --- Grup A ---
  const trunk = clamp(rebaTrunk(P.tr.v) + (P.trSide ? 1 : 0), 1, 5);
  rows.push({ k: "Gövde", m: flexTxt(P.tr.v), s: trunk, mod: P.trSide ? "+1 yana eğilme/dönme" : "", src: P.tr.src, ref: R.a });
  const neck = clamp(rebaNeck(P.nk.v) + (P.nkSide ? 1 : 0), 1, 3);
  rows.push({ k: "Boyun", m: flexTxt(P.nk.v), s: neck, mod: P.nkSide ? "+1 yana eğilme/dönme" : "", src: P.nk.src, ref: R.a });
  let legs = inp.legs === "ayakta1" ? 2 : 1, legMod = "";
  if (inp.legs !== "otur") {
    const k = maxDef(body?.knee?.l, body?.knee?.r);
    if (k == null) legMod = "diz görünmüyor (+0)";
    else if (k > 60) { legs += 2; legMod = `+2 diz ${fa(k)}`; }
    else if (k >= 30) { legs += 1; legMod = `+1 diz ${fa(k)}`; }
  }
  legs = clamp(legs, 1, 4);
  rows.push({ k: "Bacaklar", m: { otur: "oturuyor", ayakta2: "ayakta, iki bacak", ayakta1: "tek bacak / dengesiz" }[inp.legs], s: legs, mod: legMod, src: "MANUEL", ref: R.a });
  const tA = S.TA[trunk - 1][neck - 1][legs - 1];
  let load = inp.loadKg < 5 ? 0 : inp.loadKg <= 10 ? 1 : 2;
  if (inp.shock) load += 1;
  const A = tA + load;
  rows.push({ k: "Tablo A", m: `gövde ${trunk} · boyun ${neck} · bacak ${legs}`, s: tA, src: "TABLO", ref: R.ta });
  rows.push({ k: "Yük/kuvvet", m: `${inp.loadKg} kg${inp.shock ? " + şok" : ""}`, s: load, src: "MANUEL", ref: R.ta === "Ek-3" ? "Ek-3" : "Bölüm 3.1" });
  rows.push({ k: "A puanı", m: "", s: A, src: "", ref: "", sum: true });

  // --- Grup B (her iki kol, kötü taraf seçilir) ---
  const static_ = ctx.static;
  const act = (static_ ? 1 : 0) + (inp.repetitive ? 1 : 0) + (inp.rapid ? 1 : 0);
  const per = ["l", "r"].map(s => {
    const a = armInputs(body, inp, s);
    const abdAdd = a.abd > 20 || inp.armRotated;
    const upper = clamp(rebaUpper(a.ua.v) + (abdAdd ? 1 : 0) + (inp.shoulderRaised ? 1 : 0) - (inp.armSupported ? 1 : 0), 1, 6);
    const lower = rebaLower(a.el.v);
    const wrist = clamp(rebaWrist(a.wr.v) + ((a.dev > 15 || inp.wristTwist) ? 1 : 0), 1, 3);
    const tB = S.TB[upper - 1][lower - 1][wrist - 1];
    const B = tB + inp.coupling;
    const C = S.C(clamp(A, 1, 12), clamp(B, 1, 12));
    return { s, a, abdAdd, upper, lower, wrist, tB, B, C, final: clamp(C + act, 1, 15) };
  });
  const w = per[0].final >= per[1].final ? per[0] : per[1];
  const sn = sideName[w.s];
  const mods = [w.abdAdd ? `+1 ${w.a.abd > 20 ? `abdüksiyon ${fa(w.a.abd)}` : "dönmüş"}` : "", inp.shoulderRaised ? "+1 omuz yüksek" : "", inp.armSupported ? "−1 destek" : ""].filter(Boolean).join(", ");
  rows.push({ k: `${sn} üst kol`, m: flexTxt(w.a.ua.v), s: w.upper, mod: mods, src: w.a.ua.src, ref: R.b });
  rows.push({ k: `${sn} alt kol`, m: `${fa(w.a.el.v)} fleksiyon`, s: w.lower, src: w.a.el.src, ref: R.b });
  rows.push({ k: `${sn} bilek`, m: `${fa(w.a.wr.v)} fleks./ekst.`, s: w.wrist, mod: (w.a.dev > 15 || inp.wristTwist) ? `+1 ${w.a.dev > 15 ? `sapma ${fa(w.a.dev)}` : "dönmüş"}` : "", src: w.a.wr.src, ref: R.b });
  rows.push({ k: "Tablo B", m: `üst ${w.upper} · alt ${w.lower} · bilek ${w.wrist}`, s: w.tB, src: "TABLO", ref: R.tb });
  rows.push({ k: "Kavrama", m: ["iyi", "uygun", "kötü", "uygun değil"][inp.coupling], s: inp.coupling, src: "MANUEL", ref: R.tb === "Ek-3" ? "Ek-3" : "Bölüm 3.1" });
  rows.push({ k: "B puanı", m: "", s: w.B, src: "", ref: "", sum: true });
  rows.push({ k: "C puanı", m: `A ${A} × B ${w.B}`, s: w.C, src: "TABLO", ref: R.tc });
  rows.push({ k: "Aktivite", m: [static_ ? "statik" : "", inp.repetitive ? "tekrar" : "", inp.rapid ? "hızlı değişim" : ""].filter(Boolean).join(", ") || "yok", s: act, src: ctx.staticSrc, ref: R.tc });

  const lv = REBA_RISK.find(r => w.final >= r[0] && w.final <= r[1]);
  return { score: w.final, level: lv[4], label: `${lv[2]} risk`, action: `Önlem: ${lv[3]}`, rows,
           sides: Object.fromEntries(per.map(p => [p.s, p.final])), src: S.src, riskRef: R.risk };
}

// =====================================================================
// 3) RULA — [B] Tablo 5, 6, 7, 8
// =====================================================================
const RULA_TA = [ // [üst kol 1-6][alt kol 1-3][(bilek-1)*2 + (bükülme-1)]
  [[1, 2, 2, 2, 2, 3, 3, 3], [2, 2, 2, 2, 3, 3, 3, 3], [2, 3, 3, 3, 3, 3, 4, 4]],
  [[2, 3, 3, 3, 3, 4, 4, 4], [3, 3, 3, 3, 3, 4, 4, 4], [3, 4, 4, 4, 4, 4, 5, 5]],
  [[3, 3, 4, 4, 4, 4, 5, 5], [3, 4, 4, 4, 4, 4, 5, 5], [4, 4, 4, 4, 4, 5, 5, 5]],
  [[4, 4, 4, 4, 4, 5, 5, 5], [4, 4, 4, 4, 4, 5, 5, 5], [4, 4, 4, 5, 5, 5, 6, 6]],
  [[5, 5, 5, 5, 5, 6, 6, 7], [5, 6, 6, 6, 6, 7, 7, 7], [6, 6, 6, 7, 7, 7, 7, 8]],
  [[7, 7, 7, 7, 7, 8, 8, 9], [8, 8, 8, 8, 8, 9, 9, 9], [9, 9, 9, 9, 9, 9, 9, 9]],
];
const RULA_TB = [ // [boyun 1-6][(gövde-1)*2 + (bacak-1)]
  [1, 3, 2, 3, 3, 4, 5, 5, 6, 6, 7, 7],
  [2, 3, 2, 3, 4, 5, 5, 5, 6, 7, 7, 7],
  [3, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 7],
  [5, 5, 5, 6, 6, 7, 7, 7, 7, 7, 8, 8],
  [7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8, 8],
  [8, 8, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9],
];
const RULA_TC = [ // [A 1-8+][B 1-7+]
  [1, 2, 3, 3, 4, 5, 5], [2, 2, 3, 4, 4, 5, 5], [3, 3, 3, 4, 4, 5, 6], [3, 3, 3, 4, 5, 6, 6],
  [4, 4, 4, 5, 6, 7, 7], [4, 4, 5, 6, 6, 7, 7], [5, 5, 6, 6, 7, 7, 7], [5, 5, 6, 7, 7, 7, 7],
];
const RULA_RISK = [ // [B] Tablo 8
  [1, 2, "Kabul edilebilir duruş", 0], [3, 4, "Değişiklik gerekebilir", 1],
  [5, 6, "Kısa zamanda değişiklik", 2], [7, 7, "Hemen değişiklik", 2],
];
const rulaUpper = f => { if (f < -20) return 2; if (Math.abs(f) <= 20) return 1; if (f <= 45) return 2; if (f <= 90) return 3; return 4; };
const rulaLower = e => (e >= 60 && e <= 100) ? 1 : 2;
const rulaWrist = f => f < 5 ? 1 : f <= 15 ? 2 : 3;          // <5° "aynı doğrultuda" (YORUM)
const rulaNeck = f => f < -5 ? 4 : f <= 10 ? 1 : f <= 20 ? 2 : 3;
const rulaTrunk = f => { const a = Math.abs(f); return a < 5 ? 1 : a <= 20 ? 2 : a <= 60 ? 3 : 4; };

export function rula(body, inp, ctx) {
  const rows = [], P = commonPosture(body, inp);
  const muscle = (ctx.static || inp.repetitive) ? 1 : 0;
  const force = inp.loadKg < 2 ? 0 : inp.loadKg <= 10 ? 2 : 3;
  const per = ["l", "r"].map(s => {
    const a = armInputs(body, inp, s);
    const upAdd = a.abd > 20 || inp.shoulderRaised;
    const upper = clamp(rulaUpper(a.ua.v) + (upAdd ? 1 : 0) - (inp.armSupported ? 1 : 0), 1, 6);
    const crossAdd = a.cross || inp.acrossMidline;
    const lower = clamp(rulaLower(a.el.v) + (crossAdd ? 1 : 0), 1, 3);
    const devAdd = a.dev > 15;
    const wrist = clamp(rulaWrist(a.wr.v) + (devAdd ? 1 : 0), 1, 4);
    const twist = inp.wristTwist ? 2 : 1;
    const tA = RULA_TA[upper - 1][lower - 1][(wrist - 1) * 2 + (twist - 1)];
    return { s, a, upAdd, crossAdd, devAdd, upper, lower, wrist, twist, tA, A: tA + muscle + force };
  });
  const neck = clamp(rulaNeck(P.nk.v) + (P.nkSide ? 1 : 0), 1, 6);
  const trunk = clamp(rulaTrunk(P.tr.v) + (P.trSide ? 1 : 0), 1, 6);
  const legs = inp.rulaLegs ? 1 : 2;
  const tB = RULA_TB[neck - 1][(trunk - 1) * 2 + (legs - 1)];
  const B = tB + muscle + force;
  for (const p of per) p.final = RULA_TC[clamp(p.A, 1, 8) - 1][clamp(B, 1, 7) - 1];
  const w = per[0].final >= per[1].final ? per[0] : per[1], sn = sideName[w.s];

  rows.push({ k: `${sn} üst kol`, m: flexTxt(w.a.ua.v), s: w.upper, mod: [w.upAdd ? `+1 ${w.a.abd > 20 ? `yana açık ${fa(w.a.abd)}` : "omuz kalkık"}` : "", inp.armSupported ? "−1 destek" : ""].filter(Boolean).join(", "), src: w.a.ua.src, ref: "Bölüm 3.2" });
  rows.push({ k: `${sn} alt kol`, m: `${fa(w.a.el.v)} fleksiyon`, s: w.lower, mod: w.crossAdd ? "+1 orta hat / yana" : "", src: w.a.el.src, ref: "Bölüm 3.2" });
  rows.push({ k: `${sn} bilek`, m: `${fa(w.a.wr.v)} fleks./ekst.`, s: w.wrist, mod: w.devAdd ? `+1 yana sapma ${fa(w.a.dev)}` : "", src: w.a.wr.src, ref: "Bölüm 3.2" });
  rows.push({ k: "Bilek bükülmesi", m: inp.wristTwist ? ">15° dönmüş" : "yok / <15°", s: w.twist, src: "MANUEL", ref: "Bölüm 3.2" });
  rows.push({ k: "Tablo A", m: `üst ${w.upper} · alt ${w.lower} · bilek ${w.wrist} · bük. ${w.twist}`, s: w.tA, src: "TABLO", ref: "Tablo 5" });
  rows.push({ k: "Kas + kuvvet", m: `${muscle ? "statik/tekrar +1" : "—"} · ${inp.loadKg} kg → ${force}`, s: muscle + force, src: ctx.staticSrc, ref: "Bölüm 3.2" });
  rows.push({ k: "A puanı", m: "", s: w.A, sum: true });
  rows.push({ k: "Boyun", m: flexTxt(P.nk.v), s: neck, mod: P.nkSide ? "+1 dönme/eğilme" : "", src: P.nk.src, ref: "Bölüm 3.2" });
  rows.push({ k: "Gövde", m: flexTxt(P.tr.v), s: trunk, mod: P.trSide ? "+1 dönme/eğilme" : "", src: P.tr.src, ref: "Bölüm 3.2" });
  rows.push({ k: "Bacak", m: inp.rulaLegs ? "destekli" : "desteksiz", s: legs, src: "MANUEL", ref: "Bölüm 3.2" });
  rows.push({ k: "Tablo B", m: `boyun ${neck} · gövde ${trunk} · bacak ${legs}`, s: tB, src: "TABLO", ref: "Tablo 6" });
  rows.push({ k: "Kas + kuvvet", m: "", s: muscle + force, src: ctx.staticSrc, ref: "Bölüm 3.2" });
  rows.push({ k: "B puanı", m: "", s: B, sum: true });
  rows.push({ k: "RULA skoru", m: `A ${w.A} × B ${B}`, s: w.final, src: "TABLO", ref: "Tablo 7" });

  const lv = RULA_RISK.find(r => w.final >= r[0] && w.final <= r[1]);
  return { score: w.final, level: lv[3], label: lv[2], action: "", rows, sides: Object.fromEntries(per.map(p => [p.s, p.final])), src: "B", riskRef: "Tablo 8" };
}

// =====================================================================
// 4) NIOSH — [A] Tablo 1-6, [B] Tablo 9-14 (iki makalede aynı)
// =====================================================================
export const FM_ROWS = [ // dakikada kaldırma, [<1 sa], [1-2 sa], [2-8 sa] her biri [V<75, V≥75]
  ["<0,2", 0.2, [1, 1], [0.95, 0.95], [0.85, 0.85]],
  ["0,5", 0.5, [0.97, 0.94], [0.92, 0.92], [0.81, 0.81]],
  ["1", 1, [0.94, 0.94], [0.88, 0.88], [0.75, 0.75]],
  ["2", 2, [0.91, 0.91], [0.84, 0.84], [0.65, 0.65]],
  ["3", 3, [0.88, 0.88], [0.79, 0.79], [0.55, 0.55]],
  ["4", 4, [0.84, 0.84], [0.72, 0.72], [0.45, 0.45]],
  ["5", 5, [0.80, 0.80], [0.60, 0.60], [0.35, 0.35]],
  ["8", 8, [0.60, 0.60], [0.35, 0.35], [0.18, 0.18]],
  ["9", 9, [0.52, 0.52], [0.30, 0.30], [0.00, 0.15]],
  ["10", 10, [0.45, 0.45], [0.26, 0.26], [0.00, 0.13]],
];
const CM_TABLE = { iyi: [1, 1], orta: [0.95, 1], kotu: [0.90, 0.90] };
const r2 = v => (Math.round(v * 100) / 100).toFixed(2);

export function niosh(body, inp, ctx) {
  const cam = inp.nUseCamera && body?.nioshV != null;
  const H = cam ? body.nioshH : inp.nH, Vv = cam ? body.nioshV : inp.nV, A = cam ? body.nioshA : inp.nA;
  const Dsrc = inp.nDauto && ctx.Dauto != null ? "KAMERA" : "MANUEL";
  const D = Dsrc === "KAMERA" ? ctx.Dauto : inp.nD;
  const src = cam ? "KAMERA" : "MANUEL";
  // makalelerdeki örnek hesaplar çarpanları 2 haneye keserek kullanır (seçenek)
  const tr = x => inp.nTrunc ? Math.floor(x * 100 + 1e-9) / 100 : x;
  const HM = tr(H <= 25 ? 1 : H <= 63 ? 25 / H : 0);
  const VM = tr(Vv <= 175 ? 1 - 0.003 * Math.abs(Vv - 75) : 0);
  const DM = tr(D <= 25 ? 1 : D <= 175 ? 0.82 + 4.5 / D : 0);
  const AM = tr(A <= 135 ? 1 - 0.0032 * A : 0);
  const vc = Vv < 75 ? 0 : 1;
  const di = { "1": 2, "2": 3, "8": 4 }[inp.nDur];
  const row = inp.nFreq > 10 ? null : FM_ROWS.find(r => inp.nFreq <= r[1]);
  const FM = row ? row[di][vc] : 0;
  const CM = CM_TABLE[inp.nCoupling][vc];
  const RWL = 23 * HM * VM * DM * AM * FM * CM;
  const LI = RWL > 0 ? inp.nWeight / RWL : Infinity;
  const level = LI <= 1 ? 0 : LI <= 3 ? 1 : 2;
  const label = LI <= 1 ? "Kabul edilebilir (Kİ ≤ 1)" : LI <= 3 ? "Tehlikeli — iyileştirme gerekli (1 < Kİ ≤ 3)" : "Çok tehlikeli — acil iyileştirme (Kİ > 3)";
  const durTxt = { "1": "≤ 1 saat", "2": "1–2 saat", "8": "2–8 saat" }[inp.nDur];
  const rows = [
    { k: "LC yük sabiti", m: "23 kg", s: "23", src: "SABİT", ref: "Denk. (1)" },
    { k: "HM yatay", m: `H = ${Math.round(H)} cm`, s: r2(HM), src, ref: "A:T1 · B:T10" },
    { k: "VM dikey", m: `V = ${Math.round(Vv)} cm`, s: r2(VM), src, ref: "A:T2 · B:T11" },
    { k: "DM mesafe", m: `D = ${Math.round(D)} cm`, s: r2(DM), src: Dsrc, ref: "A:T3 · B:T12" },
    { k: "AM asimetri", m: `A = ${Math.round(A)}°`, s: r2(AM), src, ref: "A:T4 · B:T13" },
    { k: "FM tekrarlama", m: row ? `${inp.nFreq}/dk → satır ${row[0]} · ${durTxt}` : `${inp.nFreq}/dk tablo dışı`, s: r2(FM), src: "MANUEL", ref: "A:T5 · B:T14" },
    { k: "CM tutma", m: `${{ iyi: "iyi", orta: "orta", kotu: "kötü" }[inp.nCoupling]} · V ${vc ? "≥" : "<"} 75`, s: r2(CM), src: "MANUEL", ref: "A:T6 · B:T9" },
    { k: "RWL", m: "LC·HM·VM·DM·AM·FM·CM", s: `${RWL.toFixed(2)} kg`, sum: true, ref: "Denk. (1)" },
    { k: "Kaldırılan yük", m: "", s: `${inp.nWeight} kg`, src: "MANUEL", ref: "" },
    { k: "Kaldırma indeksi", m: "yük / RWL", s: isFinite(LI) ? LI.toFixed(2) : "∞", sum: true, ref: "Denk. (2)" },
  ];
  return { score: isFinite(LI) ? LI.toFixed(2) : "∞", level, label, action: `RWL ${RWL.toFixed(1)} kg`, rows, src: "AB", cam, riskRef: "A: s.420 · B: Bölüm 3.3" };
}

// =====================================================================
// 5) BAuA LMM-SZ (itme-çekme) — [B] Tablo 15-18, Şekil 3-4
// =====================================================================
export const BAUA_TIME = [ // Tablo 15
  ["k0", "Kısa mesafe (<5 m) · <10 iş/gün", 1], ["k1", "Kısa mesafe · 10–40 iş/gün", 2],
  ["k2", "Kısa mesafe · 40–200 iş/gün", 4], ["k3", "Kısa mesafe · 200–500 iş/gün", 6],
  ["k4", "Kısa mesafe · 500–1000 iş/gün", 8], ["k5", "Kısa mesafe · >1000 iş/gün", 10],
  ["u0", "Uzun mesafe (>5 m) · <300 m/gün", 1], ["u1", "Uzun mesafe · 300 m–1 km/gün", 2],
  ["u2", "Uzun mesafe · 1–4 km/gün", 4], ["u3", "Uzun mesafe · 4–8 km/gün", 6],
  ["u4", "Uzun mesafe · 8–10 km/gün", 8], ["u5", "Uzun mesafe · >16 km/gün", 10],
];
const AIDS = ["Yardımcı araçsız yuvarlanıyor", "El arabası", "Tekerlekli sehpa (yönlendirmesiz)", "Transpalet / kas gücüyle forklift", "Manipülatör"];
const ROLL = [ // Şekil 3 — yuvarlanarak hareket ettirilen kütle
  ["<50 kg", [0.5, 0.5, 0.5, 0.5, 0.5]], ["50–100 kg", [1, 1, 1, 1, 1]], ["100–200 kg", [1.5, 2, 2, 1.5, 2]],
  ["200–300 kg", [2, 4, 3, 2, 4]], ["300–400 kg", [3, null, 4, 3, null]], ["400–600 kg", [4, null, 5, 4, null]],
  ["600–1000 kg", [5, null, null, 5, null]],
];
const SLIDE = [["<10 kg", 1], ["10–25 kg", 2], ["25–50 kg", 4]]; // Şekil 3 — kaydırarak (>50 kg değer yok)
export const BAUA_AIDS = [
  ...AIDS.map((aid, ai) => ({ group: `Yuvarlanarak · ${aid}`,
    items: ROLL.filter(r => r[1][ai] != null).map((r, ri) => [`r${ai}_${ROLL.indexOf(r)}`, `${aid} · ${r[0]} → ${r[1][ai]}`]) })),
  { group: "Kaydırarak", items: SLIDE.map((s, i) => [`s${i}`, `Kaydırarak · ${s[0]} → ${s[1]}`]) },
];
function aidValue(key) {
  if (key[0] === "s") { const s = SLIDE[+key.slice(1)]; return { v: s[1], t: `Kaydırarak ${s[0]}` }; }
  const [ai, ri] = key.slice(1).split("_").map(Number);
  return { v: ROLL[ri][1][ai], t: `${AIDS[ai]} · ${ROLL[ri][0]}` };
}
const SPEED = { onemsiz_yavas: 1, onemsiz_hizli: 2, onemli_yavas: 2, onemli_hizli: 4 }; // Tablo 16
const COND = { 0: "İyi", 2: "Sınırlı", 4: "Zor", 8: "Çok zor" };                        // Tablo 17
const POSTURE_TXT = { 1: "Dik, dönme yok", 2: "Hafif dönmüş / hafif öne eğik", 4: "Fazla eğik, diz çökme, çömelme", 6: "Eğilme ve dönme birlikte" };

export function bauaPostureFromBody(body, inp) {
  // Şekil 4'ün açıya çevrilmesi (YORUM — makale sayısal eşik vermiyor):
  // eğilme ≥10° ve dönme ≥10° → 6 · eğilme >30° veya çömelme → 4 · eğilme/dönme ≥10° → 2 · diğer → 1
  if (body?.trunkFlex == null) return null;
  const flex = Math.max(0, body.trunkFlex), tw = Math.max(body.trunkTwist ?? 0, inp.trunkTwist ? 20 : 0);
  const squat = inp.legs !== "otur" && (maxDef(body.knee?.l, body.knee?.r) ?? 0) > 90;
  const p = (flex >= 10 && tw >= 10) ? 6 : (flex > 30 || squat) ? 4 : (flex >= 10 || tw >= 10) ? 2 : 1;
  return { p, m: `eğilme ${fa(flex)} · dönme ${fa(tw)}${squat ? " · çömelme" : ""}` };
}

export function baua(body, inp) {
  const time = BAUA_TIME.find(t => t[0] === inp.bTime);
  const aid = aidValue(inp.bAid);
  const speed = SPEED[inp.bSpeed];
  const auto = inp.bPosture === "auto" ? bauaPostureFromBody(body, inp) : null;
  const posture = auto ? auto.p : (inp.bPosture === "auto" ? +inp.bPostureFb : +inp.bPosture);
  const cond = +inp.bCond;
  const gender = inp.bGender === "k" ? 1.3 : 1;
  const sum = aid.v + speed + posture + cond;
  const score = Math.round(sum * time[2] * gender * 10) / 10;
  const L = score < 10 ? [1, "Düşük yük durumu — sağlık problemi olası değil", 0]
          : score < 25 ? [2, "Orta yük durumu — yeniden tasarım faydalı", 1]
          : score < 50 ? [3, "Fazla yük durumu — iş yeri yeniden tasarlanmalı", 2]
          : [4, "Çok fazla yük durumu — mutlaka yeniden tasarlanmalı", 2];
  const [sp, sh] = inp.bSpeed.split("_");
  const rows = [
    { k: "Yardımcı araç + kütle", m: aid.t, s: aid.v, src: "MANUEL", ref: "Şekil 3" },
    { k: "Hız / konum hassasiyeti", m: `${sh === "yavas" ? "yavaş" : "hızlı"} · ${sp === "onemli" ? "önemli" : "önemsiz"}`, s: speed, src: "MANUEL", ref: "Tablo 16" },
    { k: "Beden konumu", m: auto ? auto.m : POSTURE_TXT[posture], s: posture, src: auto ? "KAMERA" : "MANUEL", ref: "Şekil 4" },
    { k: "Uygulama koşulları", m: COND[cond], s: cond, src: "MANUEL", ref: "Tablo 17" },
    { k: "Toplam", m: "", s: sum, sum: true },
    { k: "× Zaman ağırlığı", m: time[1], s: time[2], src: "MANUEL", ref: "Tablo 15" },
    { k: "× Cinsiyet", m: inp.bGender === "k" ? "kadın" : "erkek", s: gender, src: "MANUEL", ref: "Bölüm 3.4" },
    { k: "Risk puanı", m: `(${sum}) × ${time[2]} × ${gender}`, s: score, sum: true },
  ];
  return { score, level: L[2], label: `Seviye ${L[0]}: ${L[1]}`, action: "", rows, src: "B", riskRef: "Tablo 18" };
}
