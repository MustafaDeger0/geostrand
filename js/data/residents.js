/** Region residents describe everyday environmental problems, without naming the answer. */
(function (root) {
  'use strict';
  const LINES = {
    EKVATORAL: ['Yağmur neredeyse her gün yağıyor.', 'Yağmur patikaları aşındırıyor.'],
    COL: ['Öğle sıcağında çalışmak zor.', 'Rüzgâr kumu kapıya yığıyor.'],
    AKDENIZ: ['Yazın bahçemiz susuz kalıyor.', 'Yazın kuru otlar kolay tutuşuyor.'],
    MUSON: ['Yağışlı mevsimde yolları su basıyor.', 'Yağmur bastırınca tarlaya ulaşamıyoruz.'],
    SERT_KARASAL: ['Don başlayınca yollar kapanıyor.', 'Yazla kışın sıcaklık farkı büyük.'],
    TUNDRA: ['Toprak aylarca donmuş kalıyor.', 'Soğuk rüzgâr dışarıda çalışmayı zorlaştırıyor.'],
  };
  function dialogue(location, index = 0) {
    const lines = LINES[location.climate] || ['Hava işimizi zorlaştırıyor.'];
    const terrain = location.landform === 'PLATO' ? 'Kanyon geçidini kullan.'
      : location.landform === 'OVA' ? 'Köprü karşı kıyıya çıkar.' : 'Açık patikalardan yürü.';
    return { name: index ? 'Deniz' : 'Ada', text: lines[index % lines.length], tip: terrain };
  }

  const SURVEYS = {
    EKVATORAL: { title: 'Yağmur ölçümü', icon: '🌧️', reading: 'Yağmuru ölç', item: 'water' },
    COL: { title: 'Kuru zemin', icon: '☀️', reading: 'Nemi ölç', item: 'water' },
    AKDENIZ: { title: 'Sulama kaydı', icon: '💧', reading: 'Nemi ölç', item: 'water' },
    MUSON: { title: 'Su seviyesi', icon: '🌊', reading: 'Suyu ölç', item: 'water' },
    SERT_KARASAL: { title: 'Don ölçümü', icon: '🌡️', reading: 'Isıyı ölç', item: 'heat' },
    TUNDRA: { title: 'Donmuş zemin', icon: '❄️', reading: 'Isıyı ölç', item: 'heat' },
  };

  function survey(location, crossing, kind = 'station') {
    const route = crossing === 'river' ? 'Köprüyü kullan.'
      : crossing === 'canyon' ? 'Kanyon geçidini kullan.' : 'Mavi işareti izle.';
    if (kind === 'sample') return {
      kind, title: 'Yaprak kaydı', destination: 'Örnek noktasına git', route,
      seconds: 45, observation: 'tree', recovery: 10,
    };
    return {
      ...SURVEYS[location.climate], kind: 'station', destination: 'İstasyona git', route,
      seconds: 50, observation: 'soil',
    };
  }

  root.Residents = { dialogue, survey };
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
