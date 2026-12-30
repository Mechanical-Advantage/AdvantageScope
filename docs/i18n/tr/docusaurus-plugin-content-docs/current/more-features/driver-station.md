---
sidebar_position: 3
sidebar_label: "🎮 FIRST Driver Station"
---

# 🎮 _FIRST_ Driver Station {#first-driver-station}

AdvantageScope, canlı maç takibini ve maç sonrası log analizini kolaylaştırmak için [*FIRST*® Driver Station](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) ile sıkı bir entegrasyon sunar. Hem doğrudan _FIRST_ Driver Station içinde ([AdvantageScope Lite](/more-features/advantagescope-lite) aracılığıyla) hem de AdvantageScope masaüstü uygulamasında kullanabilirsiniz.

## Driver Station üzerinden AdvantageScope'a erişme {#accessing-from-ds}

[AdvantageScope Lite](/more-features/advantagescope-lite), _FIRST_ Driver Station ile birlikte gelir ve ayrı bir kurulum gerektirmez. Açmak için _FIRST_ Driver Station'daki ⚙️ simgesine tıklayıp **Open Log Viewer in Browser** seçeneğini seçin veya doğrudan `http://localhost:6768/ascope` adresine gidin.

<img src="/img/tutorials/taking-control-1.webp" alt="FIRST Driver Station üzerinden AdvantageScope Lite'ı açma" />

_FIRST_ Driver Station üzerinden başlatıldığında:

- AdvantageScope otomatik olarak Driver Station'a canlı bağlanır ve [varsayılan Driver Station düzeni](#default-layout) ile açılır.
- Kayıtlı Driver Station `.wpilog` dosyalarını `Dosya` > `Log aç...` menüsünden açabilir, harici Driver Station log dosyalarını ise pencereye sürükleyip bırakabilirsiniz.
- Düzeni istediğiniz zaman `Sekmeler` > `Varsayılan düzene sıfırla` menüsünden varsayılan haline döndürebilirsiniz.
- Arayüz dilini `Uygulama` > `Dili ayarla` altından değiştirebilirsiniz; Driver Station'daki **İngilizceyi zorla** ayarı etkinse bu ayar otomatik olarak geçerli olur.

## Masaüstü uygulamasını kullanma {#desktop-application}

AdvantageScope masaüstü uygulaması hem canlı Driver Station verilerini hem de kayıtlı Driver Station loglarını tam olarak destekler:

- _FIRST_ Driver Station ile aynı bilgisayarda çalışırken, herhangi bir yapılandırma yapmadan canlı DS tanılama verilerini almak için `Dosya` > `Driver Station'a bağlan` seçeneğine tıklayın (veya macOS'ta `Ctrl+Option+Shift+K` / Windows ve Linux'ta `Ctrl+Alt+Shift+K` tuşlarına basın).
- _FIRST_ Driver Station'a canlı bağlandığınızda veya kaydettiği bir `.wpilog` dosyasını açtığınızda AdvantageScope, varsayılan Driver Station düzenine sahip ayrı bir pencere kullanmayı (veya mevcut bir DS düzeni penceresini yeniden kullanmayı) otomatik olarak önerir.
- Herhangi bir masaüstü penceresini `Dosya` > `DS düzenine sıfırla` seçeneğiyle manuel olarak Driver Station düzenine geçirebilirsiniz.
- Driver Station loglarını `Dosya` > `Yeni log ekle...` üzerinden otomatik zaman damgası hizalamasıyla robot `.wpilog` dosyalarıyla birleştirebilir, böylece robot telemetrisini ağ metrikleri, akü voltajı veya FMS olaylarıyla doğrudan karşılaştırabilirsiniz. Adım adım anlatım için 🕹️ [Kontrolü ele alma](/tutorials/taking-control) rehberine göz atın.

## Varsayılan Driver Station düzeni {#default-layout}

Yerleşik Driver Station düzeni, _FIRST_ Driver Station'ın kaydettiği alanlara göre önceden yapılandırılmış sekmeler içerir. Her sekme, yaygın sinyaller için kolay okunur takma adlar kullanır.

:::tip
Bazı sekmeler, başlangıç görünümünü sade tutmak için **varsayılan olarak gizli** ek tanılama alanları içerir. Gizli bir alanı görünür yapmak için kaynak listesinde yanındaki göz simgesine tıklayın.
:::

### Genel bakış {#overview}

**Genel bakış** sekmesi, maç boyunca robotun genel sağlığını özetleyen bir 📉 [Çizgi grafik](/tab-reference/line-graph) görünümüdür. Sol eksende akü voltajı (`0–20 V`), sağ eksende ise robot CPU kullanımı (`%0–100`) gösterilir. Alt kısımdaki ayrık alanlar robot durumunu, voltaj düşüşlerini (brownout), watchdog hatalarını, acil durdurmaları (E-Stop), FMS bağlantı durumunu ve önem derecesine göre gruplanmış aktif Driver Station uyarılarını vurgular.

<img src="/img/more-features/driver-station/tr/driver-station-1.webp" alt="Varsayılan Driver Station düzenindeki Genel bakış sekmesi" />

### Konsol {#console}

