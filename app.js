"use strict";
const SUPABASE_URL = "https://yuyuwtyoybpflzmmhmrd.supabase.co";
const SUPABASE_KEY = "sb_publishable_JW7l8iVWzpYXy0R5CJBlTw_OgzvT7JD";
const VAPID_PUBLIC = "BKQSauvwd_dnzRu-UdEku9SXh3npFH1sakWOiro-O8qnDzsGDyuuVO94dKoWvHo_VVN-p2WWGAt5A1V32tyjBMY";

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
const $app = document.getElementById("app");

// ---------- yardımcılar ----------
const depo = {
  al(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  yaz(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  sil(k) { try { localStorage.removeItem(k); } catch {} },
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tarihObj = (t) => new Date(t + "T12:00:00");
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const gunEkle = (t, n) => { const d = tarihObj(t); d.setDate(d.getDate() + n); return iso(d); };
const gunAdi = (t, uzun = true) => tarihObj(t).toLocaleDateString("tr-TR", uzun ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric", month: "short" });
const saatYaz = (ts) => { const d = new Date(ts); return d.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" }) + " " + d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }); };

let toastZ;
function toast(m) { const t = document.getElementById("toast"); t.textContent = m; t.hidden = false; clearTimeout(toastZ); toastZ = setTimeout(() => (t.hidden = true), 2600); }

async function rpc(ad, arg = {}) {
  const { data, error } = await sb.rpc(ad, arg);
  if (error) throw new Error(error.message.replace(/^.*?:\s*/, "") || "Bir hata oluştu");
  return data;
}
function hataGoster(e) { console.error(e); toast(e.message || "Bir hata oluştu"); }

let GENEL = null;
async function genelYukle() {
  GENEL = await rpc("genel_bilgi");
  document.getElementById("kurum-adi").textContent = GENEL.kurum || "Yemekhane";
  document.title = GENEL.kurum || "Yemekhane";
}

function nav(aktif) {
  const pin = depo.al("pin");
  const linkler = [["#/", "Ben", "ben"]];
  if (pin || aktif !== "ben") linkler.push(["#/mutfak", "Yemekhane", "mutfak"], ["#/yonetim", "Yönetim", "yonetim"]);
  document.getElementById("ust-nav").innerHTML = linkler.map(([h, a, k]) => `<a href="${h}" class="${k === aktif ? "aktif" : ""}">${a}</a>`).join("");
}

// ---------- yönlendirme ----------
async function yonlendir() {
  const h = location.hash.replace(/^#\/?/, "");
  try {
    if (!GENEL) await genelYukle();
    if (h.startsWith("mutfak")) return mutfakSayfa();
    if (h.startsWith("yonetim")) return yonetimSayfa();
    return personelSayfa();
  } catch (e) {
    $app.innerHTML = `<div class="kart"><h2>Bağlantı kurulamadı</h2><p class="alt">${esc(e.message)}</p><button class="btn birincil" onclick="location.reload()">Tekrar dene</button></div>`;
  }
}
window.addEventListener("hashchange", yonlendir);

// =====================================================
// PERSONEL
// =====================================================
function kimlik() { return depo.al("kimlik"); }
function token() {
  let t = depo.al("cihaz");
  if (!t) { t = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now(); depo.yaz("cihaz", t); }
  return t;
}

async function personelSayfa() {
  nav("ben");
  const k = kimlik();
  if (!k) return isimSec();
  let gunler;
  const bas = GENEL.bugun;
  const bit = gunEkle(bas, 20);
  try {
    gunler = await rpc("benim_gunler", { p_id: k.id, p_token: k.token, p_bas: bas, p_bit: bit });
  } catch (e) {
    if (/doğrulanamadı/i.test(e.message)) { depo.sil("kimlik"); toast(e.message); return isimSec(); }
    throw e;
  }
  const sira = gunler.find((g) => g.tarih === GENEL.siradaki) || gunler.find((g) => g.acik);
  const sonraki = gunler.filter((g) => g.is_gunu && g.tarih > GENEL.bugun);

  const durumYazi = (g) => g.yiyor === true ? `<div class="durum ok">✓ Yemekte olacağınız kaydedildi.</div>`
    : g.yiyor === false ? `<div class="durum no">✗ Yemekte olmayacağınız kaydedildi.</div>`
    : `<div class="durum">Henüz cevap vermediniz. Cevap vermezseniz <b>yemekte sayılmazsınız</b>.</div>`;

  $app.innerHTML = `
    <div class="kart">
      <div class="alt">Merhaba ${esc(k.ad)} 👋</div>
      ${sira ? `
      <div class="buyuk-gun">${esc(gunAdi(sira.tarih))}</div>
      <div class="alt">Son cevap: ${esc(saatYaz(GENEL.son_saat))}</div>
      ${sira.menu ? `<div class="menu-kutu"><b>Menü</b>${esc(sira.menu)}</div>` : ""}
      <h2 style="margin-top:12px">Öğle yemeğinde olacak mısınız?</h2>
      <div class="secim">
        <button class="btn cevap evet ${sira.yiyor === true ? "secili" : ""}" data-cevap="1" data-t="${sira.tarih}">✓ Evet</button>
        <button class="btn cevap hayir ${sira.yiyor === false ? "secili" : ""}" data-cevap="0" data-t="${sira.tarih}">✗ Hayır</button>
      </div>
      ${durumYazi(sira)}
      ` : `<p>Şu anda cevap verilebilecek gün yok.</p>`}
    </div>

    ${sira ? `
    <div class="kart">
      <h3>Misafir / ek kişi</h3>
      <div class="alt kucuk">${esc(gunAdi(sira.tarih))} için sizin adınıza gelecek misafir sayısı</div>
      <div class="satir" style="margin-top:10px;align-items:center">
        <div class="sayac" style="flex:0"><button data-m="-1">−</button><span id="m-sayi">${sira.misafir || 0}</span><button data-m="1">+</button></div>
        <input type="text" id="m-not" placeholder="Açıklama (ör. proje toplantısı)">
      </div>
      <button class="btn tam" id="m-kaydet" style="margin-top:10px">Misafiri kaydet</button>
    </div>` : ""}

    <div class="kart">
      <h3>Önümüzdeki günler</h3>
      <ul class="gun-liste">
        ${sonraki.map((g) => `
          <li>
            <div class="gun-ad">${esc(gunAdi(g.tarih, false))}${g.menu ? `<small>${esc(g.menu.replace(/\n/g, ", "))}</small>` : ""}</div>
            ${g.acik ? `<div class="mini">
              <button class="evet ${g.yiyor === true ? "secili" : ""}" data-cevap="1" data-t="${g.tarih}">Evet</button>
              <button class="hayir ${g.yiyor === false ? "secili" : ""}" data-cevap="0" data-t="${g.tarih}">Hayır</button>
            </div>` : `<span class="etiket">${g.yiyor === true ? "Evet · kapandı" : g.yiyor === false ? "Hayır · kapandı" : "Kapandı"}</span>`}
          </li>`).join("")}
      </ul>
      ${gunler.filter((g) => g.tatil).length ? `<div class="alt kucuk" style="margin-top:8px">Tatil: ${gunler.filter((g) => g.tatil).map((g) => esc(gunAdi(g.tarih, false) + " – " + g.tatil)).join("; ")}</div>` : ""}
    </div>

    <div class="kart">
      <h3>Toplu işaretle (izin, görev, rapor…)</h3>
      <div class="satir">
        <div class="alan"><label>Başlangıç</label><input type="date" id="t-bas" value="${GENEL.siradaki}" min="${GENEL.siradaki}"></div>
        <div class="alan"><label>Bitiş</label><input type="date" id="t-bit" value="${gunEkle(GENEL.siradaki, 4)}" min="${GENEL.siradaki}"></div>
      </div>
      <div class="secim" style="margin-top:0">
        <button class="btn" data-toplu="1">Bu günler yiyorum</button>
        <button class="btn" data-toplu="0">Bu günler yokum</button>
      </div>
      <div class="alt kucuk" style="margin-top:8px">Hafta sonları ve tatiller otomatik atlanır.</div>
    </div>

    <div class="kart" id="bildirim-kart">
      <h3>Hatırlatma bildirimi</h3>
      <div id="bildirim-ic" class="alt">Kontrol ediliyor…</div>
    </div>

    <div class="alt-link">${esc(k.ad)} olarak giriş yapıldı · <a href="#" id="cikis">Bu telefonda çıkış yap</a><br><br><a href="#/mutfak">Yemekhane girişi</a> · <a href="#/yonetim">Yönetim</a></div>
  `;

  $app.querySelectorAll("[data-cevap]").forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try {
      await rpc("cevap_ver", { p_id: k.id, p_token: k.token, p_tarihler: [b.dataset.t], p_yiyor: b.dataset.cevap === "1" });
      toast(b.dataset.cevap === "1" ? "Afiyet olsun! Kaydedildi." : "Kaydedildi.");
      personelSayfa();
    } catch (e) { hataGoster(e); b.disabled = false; }
  });

  $app.querySelectorAll("[data-toplu]").forEach((b) => b.onclick = async () => {
    const bas = document.getElementById("t-bas").value, bit = document.getElementById("t-bit").value;
    if (!bas || !bit || bit < bas) return toast("Tarih aralığını kontrol edin");
    const t = []; for (let d = bas; d <= bit; d = gunEkle(d, 1)) { t.push(d); if (t.length > 120) break; }
    try {
      const r = await rpc("cevap_ver", { p_id: k.id, p_token: k.token, p_tarihler: t, p_yiyor: b.dataset.toplu === "1" });
      toast(`${r.kaydedilen} iş günü kaydedildi`);
      personelSayfa();
    } catch (e) { hataGoster(e); }
  });

  const ms = document.getElementById("m-sayi");
  $app.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => { ms.textContent = Math.max(0, Math.min(50, +ms.textContent + +b.dataset.m)); });
  const mk = document.getElementById("m-kaydet");
  if (mk) mk.onclick = async () => {
    try {
      await rpc("misafir_kaydet", { p_id: k.id, p_token: k.token, p_tarih: sira.tarih, p_sayi: +ms.textContent, p_aciklama: document.getElementById("m-not").value });
      toast(+ms.textContent ? `${ms.textContent} misafir kaydedildi` : "Misafir kaydı silindi");
    } catch (e) { hataGoster(e); }
  };

  document.getElementById("cikis").onclick = (e) => { e.preventDefault(); if (confirm("Bu telefondan çıkış yapılsın mı? Tekrar girmek için yöneticinin kaydı sıfırlaması gerekebilir.")) { depo.sil("kimlik"); personelSayfa(); } };
  bildirimKarti(k);
}

async function isimSec() {
  const liste = await rpc("personel_listesi");
  $app.innerHTML = `
    <div class="kart">
      <h2>Hoş geldiniz</h2>
      <p class="alt">Listeden adınızı seçin. Bu işlemi yalnızca bir kez yapacaksınız; telefonunuz hatırlayacak.</p>
      <input type="search" id="ara" placeholder="Adınızı yazın…" autocomplete="off">
      <ul class="isim-liste" id="liste"></ul>
      ${liste.length ? "" : `<div class="bilgi">Henüz personel listesi girilmemiş. Yönetici <a href="#/yonetim">Yönetim</a> ekranından ekleyebilir.</div>`}
    </div>`;
  const ciz = (q) => {
    const n = q.toLocaleLowerCase("tr");
    document.getElementById("liste").innerHTML = liste.filter((p) => p.ad.toLocaleLowerCase("tr").includes(n))
      .map((p) => `<li data-id="${p.id}"><span>${esc(p.ad)}</span><span class="alt kucuk">${esc(p.birim || "")}</span></li>`).join("") || `<li class="alt">Sonuç yok</li>`;
  };
  ciz("");
  document.getElementById("ara").oninput = (e) => ciz(e.target.value);
  document.getElementById("liste").onclick = async (e) => {
    const li = e.target.closest("li[data-id]"); if (!li) return;
    const p = liste.find((x) => x.id == li.dataset.id);
    if (!confirm(`${p.ad} olarak devam edilsin mi?`)) return;
    try {
      const t = token();
      const r = await rpc("cihaz_bagla", { p_id: p.id, p_token: t });
      depo.yaz("kimlik", { id: r.id, ad: r.ad, token: t });
      personelSayfa();
    } catch (er) { hataGoster(er); }
  };
}

// ---------- bildirim ----------
function b64uint8(b) { const p = "=".repeat((4 - (b.length % 4)) % 4); const r = atob((b + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); }
const iosMu = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const yukluMu = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

async function bildirimKarti(k) {
  const ic = document.getElementById("bildirim-ic"); if (!ic) return;
  const kurulum = iosMu()
    ? `iPhone'da: Safari'de <b>Paylaş</b> düğmesine dokunun → <b>Ana Ekrana Ekle</b>. Sonra uygulamayı ana ekrandan açın.`
    : `Chrome menüsünden (⋮) <b>Ana ekrana ekle</b> / <b>Uygulamayı yükle</b> seçin.`;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    ic.innerHTML = iosMu() && !yukluMu()
      ? `Bildirim almak için önce uygulamayı ana ekrana ekleyin.<div class="bilgi">${kurulum}</div>`
      : `Bu tarayıcı bildirim desteklemiyor.`;
    return;
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub && Notification.permission === "granted") {
    ic.innerHTML = `✓ Bildirimler açık. Her iş günü 13:00'te, cevap vermediyseniz hatırlatma gelir.<br><button class="btn kucuk-btn" id="b-test" style="margin-top:8px">Bildirimi yenile</button>`;
    document.getElementById("b-test").onclick = () => bildirimAc(k);
    rpc("push_kaydet", { p_id: k.id, p_token: k.token, p_sub: sub.toJSON() }).catch(() => {});
    return;
  }
  if (Notification.permission === "denied") { ic.innerHTML = `Bildirimler engellenmiş. Telefon ayarlarından bu site/uygulama için bildirimlere izin verin.`; return; }
  ic.innerHTML = `Her iş günü 13:00'te, ertesi gün için cevap vermediyseniz telefonunuza hatırlatma gelsin.
    <button class="btn birincil tam" id="b-ac" style="margin-top:10px">🔔 Bildirimleri aç</button>
    ${yukluMu() ? "" : `<div class="bilgi">İpucu: ${kurulum}</div>`}`;
  document.getElementById("b-ac").onclick = () => bildirimAc(k);
}

async function bildirimAc(k) {
  try {
    const izin = await Notification.requestPermission();
    if (izin !== "granted") return toast("Bildirim izni verilmedi");
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uint8(VAPID_PUBLIC) });
    await rpc("push_kaydet", { p_id: k.id, p_token: k.token, p_sub: sub.toJSON() });
    toast("Bildirimler açıldı");
    bildirimKarti(k);
  } catch (e) { hataGoster(e); }
}

// =====================================================
// PIN
// =====================================================
function pinIste(baslik, aciklama, devam) {
  $app.innerHTML = `
    <div class="kart" style="max-width:380px;margin:30px auto">
      <h2>${esc(baslik)}</h2>
      <p class="alt">${esc(aciklama)}</p>
      <form id="pin-form">
        <input type="password" inputmode="numeric" id="pin" placeholder="PIN" autocomplete="current-password" required>
        <button class="btn birincil tam" style="margin-top:10px">Giriş</button>
      </form>
    </div>`;
  document.getElementById("pin").focus();
  document.getElementById("pin-form").onsubmit = async (e) => {
    e.preventDefault();
    const pin = document.getElementById("pin").value.trim();
    try { await devam(pin); depo.yaz("pin", pin); } catch (er) { hataGoster(er); }
  };
}

// =====================================================
// YEMEKHANE (MUTFAK)
// =====================================================
let mutfakTarih = null, mutfakSekme = "gun";
async function mutfakSayfa() {
  nav("mutfak");
  const pin = depo.al("pin");
  if (!pin) return pinIste("Yemekhane girişi", "Yemekhane veya yönetici PIN'ini girin.", async (p) => { await rpc("mutfak_ozet", { p_pin: p, p_tarih: GENEL.siradaki }); depo.yaz("pin", p); mutfakSayfa(); });
  mutfakTarih = mutfakTarih || GENEL.siradaki;
  $app.innerHTML = `
    <div class="sekme">
      <button data-s="gun" class="${mutfakSekme === "gun" ? "aktif" : ""}">Günlük sayı</button>
      <button data-s="menu" class="${mutfakSekme === "menu" ? "aktif" : ""}">Haftalık menü</button>
      <button data-s="rapor" class="${mutfakSekme === "rapor" ? "aktif" : ""}">Aylık rapor</button>
    </div>
    <div id="m-ic"><div class="yukleniyor">Yükleniyor…</div></div>`;
  $app.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => { mutfakSekme = b.dataset.s; mutfakSayfa(); });
  try {
    if (mutfakSekme === "gun") await mutfakGun(pin);
    else if (mutfakSekme === "menu") await mutfakMenu(pin);
    else await mutfakRapor(pin);
  } catch (e) {
    if (/PIN/i.test(e.message)) { depo.sil("pin"); return mutfakSayfa(); }
    hataGoster(e);
  }
}

