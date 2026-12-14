# BİSİKLETİM

## İzmir Büyükşehir Belediyesi Bisiklet Altyapısı İzleme, Arıza Bildirim ve Bakım Yönetim Sistemi

**Python programlama dersi için bağımsız akademik prototip**

### 1. Problem ve amaç

Bir bisiklet kullanıcısı yol üzerindeki çatlağı gördüğünde konumu ekibe nasıl aktarır? Bakım sorumlusu hangi bildirime önce yanıt vereceğine nasıl karar verir? Sahada yapılan işin sonucu nasıl doğrulanır?

BİSİKLETİM bu soruları aynı kayıt üzerinde ele alır. Kullanıcı haritada konumu seçer, ekip sorumlusu bildirimi inceler, saha personeli yaptığı işi belgeler. Sorumlu çalışmayı doğruladığında bakım kaydı oluşur. Bu ayrım sayesinde kontrol bekleyen bir iş tamamlanmış bakım sayısına eklenmez.

### 2. Kullanıcılar ve örnek senaryo

1. **Vatandaş** Bornova'da gördüğü bir çatlak için “Bisiklet yolu hasarı” kategorisini seçer. Haritaya dokunabilir veya koordinatları yazabilir. En az 10 karakterlik açıklamaya isterse bir fotoğraf ekler. Kimlik veya iletişim bilgisi istenmez.
2. **Bakım sorumlusu** bildirimi açar, hasar düzeyini kaydeder ve gerekçeli öncelik önerisini görür. Son önceliği belirler ve onaylanan işi etkin bir çalışana atar. Uygun görmediği bildirimi gerekçeyle reddedebilir.
3. **Saha personeli** yalnızca kendi görevlerini görür. Çalışmayı başlatır, bakım açıklaması ile bir ila beş fotoğraf gönderir. Görev kontrol bekler.
4. **Bakım sorumlusu** ek işlem gerekiyorsa açıklamayla düzeltme ister. Çalışma uygun bulunduğunda görevi tamamlar. Sistem yapılan işi, çalışanı, onaylayanı ve zamanı saklar.
5. **Yönetici** tamamlanan işleri ilçe, dönem, kategori, durum, öncelik ve personel bazında karşılaştırır. Hesapları ve rolleri yönetir. Son etkin yönetici pasifleştirilemez.

### 3. Teknik yapı

React ve TypeScript ile geliştirilen arayüz, aynı web adresi üzerinden FastAPI hizmetine istek gönderir. Python tarafında HTTP işlemleri, veri doğrulama, iş akışı, dosya yönetimi ve sorgular ayrı modüllerdedir. PostgreSQL işlem bütünlüğünü sağlar. Docker Compose veritabanını, uygulama hizmetini ve web arayüzünü birlikte çalıştırır.

Bir görev onaylanırken ilgili bildirim satırı kilitlenir. Görev durumu, bildirim durumu ve bakım geçmişi aynı veritabanı işlemi içinde güncellenir. İki onay isteği gelirse ikinci istek kapanmış kaydı tekrar tamamlayamaz. Benzersizlik kısıtları da aynı görev için ikinci bir bakım geçmişi oluşturulmasını engeller.

### 4. Python konularının uygulamadaki karşılıkları

| Konu | Kod üzerinden anlatım |
|---|---|
| Fonksiyonlar | workflow.py içindeki score puanı ve gerekçeleri, classify öncelik düzeyini üretir. |
| Modüller ve paketler | app paketi içinde kimlik, sorgu, iş akışı ve depolama ayrı dosyalardadır. app.scripts komut satırından çalıştırılır. |
| Sınıflar ve nesne yönelimli programlama | SQLAlchemy modelleri ortak kimlik ve tarih alanlarını Row ve Record sınıflarından alır. Report nesnesi ilişkili Task nesnesine erişir. |
| Koleksiyonlar ve numaralandırmalar | Geçişler sözlük ve kümelerle, izin verilen roller ve durumlar StrEnum ile gösterilir. |
| Tür açıklamaları | Öncelik hesabının girdileri ve dönüş değeri türlerle tanımlıdır. İsteğe bağlı alanlar None alabilir. |
| Hata yönetimi | Geçersiz bir geçiş HTTP 409 üretir. Dosya işlemleri başarısız olduğunda yeni görseller temizlenir. |
| Dosya işlemleri | GeoJSON dosyası okunur. Pillow görsel içeriğini denetler, yönü düzeltir ve gereksiz üst verileri kaldırarak JPEG kaydeder. |
| Veritabanı işlemleri | SQLAlchemy oturumu kayıt ekler, ilişkileri yükler ve işlemi tek seferde kalıcı hâle getirir. Alembic şemayı sürümler. |
| Veri doğrulama | Pydantic kategori, ilçe, koordinat ve uzunluk sınırlarını denetler. Arayüz de hataları Türkçe gösterir. |
| Algoritmalar | Yakın geçmişteki aynı kategoriden adaylar seçilir. İki konum arasındaki mesafe WGS84 elipsoidi üzerinde hesaplanır. |
| HTTP API | FastAPI uçları JSON ve çok parçalı form verisi alır. Yanıt şemaları ve etkileşimli belgeler üretilir. |
| Otomatik testler | Pytest geçiş ve hesaplama kurallarını, Playwright tarayıcıdaki kullanıcı iş akışını sınar. |
| İstatistiksel işlemler | PostgreSQL filtreleme, sayma, gruplama ve ortalama işlemlerini yapar. Recharts sonuçları grafiklerle gösterir. |

