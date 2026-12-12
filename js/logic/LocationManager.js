/**
 * ============================================================================
 *  GeoStrand — Konum Yöneticisi (LocationManager)
 * ============================================================================
 *  Seviyeleri karıştırılmış bir sırayla verir. Tüm konumlar bitince listeyi
 *  yeniden karıştırır.
 *
 *  ÇEŞİTLİLİK KURALLARI ("hep aynı" hissini önler):
 *    • Aynı konum, tüm liste bitmeden tekrar gelmez.
 *    • Aynı İKLİM arka arkaya iki kez gelmez (mümkünse).
 *    • Normal keşifte önceki oyunun ilk üç bölgesi ilk turun sonuna kalır.
 * ============================================================================
 */
(function (GS) {
  'use strict';

  const OPENING_SIZE = 3;
  const OPENING_KEY = 'geostrand-solo-opening';

  class SoloOpeningHistory {
    constructor(storage) {
      this.storage = storage;
      this.latest = null;
    }

    previousIds() {
      return this._read()?.ids ?? [];
    }

    recordFirst(id) {
      const run = { key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, ids: [id] };
      this._write(run);
      return run.key;
    }

    recordNext(key, id) {
      const run = this._read();
      // Daha yeni bir oyun açılmışsa eski sekme onun geçmişini değiştirmesin.
      if (run?.key !== key || run.ids.length >= OPENING_SIZE || run.ids.includes(id)) return;
      this._write({ key, ids: [...run.ids, id] });
    }

    _read() {
      if (this.storage) {
        try {
          const run = JSON.parse(this.storage.getItem(OPENING_KEY));
          if (typeof run?.key === 'string' && Array.isArray(run.ids)) {
            return { key: run.key, ids: [...new Set(run.ids.filter((id) => typeof id === 'string'))].slice(0, OPENING_SIZE) };
          }
          return null;
        } catch {
          // Bozuk kayıt veya kapalı depolama, yeni oyun açılmasını engellemez.
        }
      }
      return this.latest;
    }

    _write(run) {
      this.latest = run;
      try {
        this.storage?.setItem(OPENING_KEY, JSON.stringify(run));
      } catch {
        this.storage = null;
      }
    }
  }

  class LocationManager {
    /**
     * @param {object[]} locations GS.LOCATIONS
     * @param {() => number} [rng] Rastgele sayı üreteci (testte sabitlenebilir)
     * @param {SoloOpeningHistory} [history] Normal keşifte önceki açılış bölgeleri
     */
    constructor(locations, rng = Math.random, history = null) {
      if (!locations || locations.length === 0) throw new Error('En az bir konum gerekli.');
      this.pool = locations;
      this.rng = rng;
      this.history = history;
      this.runKey = null;
      this.queue = [];
      this.current = null;
      this.levelNumber = 0;   // Kaçıncı bölgedeyiz (1'den başlar)
      this.escapedCount = 0;  // Doğru tahminle kaçılan bölge sayısı
    }

    /** Sıradaki konuma geçer ve onu döndürür. */
    next() {
      if (this.queue.length === 0) this.queue = this._shuffledPool();
      this.current = this.queue.shift();
      this.levelNumber += 1;
      if (this.history && this.levelNumber <= OPENING_SIZE) {
        if (this.levelNumber === 1) this.runKey = this.history.recordFirst(this.current.id);
        else this.history.recordNext(this.runKey, this.current.id);
      }
      return this.current;
    }

    markEscaped() {
      this.escapedCount += 1;
    }

    /**
     * Yeni tur sırası. Her adımda, bir önceki iklimden FARKLI bir iklim seçilir;
     * seçim o iklimde kalan konum sayısıyla ağırlıklıdır (kalabalık iklimler
     * sona yığılmasın diye). Nadiren yine de çakışma kalırsa yeniden denenir.
     */
    _shuffledPool() {
      const previous = new Set(this.levelNumber === 0 ? this.history?.previousIds() : []);
      let best = null;
      for (let attempt = 0; attempt < 30; attempt++) {
        let order = this._buildOrder();
        if (previous.size) {
          const earlier = [];
          const later = [];
          for (const location of order) (previous.has(location.id) ? later : earlier).push(location);
          order = earlier.concat(later);
        }
        const clashes = this._countClashes(order);
        if (!best || clashes < best.clashes) best = { order, clashes };
        if (clashes === 0) break;
      }
      return best.order;
    }

    _buildOrder() {
      // İklime göre grupla, grup içini karıştır
      const groups = new Map();
      this.pool.forEach((loc) => {
        if (!groups.has(loc.climate)) groups.set(loc.climate, []);
        groups.get(loc.climate).push(loc);
      });
      groups.forEach((list) => shuffle(list, this.rng));

      const order = [];
      let prev = this.current;
      while (order.length < this.pool.length) {
        let candidates = [...groups.entries()].filter(([c, list]) => list.length && (!prev || c !== prev.climate));
        if (!candidates.length) candidates = [...groups.entries()].filter(([, list]) => list.length);
        // Ağırlık = kalan sayının karesi
        const total = candidates.reduce((s, [, list]) => s + list.length * list.length, 0);
        let r = this.rng() * total;
        let chosen = candidates[candidates.length - 1];
        for (const cand of candidates) {
          r -= cand[1].length * cand[1].length;
          if (r <= 0) { chosen = cand; break; }
        }
        let loc = chosen[1].pop();
        // Yeni turun ilk konumu, son oynanan konumla aynı olmasın
        if (prev && loc.id === prev.id && chosen[1].length) {
          chosen[1].unshift(loc);
          loc = chosen[1].pop();
        }
        order.push(loc);
        prev = loc;
      }
      return order;
    }

    _countClashes(order) {
      let n = 0;
      let prev = this.current;
      order.forEach((loc) => {
        if (prev && prev.climate === loc.climate) n++;
        prev = loc;
      });
      return n;
    }
  }

  /** Fisher–Yates karıştırma */
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }


  GS.LocationManager = LocationManager;
  GS.SoloOpeningHistory = SoloOpeningHistory;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