async function mutfakGun(pin) {
  const o = await rpc("mutfak_ozet", { p_pin: pin, p_tarih: mutfakTarih });
  const liste = (a, bos) => a.length ? `<ol class="kisi-liste">${a.map((p) => `<li>${esc(p.ad)}${p.birim ? ` <span class="alt">(${esc(p.birim)})</span>` : ""}</li>`).join("")}</ol>` : `<p class="alt">${bos}</p>`;
  document.getElementById("m-ic").innerHTML = `
    <div class="kart">
      <div class="satir" style="align-items:center">
        <button class="btn kucuk-btn" id="g-onceki" style="flex:0">‹</button>
        <input type="date" id="g-tarih" value="${o.tarih}">
        <button class="btn kucuk-btn" id="g-sonraki" style="flex:0">›</button>
      </div>
      <div class="buyuk-gun" style="margin-top:10px">${esc(gunAdi(o.tarih))}</div>
      <div class="alt">${o.tatil ? "🎉 Tatil: " + esc(o.tatil) : o.acik ? "Cevaplar hâlâ açık · sayı değişebilir" : "Cevaplar kapandı · kesin sayı"}</div>
      <div class="ozet">
        <div class="toplam"><b>${o.yiyen.length + o.misafir_toplam}</b><span>Hazırlanacak</span></div>
        <div><b>${o.yiyen.length}</b><span>Personel</span></div>
        <div><b>${o.misafir_toplam}</b><span>Misafir</span></div>
        <div><b>${o.yemeyen.length}</b><span>Yemeyecek</span></div>
      </div>
      <details open><summary>Yemekte olacaklar (${o.yiyen.length})</summary>${liste(o.yiyen, "Henüz kimse yok.")}</details>
      <details><summary>Misafirler (${o.misafir_toplam})</summary>${o.misafir.length ? `<ul class="kisi-liste">${o.misafir.map((m) => `<li>${m.sayi} kişi – ${esc(m.ekleyen || "?")}${m.aciklama ? ` <span class="alt">(${esc(m.aciklama)})</span>` : ""}</li>`).join("")}</ul>` : `<p class="alt">Misafir yok.</p>`}</details>
      <details><summary>Yemeyecekler (${o.yemeyen.length})</summary>${liste(o.yemeyen, "Kimse yok.")}</details>
      <details><summary>Cevap vermeyenler (${o.cevapsiz.length}) – yemiyor sayılır</summary>${liste(o.cevapsiz, "Herkes cevap verdi.")}</details>
    </div>
    <div class="kart">
      <h3>Bu günün menüsü</h3>
      <textarea id="g-menu" placeholder="Her satıra bir yemek (ör. Mercimek çorbası)">${esc(o.menu || "")}</textarea>
      <button class="btn birincil" id="g-menu-kaydet" style="margin-top:8px">Menüyü kaydet</button>
    </div>
    <button class="btn kucuk-btn" id="pin-cikis">PIN çıkışı</button>`;
  document.getElementById("g-tarih").onchange = (e) => { mutfakTarih = e.target.value; mutfakSayfa(); };
  document.getElementById("g-onceki").onclick = () => { mutfakTarih = gunEkle(mutfakTarih, -1); mutfakSayfa(); };
  document.getElementById("g-sonraki").onclick = () => { mutfakTarih = gunEkle(mutfakTarih, 1); mutfakSayfa(); };
  document.getElementById("g-menu-kaydet").onclick = async () => {
    try { await rpc("menu_kaydet", { p_pin: pin, p_tarih: mutfakTarih, p_icerik: document.getElementById("g-menu").value }); toast("Menü kaydedildi"); } catch (e) { hataGoster(e); }
  };
  document.getElementById("pin-cikis").onclick = () => { depo.sil("pin"); location.hash = "#/"; };
}