**Konsol** sekmesi, `DS:/Dscomm/Console` alanına bağlı bir 💬 [Konsol](/tab-reference/console) görünümüdür ve robot konsol çıktısıyla Driver Station olay mesajlarını gösterir. [ANSI kaçış dizileri](/tab-reference/console#ansi-formatting) için tam desteğin yanı sıra uyarı ve hata vurgulama varsayılan olarak etkindir. Herhangi bir satıra tıkladığınızda tüm sekmelerdeki senkronize zaman çizelgesi o zaman damgasına atlar.

<img src="/img/more-features/driver-station/tr/driver-station-2.webp" alt="Varsayılan Driver Station düzenindeki Konsol sekmesi" />

### Güç {#power}

**Güç** sekmesi, güç tüketimi ve voltaj kararlılığına odaklanan bir 📉 [Çizgi grafik](/tab-reference/line-graph) görünümüdür. Sol eksende akü voltajı (`0–20 V`), sağ eksende ise 24 ayrı güç dağıtım kanalının akımları (`0–80 A`) yer alır; alt kısımda voltaj düşüşleri ve yüksek voltajlı akü uyarıları için ayrık göstergeler bulunur.

<img src="/img/more-features/driver-station/tr/driver-station-3.webp" alt="Varsayılan Driver Station düzenindeki Güç sekmesi" />

### İletişim {#communication}

**İletişim** sekmesi, Driver Station, robot, radyo ve FMS arasındaki ağ sağlığını analiz etmek için kullanılan bir 📉 [Çizgi grafik](/tab-reference/line-graph) görünümüdür. Sol eksende paket gidiş-dönüş süresi (`ms`), sağ eksende kayıp paketler çizilir; alt kısımdaki ayrık şeritler TCP robot bağlantısını, robot kodunun hazır olup olmadığını ve FMS bağlantısını takip eder. FMS gidiş-dönüş süresi, FMS kayıp paketleri ve robot/radyo/FMS ping erişilebilirliği de önceden yüklüdür ve varsayılan olarak gizlidir.

<img src="/img/more-features/driver-station/tr/driver-station-4.webp" alt="Varsayılan Driver Station düzenindeki İletişim sekmesi" />

### Sistem {#system}

**Sistem** sekmesi, hem robot denetleyicisindeki hem de Driver Station bilgisayarındaki işlemci ve bellek kaynaklarını izleyen bir 📉 [Çizgi grafik](/tab-reference/line-graph) görünümüdür. Sol eksende robot CPU, DS CPU ve DS bellek kullanımı (`%0–100`), sağ eksende ise robotun kullanılabilir RAM miktarı (`GB`) gösterilir. DS pil seviyesi ve robot boş depolama alanı önceden yüklüdür ve varsayılan olarak gizlidir.

<img src="/img/more-features/driver-station/tr/driver-station-5.webp" alt="Varsayılan Driver Station düzenindeki Sistem sekmesi" />

### CAN {#can}

**CAN** sekmesi, sol eksende **CAN veri yolu 0** ile **CAN veri yolu 4** arasındaki kullanım oranlarını (`%0–100`) gösteren bir 📉 [Çizgi grafik](/tab-reference/line-graph) görünümüdür. Yoğun mekanizma çalışması sırasında veri yolu doygunluğunu veya trafik sıçramalarını kolayca fark etmenizi sağlar.

<img src="/img/more-features/driver-station/tr/driver-station-6.webp" alt="Varsayılan Driver Station düzenindeki CAN sekmesi" />

### Joystickler {#joysticks}

**Joystickler** sekmesi, canlı veya kayıtlı kumanda girişlerini yeniden oynatmaya yarayan bir 🎮 [Joystickler](/tab-reference/joysticks) görünümüdür. 0 ve 1 numaralı yuvalar varsayılan olarak **Genel Joystick** (2–5 numaralı yuvalar ise **Yok**) şeklindedir; herhangi bir yuvayı Xbox veya PlayStation kumandası gibi belirli bir düzene geçirebilirsiniz.

<img src="/img/more-features/driver-station/tr/driver-station-7.webp" alt="Varsayılan Driver Station düzenindeki Joystickler sekmesi" />

### Akü istatistikleri {#battery-stats}

**Akü istatistikleri** sekmesi, logdaki tüm **etkin** dönemler boyunca akü voltajının dağılım histogramını (`0–20 V`, `0.5 V` adım boyutu) ve özet metriklerini gösteren bir 📊 [İstatistikler](/tab-reference/statistics) görünümüdür.

<img src="/img/more-features/driver-station/tr/driver-station-8.webp" alt="Varsayılan Driver Station düzenindeki Akü istatistikleri sekmesi" />

### Kullanım istatistikleri {#utilization-stats}

**Kullanım istatistikleri** sekmesi, **etkin** dönemler boyunca robot CPU ve DS CPU kullanımının dağılım histogramını (`%0–100`, `%5` adım boyutu) ve özet metriklerini gösteren bir 📊 [İstatistikler](/tab-reference/statistics) görünümüdür. **CAN veri yolu 0** ile **CAN veri yolu 4** arasındaki alanlar önceden yüklüdür ve varsayılan olarak gizlidir.

<img src="/img/more-features/driver-station/tr/driver-station-9.webp" alt="Varsayılan Driver Station düzenindeki Kullanım istatistikleri sekmesi" />
