# Docker ile çalıştırma

Bu klasör API ve PostgreSQL servislerini Docker Compose ile çalıştırır. PostgreSQL’in host portu yayınlanmaz. API yalnızca host üzerindeki 127.0.0.1:8080 adresine bağlanır; host Nginx bu adrese proxy geçebilir. Veritabanı vocardo_postgres_data adlı Docker volume’ünde kalıcıdır.

## İlk kurulum

1. .env.docker.example dosyasını .env adıyla kopyalayın ve örnek değerleri güncelleyin. .env Git ve Docker build context dışında tutulur.
2. Yerel PostgreSQL’den alınmış db-backup/Vocardo.dump dosyasını hazırlayın.
3. Önce yalnızca veritabanını başlatın:
   docker compose up -d db
4. Veriyi boş Docker veritabanına aktarın:
   docker compose exec -T db pg_restore -U vocardo -d Vocardo --no-owner --no-acl < db-backup/Vocardo.dump
5. API’yi oluşturup başlatın:
   docker compose up -d --build api
6. Durumu görmek için docker compose ps; uygulama kayıtlarını görmek için docker compose logs -f api kullanın.

API açılışında mevcut EF Core migration’ları uygulanır. İlk aktarımda önce dump’ı restore edip sonra API’yi başlatın. Böylece boş veritabanına API tarafından şema oluşturulup dump ile çakışmaz.

## Nginx yönlendirmesi

Host üzerinde çalışan Nginx’te ilgili site için proxy hedefi http://127.0.0.1:8080 olur. Nginx’in Host, X-Real-IP, X-Forwarded-For ve X-Forwarded-Proto başlıklarını API’ye iletmesi gerekir. HTTPS sertifikası Nginx’te sonlandırılır. Uygulamanın ASPNETCORE_FORWARDEDHEADERS_ENABLED ayarı bu proxy başlıklarını işler; API portu yalnızca loopback’te yayınlandığı için dış ağdan erişilemez.

## Veri kalıcılığı ve taşıma

docker compose down container’ları durdurur fakat veritabanı volume’ünü korur. docker compose down -v volume’ü ve içindeki veriyi siler; kullanmayın, ayrıca yedeğiniz olduğundan emin olun. Linux sunucuya aktarırken .env dosyasını güvenli yolla taşıyın, aynı dump’ı sunucudaki boş PostgreSQL container’ına restore edin ve ardından API’yi başlatın. .env dosyasını Git’e eklemeyin.