let menuHafta = null;
async function mutfakMenu(pin) {
  if (!menuHafta) { const d = tarihObj(GENEL.siradaki); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); menuHafta = iso(d); }
  const gunler = [0, 1, 2, 3, 4].map((i) => gunEkle(menuHafta, i));
  const { data, error } = await sb.from("menu").select("tarih,icerik").gte("tarih", gunler[0]).lte("tarih", gunler[4]);
  if (error) throw error;
  const m = Object.fromEntries(data.map((r) => [r.tarih, r.icerik]));
  document.getElementById("m-ic").innerHTML = `
    <div class="kart">
      <div class="satir" style="align-items:center">
        <button class="btn kucuk-btn" id="h-onceki" style="flex:0">‹ Önceki</button>
        <div style="text-align:center;font-weight:700">${esc(tarihObj(gunler[0]).toLocaleDateString("tr-TR", { day: "numeric", month: "long" }))} – ${esc(tarihObj(gunler[4]).toLocaleDateString("tr-TR", { day: "numeric", month: "long" }))}</div>
        <button class="btn kucuk-btn" id="h-sonraki" style="flex:0">Sonraki ›</button>
      </div>
      ${gunler.map((t) => `<div class="alan" style="margin-top:12px"><label>${esc(gunAdi(t))}</label><textarea data-t="${t}" style="min-height:80px" placeholder="Her satıra bir yemek">${esc(m[t] || "")}</textarea></div>`).join("")}
      <button class="btn birincil tam" id="h-kaydet">Haftanın menüsünü kaydet</button>
    </div>`;
  document.getElementById("h-onceki").onclick = () => { menuHafta = gunEkle(menuHafta, -7); mutfakSayfa(); };
  document.getElementById("h-sonraki").onclick = () => { menuHafta = gunEkle(menuHafta, 7); mutfakSayfa(); };
  document.getElementById("h-kaydet").onclick = async () => {
    try {
      for (const ta of document.querySelectorAll("textarea[data-t]")) await rpc("menu_kaydet", { p_pin: pin, p_tarih: ta.dataset.t, p_icerik: ta.value });
      toast("Haftalık menü kaydedildi");
    } catch (e) { hataGoster(e); }
  };
}

