# BİSİKLETİM

**Dokuz Eylül Üniversitesi Yönetim Bilişim Sistemleri Bölümü Programlama 2 Dersi Dönem Projesi**

BİSİKLETİM, İzmir’deki bisiklet altyapısının bakımını yönetmek için geliştirilmiş bir web uygulamasıdır. Bisikletliler yollarda, park alanlarında ve tamir istasyonlarında karşılaştıkları sorunları haritada işaretler. Bakım ekibi aynı kayıt üzerinden işin önceliğini belirler, görev atar ve onarımı fotoğraflarla doğrular.

[Uygulamayı tanıyın](#bildirimden-onaya) · [Yerel kurulum](#yerel-kurulum) · [Demo hesapları](#demo-hesapları) · [Teknik yapı](#teknik-yapı) · [Proje ekibi](#proje-ekibi)

![BİSİKLETİM ana sayfasında İzmir sahili, arıza bildirme ve haritayı açma seçenekleri ile altyapı sayıları](docs/screenshots/readme-home.jpg)

> BİSİKLETİM, eğitim amacıyla geliştirilmiş bağımsız bir akademik proje olup İzmir Büyükşehir Belediyesi’nin resmî hizmeti değildir. Uygulamada oluşturulan bildirimler belediyeye iletilmez.

## Bildirimden onaya

Bostanlı İskelesi ile Karşıyaka İskelesi arasındaki bisiklet yolunda şeridi boydan boya kesen bir çatlak olduğunu düşünün. Bisikletli için önemli olan, çatlağın yerini kolayca tarif edebilmektir. Bakım ekibinin ise yolun kullanılabilir durumda olup olmadığını, işe kimin gideceğini ve onarımın ne zaman tamamlandığını bilmesi gerekir.

### 1. Haritada konum seçme ve bildirim gönderme

Bisikletli **Altyapı Haritası** ekranında güzergâhı arayabilir, ilçeye göre filtreleyebilir ve yol, park alanı veya tamir istasyonu katmanlarını ayrı ayrı açabilir. **Arıza Bildir** formunda ilçeyi ve kategoriyi seçer, sorunu açıklar ve haritaya dokunarak ya da koordinat girerek konumu belirtir. Dilerse bir fotoğraf ekler.

| Altyapı haritası | Arıza bildirim formu |
| --- | --- |
| [![İzmir Körfezi çevresindeki bisiklet yolları, park alanları ve tamir istasyonu](docs/screenshots/readme-map.jpg)](docs/screenshots/readme-map.jpg) | [![Karşıyaka’daki çatlağın açıklaması ve haritada seçilen konum](docs/screenshots/readme-report.jpg)](docs/screenshots/readme-report.jpg) |

Form İzmir’in 30 ilçesini ve altı kategoriyi kapsar. Bisiklet yolu hasarı, zemin bozulması, yol işaretleme sorunu, tamir istasyonu arızası ve bisiklet park alanı hasarı için ayrı seçenekler bulunur. Bu sınıflara girmeyen sorunlar **Diğer** kategorisiyle bildirilebilir.

Vatandaşın hesap açması veya iletişim bilgisi vermesi gerekmez. Gönderimden sonra ekranda bir onay mesajı görünür. Kayıt ayrıntılarına ve işlem geçmişine yalnızca yetkili personel erişebilir.

### 2. Öncelik belirleme ve görev atama

**Bakım sorumlusu** gelen bildirimi inceler, hasar düzeyini seçer ve sistemin önerdiği önceliği değerlendirir. Bildirimi gerekçe yazarak reddedebilir veya son önceliği belirleyip onaylayabilir. Onaylanan işi etkin bir saha personeline atar.

**Bakım sorumlusu doğrudan kayıt da açabilir.** Aynı çatlağı saha gezisinde görürse **Arıza Kaydı Oluştur** ekranından konumu ve hasarı girer. Bir personel seçip **Kaydet ve Ata** ile doğrudan görev oluşturabilir. Henüz görevli belirlenmediyse **Daha sonra ata** seçeneğiyle kaydı **Atama Bekleyen** listesine alabilir.

![Bakım sorumlusunun Karşıyaka’daki hasarı kaydederken saha personelini seçtiği ve onarım talimatı yazdığı ekran](docs/screenshots/readme-assignment.jpg)

#### Öncelik önerisi nasıl hesaplanır?

[Öncelik kuralları](backend/app/workflow.py) hasarın etkisini ve yakın çevredeki benzer bildirimleri birlikte değerlendirir.

| Değerlendirme | Puan |
| --- | ---: |
| Hafif hasar | 1 |
| İlk değerlendirme veya kısmi hasar | 2 |
| Yol hasarı ve zemin bozulması dışındaki kategorilerde “Kullanılamıyor” seçimi | 3 |
| Yol hasarı ya da zemin bozulması nedeniyle kullanılamayan bisiklet yolu | 5 |
| Önceki 30 gün içinde 250 metrelik yarıçap içinde aynı kategoride, reddedilmemiş en az bir bildirim | +2 |

Ek puan bir kez uygulanır. Toplam **1–2 puan düşük**, **3–4 puan orta**, **5 ve üzeri yüksek** öncelik anlamına gelir. Örnekteki çatlak geçişi engelliyorsa sistem, başka bir bildirim gelmesini beklemeden yüksek öncelik önerir. Son kararı bakım sorumlusu verir.

### 3. Sahada onarım ve son kontrol

Saha personeli yalnızca kendisine atanan görevleri görür. Her kartta arızanın türü, ilçesi, konumu, önceliği ve güncel durumu yer alır.

![Saha personelinin görev kartları, konum haritaları ve kontrol bekleyen işler](docs/screenshots/readme-tasks.jpg)

1. **Göreve Başla** ile çalışma başlar ve sistem müdahale zamanını kaydeder.
2. Personel yaptığı işi en az 10 karakterle açıklar, 1 ila 5 fotoğraf ekler ve **Kontrole Gönder** seçeneğini kullanır.
3. Bakım sorumlusu eksik görürse **Düzeltme İste** ile gerekçesini yazar. Görev yeniden **Devam Ediyor** durumuna geçer.
4. **Bakımı Onayla** ile bildirim **Çözüldü** durumuna geçer. Bakım geçmişinde işi kimin yaptığı, kimin onayladığı ve işlemlerin ne zaman gerçekleştiği görülebilir.

### 4. Yönetim ve raporlama

Yönetici, **Raporlar ve Analizler** ekranında bildirimleri ilçe, kategori, durum, öncelik, personel ve tarih aralığına göre filtreler. Örneğin Karşıyaka’daki yol hasarlarını seçerek kaç işin beklediğini ve ekibin ortalama ne kadar sürede müdahale ettiğini görebilir.

![Yönetici panelinde filtreler, ortalama süreler, aylık bildirim sayıları ve durum dağılımı](docs/screenshots/readme-analytics.jpg)

**Müdahale süresi** bildirimin oluşturulmasından saha çalışmasının başlamasına, **çözüm süresi** ise bildirimin oluşturulmasından son onaya kadar ölçülür. Saat 09.00’da bildirilen bir arızada ekip 11.00’de işe başlar ve sorumlu 14.00’te onay verirse müdahale süresi 2 saat, çözüm süresi 5 saattir.

Yönetici ayrıca **Personel Yönetimi** ekranından hesap oluşturur, rolleri düzenler, hesapları pasife alır veya siler. Listede önce yöneticiler, ardından bakım sorumluları ve saha personeli yer alır. Silinen hesabın geçmiş bakım kayıtları korunur.

## Yerel kurulum

Docker Desktop veya Docker Engine ile Docker Compose v2 gerekir. Komutları [`compose.yaml`](compose.yaml) dosyasının bulunduğu proje klasöründe çalıştırın. Docker, Python ve Node.js bağımlılıklarını kurar.

### Ortam ayarları

Mevcut bir `.env` dosyanız varsa kopyalama adımını atlayın. İlk kurulumda [`.env.example`](.env.example) dosyasını işletim sisteminize uygun komutla kopyalayın.

**macOS ve Linux**

```bash
cp .env.example .env
```

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

`.env` dosyasını açın ve aşağıdaki değerleri düzenleyin. Bu dosyayı proje arşivine veya Git deposuna eklemeyin.

| Değişken | Yerel kurulumda kullanımı |
| --- | --- |
| `POSTGRES_PASSWORD` | İlk başlatmadan önce veritabanı için kendinize özgü bir parola belirleyin. |
| `DEMO_PASSWORD` | Örnek personel hesapları için en az 6 karakterlik bir parola belirleyin. |
| `JWT_SECRET` | Oturumları imzalamak için uzun ve rastgele bir değer kullanın. Geliştirme ortamında boş bırakırsanız sunucu her açılışta yeni bir anahtar üretir ve yeniden giriş gerekir. |

### Servisleri başlatma

```bash
docker compose up --build -d --wait
docker compose ps
```

Sunucu açılırken Alembic veritabanı şemasını günceller ve uygulama projedeki harita verilerini içe aktarır. Varsayılan kurulumda web arayüzü `5180`, API `8010`, PostgreSQL `55432` numaralı bağlantı noktasını kullanır.

[Ana sayfa](http://localhost:5180/) · [Arıza bildir](http://localhost:5180/bildir) · [Personel girişi](http://localhost:5180/giris) · [API belgeleri](http://localhost:8010/docs) · [Servis durumu](http://localhost:8010/api/v1/ready)

### Demo hesapları

Personel panellerini denemek için servisler hazır olduğunda aşağıdaki komutu bir kez çalıştırın.

```bash
docker compose exec backend python -m app.scripts.seed_demo
```

[Demo betiği](backend/app/scripts/seed_demo.py) boş bir veritabanında 9 personel hesabı ve 84 örnek bildirim oluşturur. Ekran görüntüleri ek test kayıtları da içerdiği için ilk kurulumdaki sayılar farklı olabilir.

| Rol | Örnek personel | Giriş adresi |
| --- | --- | --- |
| Yönetici (Admin) | Hakan Aşan | `admin@bisikletim.test` |
| Bakım sorumlusu (Supervisor) | Ece Örnek | `supervisor@bisikletim.test` |
| Saha personeli (Worker) | Mert Örnek | `worker4@bisikletim.test` |

Demo hesaplarının başlangıç parolası, kurulumda belirlediğiniz `DEMO_PASSWORD` değeridir. Betiği tekrar çalıştırmak mevcut parolaları değiştirmez. Örneği denemek için önce Ece Örnek hesabıyla Mert Örnek’e bir görev atayın. Ardından çıkış yapıp Mert Örnek hesabıyla görevi açın. İşin son kontrolü için tekrar bakım sorumlusu hesabına geçin.

### Servis yönetimi

Servisleri durdurmak için `docker compose stop`, yeniden başlatmak için `docker compose start` kullanın. Açılışta sorun yaşarsanız `docker compose logs --tail=100 backend` komutuyla sunucu kayıtlarını inceleyin. Veritabanı Docker biriminde, fotoğraflar `backend/uploads/` klasöründe saklanır.

## Teknik yapı

| Katman | Teknolojiler | Görevi |
| --- | --- | --- |
| [Web arayüzü](frontend/src/) | React, TypeScript, Vite, Tailwind CSS | Mobil ve masaüstü ekranlarda formları ve role göre değişen panelleri sunar. |
| [Harita](frontend/src/Map.tsx) ve [grafikler](frontend/src/Chart.tsx) | Leaflet, GeoJSON, Recharts | Altyapı katmanlarını, bildirim konumlarını ve bakım istatistiklerini görselleştirir. |
| [Uygulama sunucusu](backend/app/main.py) | Python 3.12, FastAPI, Pydantic | `/api/v1` üzerinden istekleri doğrular, erişim yetkilerini ve durum geçişlerini denetler. |
| [Veri modeli](backend/app/models.py) | PostgreSQL 17, SQLAlchemy, Alembic | Bildirim, görev, personel ve bakım geçmişi arasındaki ilişkileri saklar. |

Sunucu, personel işlemlerinde rol yetkilerini denetler ve saha çalışanının yalnızca kendi görevlerine erişmesine izin verir. Durum değişikliği ile geçmiş kaydı aynı veritabanı işlemi içinde yazılır. [Fotoğraf servisi](backend/app/storage.py) JPEG, PNG ve WebP dosyalarını doğrular, EXIF bilgilerini temizler ve görselleri özel bir klasöre kaydeder. Varsayılan boyut sınırı fotoğraf başına 5 MB’tır.

### Harita verileri ve kapsam

- **Bisiklet yolları** İzmir Büyükşehir Belediyesinin [Bisiklet Altyapı Haritası](https://acikveri.bizizmir.com/tr/dataset/bisiklet-altyapi-haritasi) verisinden alınmıştır. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) lisanslı dosyadaki 50 yol kaydının geometrilerinden hesaplanan toplam uzunluk yaklaşık 108 km’dir.
- **Park ve tamir noktaları** İzmir Körfezi çevresindeki [OpenStreetMap verilerinden](data/processed/izmir-osm.geojson) seçilen 25 park alanı ve 1 tamir istasyonunu kapsar. Harita altlığı ve noktalar © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Ana sayfadaki sayılar projeye aktarılan kayıtları gösterir. İzmir’in güncel altyapı envanterinin tamamını kapsamaz. Harita altlığının yüklenmesi için internet bağlantısı gerekir.

### Testler ve belgeler

Pytest, yetkilendirme ve iş akışı kurallarını `bike_test` veritabanında sınar. Playwright, bildirimden bakım onayına kadar tarayıcıdaki işlemleri `bike_e2e` veritabanında doğrular. Test ortamını hazırlamak ve komutları çalıştırmak için [test rehberini](docs/TESTING.md) izleyin.

[Türkçe proje raporu](docs/PROJECT_REPORT_TR.md) · [Sunum senaryosu](docs/DEMO_GUIDE.md) · [Sistem mimarisi](docs/ARCHITECTURE.md) · [Veritabanı şeması](docs/DATABASE.md) · [Veri kaynakları](docs/DATA_SOURCES.md)

## Proje ekibi

| Ad Soyad | Öğrenci Numarası |
| --- | --- |
| Ayşenur Sağlam | 2022469242 |
| Mustafa Uzunkaya | 2022469174 |
| Umut Çini | 2023469072 |
