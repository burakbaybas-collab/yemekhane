# Yemekhane

"Yarın yemekte misiniz?" anketinin yerine geçen telefon uygulaması (PWA).

- **Personel** (`/#/`): adını bir kez seçer, sıradaki iş günü için Evet/Hayır der, misafir ekler, izin günlerini toplu işaretler. Her iş günü 13:00'te cevap vermeyenlere bildirim gider.
- **Yemekhane** (`/#/mutfak`, PIN): günlük kesin sayı, listeler, haftalık menü, aylık Excel raporu.
- **Yönetim** (`/#/yonetim`, yönetici PIN): personel listesi, telefon sıfırlama, tatiller, kapanış saati, PIN'ler.

Cevap vermeyen kişi **yemiyor** sayılır. Cevaplar bir önceki iş günü kapanış saatinde (varsayılan 15:00) kapanır.

Arka uç: Supabase (`yemekhane` projesi) — veritabanı fonksiyonları, `hatirlat` edge function'ı ve pg_cron (hafta içi 10:00 UTC = 13:00 TSİ).