async function mutfakRapor(pin) {
  const b = tarihObj(GENEL.bugun);
  const secili = depo.al("rapor_ay") || `${b.getFullYear()}-${String(b.getMonth() + 1).padStart(2, "0")}`;
  const [y, a] = secili.split("-").map(Number);
  const gun = await rpc("aylik_rapor", { p_pin: pin, p_yil: y, p_ay: a });
  const top = gun.reduce((s, g) => ({ yiyen: s.yiyen + g.yiyen, misafir: s.misafir + g.misafir, toplam: s.toplam + g.toplam }), { yiyen: 0, misafir: 0, toplam: 0 });
  document.getElementById("m-ic").innerHTML = `
    <div class="kart">
      <div class="satir">
        <div class="alan"><label>Ay</label><input type="month" id="r-ay" value="${secili}"></div>
        <button class="btn birincil" id="r-excel" style="flex:0;white-space:nowrap">⬇ Excel indir</button>
      </div>
      <div class="ozet">
        <div class="toplam"><b>${top.toplam}</b><span>Toplam öğün</span></div>
        <div><b>${top.yiyen}</b><span>Personel</span></div>
        <div><b>${top.misafir}</b><span>Misafir</span></div>
        <div><b>${gun.length}</b><span>İş günü</span></div>
      </div>
      <table class="tablo">
        <tr><th>Gün</th><th>Personel</th><th>Misafir</th><th>Toplam</th><th>Yemeyen</th></tr>
        ${gun.map((g) => `<tr><td>${esc(gunAdi(g.tarih, false))}</td><td>${g.yiyen}</td><td>${g.misafir}</td><td><b>${g.toplam}</b></td><td>${g.yemeyen + g.cevapsiz}</td></tr>`).join("")}
      </table>
    </div>`;
  document.getElementById("r-ay").onchange = (e) => { depo.yaz("rapor_ay", e.target.value); mutfakSayfa(); };
  document.getElementById("r-excel").onclick = async () => {
    try {
      if (!window.XLSX) return toast("Excel kütüphanesi yükleniyor, tekrar deneyin");
      const kisi = await rpc("aylik_kisi_rapor", { p_pin: pin, p_yil: y, p_ay: a });
      const wb = XLSX.utils.book_new();
      const s1 = XLSX.utils.json_to_sheet(gun.map((g) => ({ Tarih: tarihObj(g.tarih).toLocaleDateString("tr-TR"), Gün: tarihObj(g.tarih).toLocaleDateString("tr-TR", { weekday: "long" }), Personel: g.yiyen, Misafir: g.misafir, Toplam: g.toplam, Yemeyen: g.yemeyen, "Cevap vermeyen": g.cevapsiz })));
      XLSX.utils.sheet_add_aoa(s1, [["", "TOPLAM", top.yiyen, top.misafir, top.toplam]], { origin: -1 });
      s1["!cols"] = [{ wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 9 }, { wch: 9 }, { wch: 10 }, { wch: 15 }];
      const s2 = XLSX.utils.json_to_sheet(kisi.map((k) => ({ "Ad Soyad": k.ad, Birim: k.birim || "", "Yemek yediği gün": k.yedigi_gun })));
      s2["!cols"] = [{ wch: 28 }, { wch: 20 }, { wch: 16 }];
      XLSX.utils.book_append_sheet(wb, s1, "Günlük");
      XLSX.utils.book_append_sheet(wb, s2, "Kişi bazlı");
      XLSX.writeFile(wb, `yemekhane-rapor-${secili}.xlsx`);
    } catch (e) { hataGoster(e); }
  };
}