### 5. Öncelik algoritması

Kullanılamayan bir bisiklet yolu 5, kullanılamayan bir tamir istasyonu 3, hafif bir park alanı hasarı 1 puan alır. Kısmi hasarın taban puanı 2'dir. Önceki 30 günde aynı kategoride, 250 metre içinde reddedilmemiş bir kayıt varsa bir defaya mahsus 2 puan eklenir. Örnek veriler ile uygulamaya yeni girilen bildirimler bu karşılaştırmada ayrı tutulur.

| Puan | Öneri |
|---|---|
| 1–2 | Düşük |
| 3–4 | Orta |
| 5 ve üstü | Yüksek |

Örneğin kullanılamayan bir tamir istasyonu yakınındaki ikinci benzer bildirim 3 + 2 = 5 puan alır. Sorumlu yüksek öncelik önerisini değiştirebilir. Hem öneri hem karar saklanır. Bunlar ders için seçilmiş kurallardır ve resmî belediye standardı değildir.

### 6. Harita ve açık veri

[İzmir Büyükşehir Belediyesi Açık Veri Portalı](https://acikveri.bizizmir.com/tr/dataset/bisiklet-altyapi-haritasi) üzerinden indirilen dosyada 50 çok parçalı yol kaydı vardır. Çizgi parçalarının hesaplanan uzunluğu toplamı yaklaşık 108 km'dir. Aynı kesimdeki paralel çizgiler ayrı sayılabilir. İndirilen dosyada park ve tamir noktaları bulunmadığı için Körfez çevresindeki 25 park noktası ve 1 tamir istasyonu [OpenStreetMap](https://www.openstreetmap.org/copyright) verisinden alınmıştır. Bu değerler tüm İzmir'in güncel envanterini temsil etmez.

GeoJSON koordinatları boylam ve enlem sırasındadır. İşaretçi oluştururken Leaflet enlem ve boylam sırasını kullanır. Uygulama bu ayrımı korur. Dosya yeniden içe aktarıldığında aynı kaynak kimliğine sahip kayıtlar çoğaltılmaz.

### 7. Başarı ölçütleri ve sınırlamalar

Bekleyen bildirim sayısı çözüme ulaşmamış ve reddedilmemiş kayıtları kapsar. Müdahale süresi bildirimin oluşturulmasından ilk çalışma başlangıcına kadar geçen süredir. Çözüm süresi son onaya kadar sürer. Örneğin saat 09.00'da açılan, 11.00'de çalışması başlayan ve 14.00'te onaylanan bir işin müdahale süresi 2 saat, çözüm süresi 5 saattir. Zamanı eksik olan kayıtlar ilgili ortalamaya girmez.

Doğrulama sırasında 19 Python testi ve 4 tarayıcı senaryosu başarıyla çalıştı. İzinsiz görev erişimi, düzeltme, tekrarlanan onay, dosya doğrulama ve istatistikler sınandı. Arayüz dört ekran genişliğinde incelendi. Sınıf gösterimi için 84 kurgusal bildirim ve 9 örnek personel oluşturuldu. Bunlar belediyenin operasyon kayıtları değildir.

Harita altlığı internet bağlantısı gerektirir. Koordinatlar bölgesel sınırlar içinde denetlenir, ilçe poligonlarıyla eşleştirme yapılmaz. Gerçek bir kurumda kullanımdan önce güncel veri anlaşmaları, mahremiyet değerlendirmesi, yedekleme, kapasite planlaması ve erişilebilirlik incelemesi gerekir.

### 8. Sunumda gösterilecek dosyalar

Önce [ana ekranı](screenshots/home-1440.jpg) ve [mobil bildirim formunu](screenshots/report-390.jpg) gösterin. Ardından workflow.py içindeki geçiş tablosu ile score fonksiyonunu açın. [Bakım ekranı](screenshots/submission-390.jpg) ve [analiz sayfası](screenshots/analytics-1440.jpg) üzerinden onay öncesi ve sonrası farkı açıklayın. Son olarak test_app.py içindeki test_lifecycle örneğini çalıştırın.

BİSİKLETİM, eğitim amacıyla geliştirilmiş bağımsız bir akademik proje olup İzmir Büyükşehir Belediyesi’nin resmî hizmeti değildir.
