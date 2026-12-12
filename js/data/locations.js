/**
 * ============================================================================
 *  GeoStrand — Konum (Seviye) Veri Tablosu — 30 gerçek konum, 6 kıta
 * ============================================================================
 *  Oyuncu her seviyede bu konumlardan birine "düşer". Haritadaki nesneler
 *  ipucu verir; bazıları ancak ileri kademelerde açılır (Config → PROGRESSION):
 *    🌳 Ağaç          → bitki örtüsü         (iklim)
 *    🟫 Toprak        → toprak tipi          (iklim)
 *    📏 Güneş çubuğu  → öğle gölgesi         (yarım küre + enlem; otomatik hesap)
 *    📡 Yükselti ölçer→ yükselti + eğim      (yer şekli; Bölge 3'ten itibaren)
 *    🐾 Hayvan izleri → yaban hayatı         (kıta; Bölge 5'ten itibaren)
 *
 *  ALANLAR:
 *    hemisphere : 'KUZEY' | 'GUNEY'
 *    latitude   : mutlak enlem (0–90)
 *    lon        : boylam (doğu +, batı −) — yalnızca kurtuluş haritasında işaret için
 *    climate    : climates.js anahtarı
 *    landform   : 'OVA' | 'PLATO' | 'DAG'  (harita da buna göre çizilir)
 *    elevation  : yükselti (m)
 *    continent  : continents.js anahtarı
 *    treeStyle  : 'broadleaf' | 'palm' | 'cactus' | 'olive' | 'conifer' | 'shrub' | 'acacia'
 *    clues      : tree / soil / fauna → {tags: 3 anahtar kelime, text: en fazla 6 kelime}
 *
 *  Bilinçli eşleştirmeler (öğretici karşılaştırma için):
 *    • Mumbai (ova) ↔ Pune (Dekkan Platosu): aynı iklim, aynı enlem, farklı yer şekli
 *    • Kahire (çölde ova: Nil'in alüvyonu) ↔ Tassili (çölde plato)
 *    • Amazon 3° G ↔ Kuala Lumpur 3° K: gölge çok kısa, yönü farklı
 *    • Akdeniz iklimi 4 kıtada: Antalya, Madrid, Cape Town, Perth (+ Atlas dağları)
 * ============================================================================
 */