// =====================================================
// YÖNETİM
// =====================================================
let yonSekme = "personel";
async function yonetimSayfa() {
  nav("yonetim");
  const pin = depo.al("pin");
  if (!pin) return pinIste("Yönetim girişi", "Yönetici PIN'ini girin.", async (p) => { await rpc("admin_ayarlar", { p_pin: p }); depo.yaz("pin", p); yonetimSayfa(); });
  $app.innerHTML = `
    <div class="sekme">
      <button data-s="personel" class="${yonSekme === "personel" ? "aktif" : ""}">Personel</button>
      <button data-s="tatil" class="${yonSekme === "tatil" ? "aktif" : ""}">Tatiller</button>
      <button data-s="ayar" class="${yonSekme === "ayar" ? "aktif" : ""}">Ayarlar</button>
    </div>
    <div id="y-ic"><div class="yukleniyor">Yükleniyor…</div></div>`;
  $app.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => { yonSekme = b.dataset.s; yonetimSayfa(); });
  try {
    if (yonSekme === "personel") await yonPersonel(pin);
    else if (yonSekme === "tatil") await yonTatil(pin);
    else await yonAyar(pin);
  } catch (e) {
    if (/PIN/i.test(e.message)) { depo.sil("pin"); toast("Bu bölüm için yönetici PIN'i gerekir"); return yonetimSayfa(); }
    hataGoster(e);
  }
}

