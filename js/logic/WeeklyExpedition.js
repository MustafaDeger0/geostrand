/* Haftalık rota oyun saatine göre pazartesi günü değişir. */
(function (GS) {
  'use strict';

  const REWARD = 40;
  const ROUTES = [
    { title: 'Gölgenin Peşinde', summary: 'Ekvatora yakın kısa gölgeden kutuplara doğru uzayan gölgeye.',
      ids: ['kualalumpur', 'antalya', 'yakutsk'] },
    { title: 'İki Yarım Küre', summary: 'Kuzeye ve güneye düşen gölgeleri aynı rota üzerinde karşılaştır.',
      ids: ['amazon', 'kahire', 'capetown'] },
    { title: 'Gölge Cetveli', summary: 'Üç farklı enlemde gölge boyunun nasıl değiştiğini ölç.',
      ids: ['darwin', 'madrid', 'brooks'] },
  ];

  function plan(dateKey, hash, locations) {
    const day = new Date(dateKey + 'T12:00:00Z');
    day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
    const key = day.toISOString().slice(0, 10);
    const week = Math.floor(day.getTime() / 604800000);
    const route = ROUTES[((week % ROUTES.length) + ROUTES.length) % ROUTES.length];
    const steps = route.ids.map((id) => ({
      location: locations.find((loc) => loc.id === id),
      seed: hash('geostrand-weekly:' + key + ':' + id),
    }));
    return { key, title: route.title, summary: route.summary, steps, reward: REWARD };
  }

  GS.WeeklyExpedition = { plan, REWARD };
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
