import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 📉 Çizgi grafik {#line-graph}

Çizgi grafik, AdvantageScope'un varsayılan görünümüdür. Hem sürekli (sayısal) hem de ayrık alanları destekler.

<img src="/img/tab-reference/line-graph/line-graph-1.webp" alt="Çizgi grafik gösterimi" />

_Yukarıda İngilizce arayüz gösteriliyor._

## Görüntüleyici paneli {#viewer-pane}

Yakınlaştırmak için imleci ana grafiğin üzerine getirin ve yukarı veya aşağı kaydırın. `Shift` tuşunu basılı tutarken tıklayıp sürükleyerek bir aralık da seçebilirsiniz. Yatay kaydırma yaparak (desteklenen cihazlarda) veya grafik üzerinde tıklayıp sürükleyerek sola ve sağa hareket edebilirsiniz. Canlı bağlantıdayken sola kaydırmak mevcut zamandan kilidi açar, en sağa kadar kaydırmak ise tekrar mevcut zamana kilitler.

Grafiğe tıklayarak bir zaman seçebilir, sağ tıklayarak seçimi kaldırabilirsiniz. O andaki her alanın değeri göstergede görünür. Seçilen zaman tüm sekmeler arasında senkronize edilir; böylece aynı anı diğer görünümlerde de hızlıca bulabilirsiniz.

:::tip
Seçilen zaman ile imlecin üzerinde durduğu zaman arasındaki fark grafiğin üzerinde gösterilir, bu da zaman aralıklarını ölçmeyi kolaylaştırır. Zaman damgaları [Zaman Damgaları](/more-features/timestamps) tercihine göre biçimlendirilir.
:::

## Kontrol paneli {#control-pane}

Başlamak için bir alanı üç bölümden birine (sol, sağ veya ayrık) sürükleyin. X düğmesine tıklayarak bir alanı silebilir, göz simgesine tıklayarak veya alan adına çift tıklayarak geçici olarak gizleyebilirsiniz. Tüm alanları kaldırmak için eksen başlığının yanındaki üç noktaya ve ardından `Tümünü temizle` seçeneğine tıklayın. Alanların listedeki sırasını tıklayıp sürükleyerek değiştirebilirsiniz.

Her alanın rengini ve çizgi stilini renkli simgeye tıklayarak veya alan adına sağ tıklayarak özelleştirebilirsiniz.

Sayısal alanlar üç görüntüleme stilini destekler:

- **Basamaklı (Varsayılan):** Her değeri bir sonraki değişikliğe kadar sabit tutar.
- **Yumuşak:** Kaydedilen örnekleri doğrusal çizgilerle birleştirir.
- **Noktalar:** Kaydedilen her örneği ayrı bir nokta olarak çizer. Yalnızca değerler değiştiğinde veri yayınlayan kaynakların (varsayılan olarak NetworkTables gibi) yalnızca değerin değiştiği noktalarda işaret göstereceğini unutmayın.

Ayrık alanlar üç görüntüleme stilini destekler:

- **Çizgiler (Varsayılan):** Her değeri metin etiketiyle birlikte gölgeli yatay bir çubuk olarak gösterir.
- **Grafik:** Metin etiketleriyle birlikte basamaklı bir ikili/durum ana hattı çizer.
- **Örnekler:** Kaydedilen her örnek için dikey bir işaret çizer (değer değişiklikleri için tam boy işaretler, tekrarlanan değerler için daha kısa işaretler); böylece yayın sıklığını ve kopmaları kolayca fark edebilirsiniz.

:::tip
Robot modunu (otonom, teleop veya yardımcı) grafiğin üzerinde göstermek için “Ayrık alanlar”ın yanındaki üç noktaya tıklayıp “Robot modunu göster”i seçin.

<img src="/img/tab-reference/line-graph/line-graph-2.webp" alt="Robot modu katmanı" />

_Yukarıda İngilizce arayüz gösteriliyor._
:::

### Eksenleri ayarlama {#adjusting-axes}

Varsayılan olarak her eksen, aralığını görünür verilere göre ayarlar. Otomatik aralık belirlemeyi kapatıp aralığı mevcut minimum ve maksimum değerlerine kilitlemek için eksen başlığının yanındaki üç noktaya ve ardından `Ekseni kilitle` seçeneğine tıklayın. Aralığı manuel olarak ayarlamak için `Aralığı düzenle...` seçeneğini seçip istediğiniz değerleri girin.

<img src="/img/tab-reference/line-graph/line-graph-3.webp" alt="Eksen aralığını düzenleme" height="250" />

_Yukarıda İngilizce arayüz gösteriliyor._

### İntegral ve türev {#integration-and-differentiation}

AdvantageScope, değerlerin integralini veya türevini otomatik olarak alabilir. Zaman farkı her zaman saniye cinsinden ölçülür. Eksen başlığının yanındaki üç noktaya tıklayıp `Türevini al` veya `İntegralini al` seçeneğini seçin.

:::info
Türevler bitişik örneklerin [sonlu farkı](https://tr.wikipedia.org/wiki/Sonlu_fark) kullanılarak hesaplanır. İntegraller, görüntülenen eğrinin altında kalan alanı hesaplar: `Basamaklı` alanlar [sol Riemann integrali](https://en.wikipedia.org/wiki/Riemann_sum#Left_rule) (yinelenen örnekler atlansa bile kesin sonuç verir), `Yumuşak` ve `Noktalar` alanları ise [yamuk integrali](https://en.wikipedia.org/wiki/Trapezoidal_rule) kullanır.
:::

## Uyarılar {#alerts}

WPILib [uyarılar](https://docs.wpilib.org/tr/stable/docs/software/telemetry/persistent-alerts.html) API'sinden gelen verileri, uyarı grubunu “Ayrık alanlar” bölümüne sürükleyerek görselleştirebilirsiniz. Aşağıda örnek bir görselleştirme görebilirsiniz.

<img src="/img/tab-reference/line-graph/line-graph-4.webp" alt="Uyarılar görselleştirmesi" />

_Yukarıda İngilizce arayüz gösteriliyor._

## Komutlar {#commands}

WPILib Commands v3 `Scheduler` verilerini, loglanan `Scheduler` alanını “Ayrık alanlar” bölümüne sürükleyerek görselleştirebilirsiniz. Çalışan komutlar zaman çizelgesi blokları olarak çizilir; iç içe alt komutlar üst komutlarının içinde gruplanır ve her blok komutun adı ile mekanizma gereksinimleriyle etiketlenir. Gösterge, seçilen veya imlecin üzerinde durduğu andaki etkin komut sayısını gösterir.

<img src="/img/tab-reference/line-graph/line-graph-5.webp" alt="Komutlar görselleştirmesi" />

_Yukarıda İngilizce arayüz gösteriliyor._

Görselleştirmeyi özelleştirmek için renkli simgeye tıklayın veya alan adına sağ tıklayın:

- **Derinlik:** Komutları iç içe derinliğe göre filtreleyin (`Tümü`, `Yalnızca kökler`, `Derinlik 1`, `Derinlik 2` veya `Derinlik 3`).
- **Min. süre:** Seçilen eşikten daha kısa süren komutları gizleyin (`Yok`, `20 ms`, `50 ms`, `100 ms`, `250 ms`, `500 ms` veya `1 s`).
- **Gereksinimler:** Komutları `Tümü`, `Gereksinimli` veya `Gereksinimsiz` olarak filtreleyin.
- **Renk düzeni:** Komutları `Mekanizmaya göre` (tek mekanizmalı komutlar mekanizma başına tutarlı bir renk alırken, gereksinimi olmayan veya birden fazla gereksinimi olan komutlar nötr bir renk kullanır), `Derinliğe göre` veya `Çalışma sırasına göre` renklendirin.
- **Kenarlıkları göster:** Komut bloklarının etrafındaki kenarlıkları açıp kapatın (`Evet` veya `Hayır`).
- **Varsayılan komutlar:** Varsayılan komutları `Göster` veya `Gizle` olarak ayarlayın (gizlemek, varsayılan komutların alt komutlarını da hariç tutar).

Scheduler verilerini yayınlamak için `Scheduler.getDefault()` değerini periyodik olarak protobuf biçiminde loglayın:

<Tabs groupId="library">
<TabItem value="wpilib-java" label="WPILib (Java)" default>

```java
periodic() {
  Telemetry.log("Scheduler", Scheduler.getDefault());
}
```

</TabItem>
<TabItem value="advantagekit" label="AdvantageKit">

```java
periodic() {
  Logger.recordOutput("Scheduler", Scheduler.getDefault());
}
```

</TabItem>
</Tabs>