async function yonPersonel(pin) {
  const l = await rpc("admin_personel", { p_pin: pin });
  const aktif = l.filter((p) => p.aktif);
  document.getElementById("y-ic").innerHTML = `
    <div class="kart">
      <h3>Personel ekle</h3>
      <div class="alt kucuk">Her satıra bir kişi. Birim isteğe bağlı, noktalı virgülle: <code>Ayşe Yılmaz; Muhasebe</code>. Excel'den sütunu kopyalayıp yapıştırabilirsiniz.</div>
      <textarea id="p-yeni" style="margin-top:8px" placeholder="Ad Soyad; Birim"></textarea>
      <button class="btn birincil" id="p-ekle" style="margin-top:8px">Ekle</button>
    </div>
    <div class="kart">
      <h3>Personel (${aktif.length} aktif · ${aktif.filter((p) => p.kayitli).length} telefon bağlı · ${aktif.filter((p) => p.bildirim).length} bildirim açık)</h3>
      <input type="search" id="p-ara" placeholder="Ara…">
      <table class="tablo" style="margin-top:8px"><tbody id="p-tablo"></tbody></table>
    </div>`;
  const ciz = (q = "") => {
    const n = q.toLocaleLowerCase("tr");
    document.getElementById("p-tablo").innerHTML = l.filter((p) => p.ad.toLocaleLowerCase("tr").includes(n)).map((p) => `
      <tr class="${p.aktif ? "" : "pasif"}">
        <td><b>${esc(p.ad)}</b><br><span class="alt kucuk">${esc(p.birim || "—")} · ${p.kayitli ? "📱 bağlı" : "bağlı değil"}${p.bildirim ? " · 🔔" : ""}</span></td>
        <td style="text-align:right;white-space:nowrap">
          <button class="btn kucuk-btn" data-duz="${p.id}">Düzenle</button>
          ${p.kayitli ? `<button class="btn kucuk-btn" data-sifirla="${p.id}">Telefonu sıfırla</button>` : ""}
        </td>
      </tr>`).join("");
  };
  ciz();
  document.getElementById("p-ara").oninput = (e) => ciz(e.target.value);
  document.getElementById("p-ekle").onclick = async () => {
    try { const n = await rpc("admin_personel_ekle", { p_pin: pin, p_satirlar: document.getElementById("p-yeni").value.replace(/\t/g, ";") }); toast(`${n} kişi eklendi`); yonetimSayfa(); } catch (e) { hataGoster(e); }
  };
  document.getElementById("p-tablo").onclick = async (e) => {
    const d = e.target.closest("[data-duz]"), s = e.target.closest("[data-sifirla]");
    try {
      if (d) {
        const p = l.find((x) => x.id == d.dataset.duz);
        const ad = prompt("Ad Soyad", p.ad); if (ad === null) return;
        const birim = prompt("Birim", p.birim || ""); if (birim === null) return;
        const aktif = confirm(`${ad} aktif kalsın mı?\n\nTamam = aktif, İptal = pasif (ayrıldı / listeden çıkar)`);
        await rpc("admin_personel_guncelle", { p_pin: pin, p_id: p.id, p_ad: ad, p_birim: birim, p_aktif: aktif });
        toast("Güncellendi"); yonetimSayfa();
      } else if (s) {
        const p = l.find((x) => x.id == s.dataset.sifirla);
        if (!confirm(`${p.ad} için telefon kaydı sıfırlansın mı? Kişi adını yeniden seçerek giriş yapabilir.`)) return;
        await rpc("admin_cihaz_sifirla", { p_pin: pin, p_id: p.id }); toast("Sıfırlandı"); yonetimSayfa();
      }
    } catch (er) { hataGoster(er); }
  };
}