(function (GS) {
  'use strict';

  // İlk katalog, önceki Android sürümleriyle ortak çevrim içi turlar için korunur.
  GS.RANKED_LOCATIONS = [
    // ------------------------------------------------------------ EKVATORAL
    {
      id: 'amazon', name: 'Amazon Havzası (Manaus), Brezilya',
      hemisphere: 'GUNEY', latitude: 3, lon: -60.0, climate: 'EKVATORAL', landform: 'OVA', elevation: 90, continent: 'GUNEY_AMERIKA',
      treeStyle: 'broadleaf', soilColor: 0xb5562e,
      clues: {
        tree: { tags: ['Hep yeşil', 'Çok katlı', 'Sarmaşıklı'], text: 'Sık, geniş yapraklı orman.' },
        soil: { tags: ['Kırmızı', 'Killi', 'Islak'], text: 'Yağmur besinleri yıkamış.' },
        fauna: { tags: ['Pembe yunus', 'Tukan', 'Jaguar'], text: 'Nehirde pembe bir yunus.' },
      },
    },
    {
      id: 'kualalumpur', name: 'Kuala Lumpur (Klang Vadisi), Malezya',
      hemisphere: 'KUZEY', latitude: 3, lon: 101.7, climate: 'EKVATORAL', landform: 'OVA', elevation: 60, continent: 'ASYA',
      treeStyle: 'broadleaf', soilColor: 0xa9502d,
      clues: {
        tree: { tags: ['Hep yeşil', 'Yağ palmiyesi', 'Sık orman'], text: 'Orman ve palmiye bahçeleri.' },
        soil: { tags: ['Kırmızı', 'Killi', 'Islak'], text: 'Her gün sağanak yağıyor.' },
        fauna: { tags: ['Malaya tapiri', 'Gergedan kuşu', 'Makak'], text: 'Siyah-beyaz tapir izleri.' },
      },
    },

    // ------------------------------------------------------------ ÇÖL
    {
      id: 'tassili', name: "Tassili n'Ajjer Platosu, Cezayir",
      hemisphere: 'KUZEY', latitude: 25, lon: 8.5, climate: 'COL', landform: 'PLATO', elevation: 1500, continent: 'AFRIKA',
      treeStyle: 'acacia', soilColor: 0xd9a868,
      clues: {
        tree: { tags: ['Akasya', 'Sahra servisi', 'Çok seyrek'], text: 'Kayalar arasında tek tük ağaç.' },
        soil: { tags: ['Kum', 'Kaya', 'Kupkuru'], text: 'Rüzgâr kayaları oymuş.' },
        fauna: { tags: ['Fennek tilkisi', 'Deve', 'Kertenkele'], text: 'Büyük kulaklı tilki izi.' },
      },
    },
    {
      id: 'kahire', name: 'Kahire (Nil Deltası), Mısır',
      hemisphere: 'KUZEY', latitude: 30, lon: 31.2, climate: 'COL', landform: 'OVA', elevation: 23, continent: 'AFRIKA',
      treeStyle: 'palm', soilColor: 0x4d3c2c,
      clues: {
        tree: { tags: ['Hurma', 'Nehir kıyısı', 'Tarla'], text: 'Nehir boyunca yeşil şerit.' },
        soil: { tags: ['Alüvyon', 'Koyu', 'Verimli'], text: 'Nehrin getirdiği kara mil.' },
        fauna: { tags: ['Deve', 'İbis kuşu', 'Manda'], text: 'Tarlada çalışan mandalar.' },
      },
    },
    {
      id: 'atacama', name: 'Atacama Çölü (Calama), Şili',
      hemisphere: 'GUNEY', latitude: 22, lon: -68.9, climate: 'COL', landform: 'PLATO', elevation: 2260, continent: 'GUNEY_AMERIKA',
      treeStyle: 'cactus', soilColor: 0xc9a98a,
      clues: {
        tree: { tags: ['Kaktüs', 'Dikenli', 'Seyrek'], text: 'Yaprak yerine diken var.' },
        soil: { tags: ['Çakıl', 'Tuz kabuğu', 'Kupkuru'], text: 'Yıllardır yağmur yağmamış.' },
        fauna: { tags: ['Vikunya', 'Lama', 'Flamingo'], text: 'Tuz gölünde pembe flamingolar.' },
      },
    },

    // ------------------------------------------------------------ AKDENİZ
    {
      id: 'antalya', name: 'Antalya Ovası, Türkiye',
      hemisphere: 'KUZEY', latitude: 37, lon: 30.7, climate: 'AKDENIZ', landform: 'OVA', elevation: 40, continent: 'ASYA',
      treeStyle: 'olive', soilColor: 0xa8432a,
      clues: {
        tree: { tags: ['Zeytin', 'Kızılçam', 'Maki'], text: 'Sert, parlak yapraklı çalılar.' },
        soil: { tags: ['Kırmızı', 'Kireçli', 'Yazın kuru'], text: 'Terra rossa toprağı.' },
        fauna: { tags: ['Caretta caretta', 'Keklik', 'Yaban keçisi'], text: 'Kumsalda kaplumbağa izleri.' },
      },
    },
    {
      id: 'madrid', name: 'Madrid (İber Meseta Platosu), İspanya',
      hemisphere: 'KUZEY', latitude: 40, lon: -3.7, climate: 'AKDENIZ', landform: 'PLATO', elevation: 650, continent: 'AVRUPA',
      treeStyle: 'olive', soilColor: 0x9a6a44,
      clues: {
        tree: { tags: ['Pırnal meşesi', 'Zeytin', 'Kuru ot'], text: 'Seyrek meşeler, sarı otlar.' },
        soil: { tags: ['Kahverengi', 'Kireçli', 'Yazın kuru'], text: 'Yazın çatlamış toprak.' },
        fauna: { tags: ['İber vaşağı', 'Toy kuşu', 'Yaban domuzu'], text: 'Püsküllü kulaklı kedi izi.' },
      },
    },
    {
      id: 'capetown', name: 'Cape Town (Cape Flats), Güney Afrika',
      hemisphere: 'GUNEY', latitude: 34, lon: 18.4, climate: 'AKDENIZ', landform: 'OVA', elevation: 30, continent: 'AFRIKA',
      treeStyle: 'shrub', soilColor: 0xb8a07a,
      clues: {
        tree: { tags: ['Fynbos', 'Sert yaprak', 'Kokulu'], text: 'Makiye benzeyen çalılık.' },
        soil: { tags: ['Kumlu', 'Fakir', 'Yazın kuru'], text: 'Yağmur kışın geliyor.' },
        fauna: { tags: ['Afrika pengueni', 'Babun', 'Fok'], text: 'Kıyıda penguenler var!' },
      },
    },
    {
      id: 'atlas', name: 'Atlas Dağları (Ifrane), Fas',
      hemisphere: 'KUZEY', latitude: 33, lon: -5.1, climate: 'AKDENIZ', landform: 'DAG', elevation: 1650, continent: 'AFRIKA',
      treeStyle: 'conifer', soilColor: 0x7d5a3c,
      clues: {
        tree: { tags: ['Atlas sediri', 'Pırnal meşesi', 'Yamaç'], text: 'Dağ yamacında sedir ormanı.' },
        soil: { tags: ['Kahverengi', 'Taşlı', 'İnce'], text: 'Yamaçta ince, taşlı toprak.' },
        fauna: { tags: ['Berberi maymunu', 'Kartal', 'Yaban domuzu'], text: 'Ağaçta kuyruksuz maymunlar.' },
      },
    },
    {
      id: 'perth', name: 'Perth (Swan Kıyı Ovası), Avustralya',
      hemisphere: 'GUNEY', latitude: 32, lon: 115.9, climate: 'AKDENIZ', landform: 'OVA', elevation: 20, continent: 'OKYANUSYA',
      treeStyle: 'olive', soilColor: 0xc9ab7d,
      clues: {
        tree: { tags: ['Okaliptüs', 'Banksia', 'Sert yaprak'], text: 'Kokulu, sert yapraklı ağaçlar.' },
        soil: { tags: ['Kumlu', 'Fakir', 'Yazın kuru'], text: 'Kış yağmurlarıyla yeşeriyor.' },
        fauna: { tags: ['Kanguru', 'Emu', 'Kara kuğu'], text: 'Gölde siyah kuğular.' },
      },
    },

    // ------------------------------------------------------------ MUSON
    {
      id: 'mumbai', name: 'Mumbai (Kıyı Ovası), Hindistan',
      hemisphere: 'KUZEY', latitude: 19, lon: 72.9, climate: 'MUSON', landform: 'OVA', elevation: 14, continent: 'ASYA',
      treeStyle: 'broadleaf', soilColor: 0x4a3b30,
      clues: {
        tree: { tags: ['Tik', 'Bambu', 'Yaprak döken'], text: 'Kurak mevsimde yaprak döker.' },
        soil: { tags: ['Koyu', 'Killi', 'Çeltik'], text: 'Yağmurda çamura dönüyor.' },
        fauna: { tags: ['Langur', 'Tavus kuşu', 'Manda'], text: 'Yolda tavus kuşu dolaşıyor.' },
      },
    },
    {
      id: 'pune', name: 'Pune (Dekkan Platosu), Hindistan',
      hemisphere: 'KUZEY', latitude: 18, lon: 73.9, climate: 'MUSON', landform: 'PLATO', elevation: 560, continent: 'ASYA',
      treeStyle: 'broadleaf', soilColor: 0x2f2a26,
      clues: {
        tree: { tags: ['Tik', 'Yaprak döken', 'Seyrek'], text: 'Kurakta çıplak kalan ağaçlar.' },
        soil: { tags: ['Kara toprak', 'Bazalt', 'Pamuk'], text: 'Lavdan oluşmuş kara toprak.' },
        fauna: { tags: ['Hint antilobu', 'Tavus kuşu', 'Kobra'], text: 'Bozkırda antilop sürüsü.' },
      },
    },
    {
      id: 'darjeeling', name: 'Darjeeling (Himalayalar), Hindistan',
      hemisphere: 'KUZEY', latitude: 27, lon: 88.3, climate: 'MUSON', landform: 'DAG', elevation: 2040, continent: 'ASYA',
      treeStyle: 'broadleaf', soilColor: 0x5a4632,
      clues: {
        tree: { tags: ['Çay bahçesi', 'Ormangülü', 'Bulut ormanı'], text: 'Yamaçta basamaklı çay bahçeleri.' },
        soil: { tags: ['Kahverengi', 'Asidik', 'Basamaklı'], text: 'Toprak setlerle tutulmuş.' },
        fauna: { tags: ['Kızıl panda', 'Yak', 'Kartal'], text: 'Ağaçta kızıl bir panda!' },
      },
    },
    {
      id: 'darwin', name: 'Darwin (Kıyı Ovası), Avustralya',
      hemisphere: 'GUNEY', latitude: 12, lon: 130.8, climate: 'MUSON', landform: 'OVA', elevation: 30, continent: 'OKYANUSYA',
      treeStyle: 'broadleaf', soilColor: 0xa14a2a,
      clues: {
        tree: { tags: ['Okaliptüs', 'Mangrov', 'Palmiye'], text: 'Kıyıda mangrov ormanı.' },
        soil: { tags: ['Kırmızı', 'Laterit', 'Su basmış'], text: 'Yağmur mevsiminde göllenmiş.' },
        fauna: { tags: ['Kanguru', 'Timsah', 'Kakadu'], text: 'Zıplayan bir hayvanın izleri.' },
      },
    },

    // ------------------------------------------------------------ SERT KARASAL
    {
      id: 'yakutsk', name: 'Yakutsk (Lena Ovası), Rusya',
      hemisphere: 'KUZEY', latitude: 62, lon: 129.7, climate: 'SERT_KARASAL', landform: 'OVA', elevation: 100, continent: 'ASYA',
      treeStyle: 'conifer', soilColor: 0x8c8a86,
      clues: {
        tree: { tags: ['İğne yaprak', 'Karaçam', 'Tayga'], text: 'Koni biçimli, karlı ağaçlar.' },
        soil: { tags: ['Gri', 'Asidik', 'Altı donmuş'], text: 'Podzol; derinde permafrost.' },
        fauna: { tags: ['Yakut atı', 'Ren geyiği', 'Samur'], text: 'Kalın tüylü küçük atlar.' },
      },
    },
    {
      id: 'altay', name: 'Altay Dağları, Rusya',
      hemisphere: 'KUZEY', latitude: 50, lon: 87.0, climate: 'SERT_KARASAL', landform: 'DAG', elevation: 2000, continent: 'ASYA',
      treeStyle: 'conifer', soilColor: 0x6e6a62,
      clues: {
        tree: { tags: ['Sibirya sediri', 'Karaçam', 'Kayalık'], text: 'Dik yamaçta iğne yapraklılar.' },
        soil: { tags: ['Taşlı', 'İnce', 'Donmuş'], text: 'Kayalar arasında ince toprak.' },
        fauna: { tags: ['Kar leoparı', 'Dağ keçisi', 'Kartal'], text: 'Karda iri pençe izleri.' },
      },
    },
    {
      id: 'tura', name: 'Orta Sibirya Platosu (Tura), Rusya',
      hemisphere: 'KUZEY', latitude: 64, lon: 100.2, climate: 'SERT_KARASAL', landform: 'PLATO', elevation: 600, continent: 'ASYA',
      treeStyle: 'conifer', soilColor: 0x7f7c76,
      clues: {
        tree: { tags: ['Karaçam', 'Tayga', 'Seyrek'], text: 'Uçsuz bucaksız karaçam ormanı.' },
        soil: { tags: ['Podzol', 'Gri', 'Permafrost'], text: 'Altı donmuş, gri toprak.' },
        fauna: { tags: ['Ren geyiği', 'Boz ayı', 'Samur'], text: 'Kocaman ayı pençesi izi.' },
      },
    },

    // ------------------------------------------------------------ TUNDRA
    {
      id: 'kanada', name: 'Baker Lake (Kıyı Ovası), Kanada',
      hemisphere: 'KUZEY', latitude: 64, lon: -96.0, climate: 'TUNDRA', landform: 'OVA', elevation: 20, continent: 'KUZEY_AMERIKA',
      treeStyle: 'shrub', soilColor: 0x5b5246,
      clues: {
        tree: { tags: ['Ağaç yok', 'Yosun', 'Liken'], text: 'Bitkiler yere yapışık.' },
        soil: { tags: ['Bataklık', 'Sığ', 'Permafrost'], text: 'Hemen altı donmuş.' },
        fauna: { tags: ['Misk öküzü', 'Karibu', 'Kutup tilkisi'], text: 'Uzun tüylü, boynuzlu sürü.' },
      },
    },
    {
      id: 'brooks', name: 'Brooks Sıradağları, Alaska (ABD)',
      hemisphere: 'KUZEY', latitude: 68, lon: -152.0, climate: 'TUNDRA', landform: 'DAG', elevation: 1400, continent: 'KUZEY_AMERIKA',
      treeStyle: 'shrub', soilColor: 0x6a6258,
      clues: {
        tree: { tags: ['Ağaç yok', 'Liken', 'Cüce söğüt'], text: 'Yamaçta yalnız alçak bitkiler.' },
        soil: { tags: ['Taşlı', 'Sığ', 'Permafrost'], text: 'Çakıllı, donmuş yamaç.' },
        fauna: { tags: ['Dall koyunu', 'Boz ayı', 'Kar tavşanı'], text: 'Kayalıkta beyaz dağ koyunları.' },
      },
    },
  ];

  GS.LOCATIONS = [
    ...GS.RANKED_LOCATIONS,

    // ------------------------------------------------------------ EKVATORAL
    {
      id: 'sungei-buloh', name: 'Sungei Buloh Sulak Alanı, Singapur',
      hemisphere: 'KUZEY', latitude: 1, lon: 103.7, climate: 'EKVATORAL', landform: 'OVA', elevation: 3, continent: 'ASYA',
      treeStyle: 'broadleaf', soilColor: 0x554434,
      clues: {
        tree: { tags: ['Mangrov', 'Hava kökü', 'Hep yeşil'], text: 'Kökler çamurun üstüne çıkmış.' },
        soil: { tags: ['Çamur', 'Islak', 'Gelgit'], text: 'Gelgitte çamur suyla örtülüyor.' },
        fauna: { tags: ['Çamur zıpzıpı', 'Yengeç', 'Balıkçıl'], text: 'Çamurun üzerinde bir balık.' },
      },
    },
    {
      id: 'kisangani', name: 'Kongo Havzası (Kisangani), Kongo DC',
      hemisphere: 'KUZEY', latitude: 1, lon: 25.2, climate: 'EKVATORAL', landform: 'OVA', elevation: 415, continent: 'AFRIKA',
      treeStyle: 'broadleaf', soilColor: 0xa54d32,
      clues: {
        tree: { tags: ['Hep yeşil', 'Geniş yaprak', 'Sarmaşık'], text: 'Sarmaşıklar ağaç gövdelerine tırmanmış.' },
        soil: { tags: ['Kızıl', 'Killi', 'Nemli'], text: 'Yoğun yağış toprağı yıkıyor.' },
        fauna: { tags: ['Gri papağan', 'Orman fili', 'Maymun'], text: 'Dalların arasında gri papağan.' },
      },
    },

    // ------------------------------------------------------------ ÇÖL
    {
      id: 'badwater', name: 'Badwater Havzası (Ölüm Vadisi), ABD',
      hemisphere: 'KUZEY', latitude: 36, lon: -116.8, climate: 'COL', landform: 'OVA', elevation: -86, continent: 'KUZEY_AMERIKA',
      treeStyle: 'shrub', soilColor: 0xd4c5ac,
      clues: {
        tree: { tags: ['Çöl çalısı', 'Küçük yaprak', 'Seyrek'], text: 'Havzanın kenarında seyrek çalılar.' },
        soil: { tags: ['Tuz kabuğu', 'Beyaz', 'Kurumuş'], text: 'Buharlaşma beyaz tuz kabuğu bırakmış.' },
        fauna: { tags: ['Koyot', 'Kuzgun', 'Çöl koyunu'], text: 'Kumda koyot pençeleri.' },
      },
    },
    {
      id: 'simpson', name: 'Simpson Çölü (Poeppel Köşesi), Avustralya',
      hemisphere: 'GUNEY', latitude: 26, lon: 138.0, climate: 'COL', landform: 'OVA', elevation: 50, continent: 'OKYANUSYA',
      treeStyle: 'acacia', soilColor: 0xb86845,
      clues: {
        tree: { tags: ['Spinifeks', 'Sert ot', 'Seyrek'], text: 'Sert otlar kumulları tutuyor.' },
        soil: { tags: ['Kızıl kum', 'Gevşek', 'Kuru'], text: 'Rüzgâr paralel kumullar biriktirmiş.' },
        fauna: { tags: ['Dingo', 'Kızıl kanguru', 'Varan'], text: 'Bir kumulun eteğinde dingo izi.' },
      },
    },

    // ------------------------------------------------------------ AKDENİZ
    {
      id: 'sacramento', name: 'Sacramento Vadisi (Chico), ABD',
      hemisphere: 'KUZEY', latitude: 40, lon: -121.8, climate: 'AKDENIZ', landform: 'OVA', elevation: 90, continent: 'KUZEY_AMERIKA',
      treeStyle: 'broadleaf', soilColor: 0x8f634b,
      clues: {
        tree: { tags: ['Meşe', 'Sarı ot', 'Seyrek'], text: 'Meşelerin çevresinde otlar sararmış.' },
        soil: { tags: ['Alüvyon', 'Kahverengi', 'Yazın kuru'], text: 'Akarsular vadide tortu biriktirmiş.' },
        fauna: { tags: ['Kaliforniya bıldırcını', 'Ağaçkakan', 'Yer sincabı'], text: 'Gövdedeki deliklere palamut doldurulmuş.' },
      },
    },
    {
      id: 'lacampana', name: 'La Campana (Kıyı Dağları), Şili',
      hemisphere: 'GUNEY', latitude: 33, lon: -71.1, climate: 'AKDENIZ', landform: 'DAG', elevation: 1100, continent: 'GUNEY_AMERIKA',
      treeStyle: 'palm', soilColor: 0x936b49,
      clues: {
        tree: { tags: ['Şili palmiyesi', 'Boldo', 'Yamaç'], text: 'Dağ yamacında Şili palmiyeleri.' },
        soil: { tags: ['Taşlı', 'İnce', 'Yazın kuru'], text: 'Yamaçta kuru ve taşlı toprak.' },
        fauna: { tags: ['And tilkisi', 'Degü', 'Şili kekliği'], text: 'Çalılıktan bir And tilkisi geçti.' },
      },
    },

    // ------------------------------------------------------------ MUSON
    {
      id: 'buriganga', name: 'Buriganga Taşkın Ovası (Dakka), Bangladeş',
      hemisphere: 'KUZEY', latitude: 24, lon: 90.4, climate: 'MUSON', landform: 'OVA', elevation: 8, continent: 'ASYA',
      treeStyle: 'broadleaf', soilColor: 0x655040,
      clues: {
        tree: { tags: ['Bambu', 'Çeltik', 'Geniş yaprak'], text: 'Su basan tarlada çeltik yetişiyor.' },
        soil: { tags: ['Mil', 'Islak', 'Alüvyon'], text: 'Nehir taşınca ince mil bırakmış.' },
        fauna: { tags: ['Balıkçıl', 'Yalıçapkını', 'Su mandası'], text: 'Kıyıdaki yalıçapkını suya dalıyor.' },
      },
    },
    {
      id: 'hue', name: 'Huế (Hương Nehri Ovası), Vietnam',
      hemisphere: 'KUZEY', latitude: 16, lon: 107.6, climate: 'MUSON', landform: 'OVA', elevation: 10, continent: 'ASYA',
      treeStyle: 'broadleaf', soilColor: 0x69523a,
      clues: {
        tree: { tags: ['Bambu', 'Çeltik', 'Nehir kıyısı'], text: 'Kıyıda bambu, ovada çeltik.' },
        soil: { tags: ['Alüvyon', 'Çamur', 'Su basmış'], text: 'Muson yağmuru ovayı suyla örtmüş.' },
        fauna: { tags: ['Balıkçıl', 'Manda', 'Kurbağa'], text: 'Çeltik tarlasında balıkçıl bekliyor.' },
      },
    },

    // ------------------------------------------------------------ SERT KARASAL
    {
      id: 'fairbanks', name: 'Tanana Vadisi (Fairbanks), Alaska (ABD)',
      hemisphere: 'KUZEY', latitude: 65, lon: -147.7, climate: 'SERT_KARASAL', landform: 'OVA', elevation: 130, continent: 'KUZEY_AMERIKA',
      treeStyle: 'conifer', soilColor: 0x56514a,
      clues: {
        tree: { tags: ['Kara ladin', 'Huş', 'Yosun'], text: 'Ladinlerin dibini yosun kaplamış.' },
        soil: { tags: ['Nemli', 'Torf', 'Yer yer donmuş'], text: 'Bazı kesimlerde alt tabaka donmuş.' },
        fauna: { tags: ['Amerikan sığını', 'Karibu', 'Kar tavşanı'], text: 'Islak kıyıda iri toynak izleri.' },
      },
    },
    {
      id: 'red-river', name: 'Kızıl Nehir Ovası (Winnipeg), Kanada',
      hemisphere: 'KUZEY', latitude: 50, lon: -97.1, climate: 'SERT_KARASAL', landform: 'OVA', elevation: 232, continent: 'KUZEY_AMERIKA',
      treeStyle: 'broadleaf', soilColor: 0x4a3b36,
      clues: {
        tree: { tags: ['Titrek kavak', 'Söğüt', 'Çayır'], text: 'Kavaklar çayırın kenarında sıralanmış.' },
        soil: { tags: ['Killi', 'Koyu', 'İnce tortu'], text: 'Eski buzul gölü kil bırakmış.' },
        fauna: { tags: ['Kanada kazı', 'Beyaz kuyruklu geyik', 'Koyot'], text: 'Nehir kıyısında Kanada kazları var.' },
      },
    },

    // ------------------------------------------------------------ TUNDRA
    {
      id: 'gruvefjellet', name: 'Gruvefjellet Platosu (Svalbard), Norveç',
      hemisphere: 'KUZEY', latitude: 78, lon: 15.7, climate: 'TUNDRA', landform: 'PLATO', elevation: 464, continent: 'AVRUPA',
      treeStyle: 'shrub', soilColor: 0x726d64,
      clues: {
        tree: { tags: ['Liken', 'Alçak bitki', 'Ağaç yok'], text: 'Açık kayalarda yalnızca alçak bitkiler.' },
        soil: { tags: ['Taşlı', 'İnce', 'Permafrost'], text: 'Taşların altında donmuş zemin.' },
        fauna: { tags: ['Kutup tilkisi', 'Svalbard ren geyiği', 'Kar tavuğu'], text: 'Karda küçük tilki pençeleri.' },
      },
    },
  ];
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