async function yonTatil(pin) {
  await rpc("admin_ayarlar", { p_pin: pin });
  const { data, error } = await sb.from("tatil").select("*").gte("tarih", GENEL.bugun).order("tarih");
  if (error) throw error;
  document.getElementById("y-ic").innerHTML = `
    <div class="kart">
      <h3>Tatil / yemek çıkmayacak gün ekle</h3>
      <div class="satir">
        <div class="alan"><label>Tarih</label><input type="date" id="t-tarih"></div>
        <div class="alan"><label>Açıklama</label><input type="text" id="t-ad" placeholder="ör. İdari izin"></div>
      </div>
      <button class="btn birincil" id="t-ekle">Ekle</button>
      <div class="alt kucuk" style="margin-top:8px">Bu günlerde cevap alınmaz ve hatırlatma gönderilmez.</div>
    </div>
    <div class="kart">
      <h3>Yaklaşan tatiller</h3>
      <table class="tablo">${data.map((t) => `<tr><td>${esc(gunAdi(t.tarih))}</td><td>${esc(t.ad || "")}</td><td style="text-align:right"><button class="btn kucuk-btn tehlike" data-sil="${t.tarih}">Sil</button></td></tr>`).join("") || `<tr><td class="alt">Kayıt yok</td></tr>`}</table>
    </div>`;
  document.getElementById("t-ekle").onclick = async () => {
    const t = document.getElementById("t-tarih").value; if (!t) return toast("Tarih seçin");
    try { await rpc("admin_tatil", { p_pin: pin, p_tarih: t, p_ad: document.getElementById("t-ad").value, p_sil: false }); GENEL = null; await genelYukle(); yonetimSayfa(); } catch (e) { hataGoster(e); }
  };
  document.querySelectorAll("[data-sil]").forEach((b) => b.onclick = async () => {
    try { await rpc("admin_tatil", { p_pin: pin, p_tarih: b.dataset.sil, p_ad: null, p_sil: true }); GENEL = null; await genelYukle(); yonetimSayfa(); } catch (e) { hataGoster(e); }
  });
}

async function yonAyar(pin) {
  const a = await rpc("admin_ayarlar", { p_pin: pin });
  const link = location.origin + location.pathname;
  document.getElementById("y-ic").innerHTML = `
    <div class="kart">
      <h3>Genel</h3>
      <div class="alan"><label>Kurum / yemekhane adı</label><input type="text" id="a-kurum" value="${esc(a.kurum)}"></div>
      <div class="alan"><label>Cevapların kapanış saati (bir önceki iş günü)</label><input type="time" id="a-kapanis" value="${esc(a.kapanis)}"></div>
      <div class="alt kucuk">Hatırlatma bildirimi her iş günü 13:00'te gider.</div>
    </div>
    <div class="kart">
      <h3>PIN'ler</h3>
      <div class="alan"><label>Yönetici PIN (her şeye erişir)</label><input type="text" inputmode="numeric" id="a-admin" value="${esc(a.admin_pin)}"></div>
      <div class="alan"><label>Yemekhane PIN (sayı, menü, rapor)</label><input type="text" inputmode="numeric" id="a-mutfak" value="${esc(a.mutfak_pin)}"></div>
    </div>
    <button class="btn birincil tam" id="a-kaydet">Ayarları kaydet</button>
    <div class="kart" style="margin-top:14px">
      <h3>Personele gönderilecek bağlantı</h3>
      <input type="text" readonly value="${esc(link)}" onclick="this.select()">
      <button class="btn" id="a-kopya" style="margin-top:8px">Bağlantıyı kopyala</button>
    </div>`;
  document.getElementById("a-kopya").onclick = () => navigator.clipboard?.writeText(link).then(() => toast("Kopyalandı"));
  document.getElementById("a-kaydet").onclick = async () => {
    try {
      const yeni = { kurum: document.getElementById("a-kurum").value, kapanis: document.getElementById("a-kapanis").value, mutfak_pin: document.getElementById("a-mutfak").value, admin_pin: document.getElementById("a-admin").value };
      for (const k of ["kurum", "kapanis", "mutfak_pin", "admin_pin"]) if (yeni[k] !== a[k]) await rpc("admin_ayar_kaydet", { p_pin: depo.al("pin"), p_anahtar: k, p_deger: yeni[k] });
      if (yeni.admin_pin !== a.admin_pin && pin === a.admin_pin) depo.yaz("pin", yeni.admin_pin);
      GENEL = null; await genelYukle();
      toast("Ayarlar kaydedildi"); yonetimSayfa();
    } catch (e) { hataGoster(e); }
  };
}

// ---------- başlat ----------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(console.error);
document.addEventListener("visibilitychange", () => { if (!document.hidden && GENEL) { GENEL = null; yonlendir(); } });
yonlendir();
