/** Device-local cosmetic inventory. A purchase and its debit share one storage record. */
(function (GS) {
  'use strict';

  const KEY = 'geostrand-explorer-shop-v1';
  const STARTER = 30;
  const REGION_REWARDS = [0, 5, 10, 20];
  const DAILY_REWARD = 35;
  const CATEGORIES = Object.freeze({
    hat: 'Şapkalar', jacket: 'Kıyafetler', pack: 'Çantalar', hair: 'Saç renkleri', pad: 'Pad kapakları',
  });
  const CLASSIC_HAT_COLORS = [
    ['kum', 'Kum', '#c9a35a'], ['mavi', 'Okyanus', '#2f6fd6'],
    ['yesil', 'Orman', '#2e8b57'], ['kirmizi', 'Kızıl', '#c0392b'],
    ['mor', 'Mor', '#7d4fb5'], ['krem', 'Krem', '#e8dcc4'],
  ];

  const CLASSIC_HATS = [
    ['safari', 'Safari şapkası'], ['beanie', 'Klasik bere'], ['cap', 'Klasik kep'],
  ].flatMap(([hat, title]) => CLASSIC_HAT_COLORS
    .filter(([color]) => hat !== 'safari' || color !== 'kum')
    .map(([color, label, shade]) =>
      ['classic-' + hat + '-' + color, 'hat', title + ' · ' + label, 'Klasik renk seçeneği', 20, shade, { hat, hatColor: shade }]));

  const CATALOG = Object.freeze([
    ['sahara-hat', 'hat', 'Sahra şapkası', 'Kum rengi geniş siperlik', 30, '#d9a66c', { hat: 'safari', hatColor: '#d9a66c' }],
    ['polar-hat', 'hat', 'Kutup beresi', 'Buz mavisi, beyaz ponponlu bere', 45, '#79cdee', { hat: 'beanie', hatColor: '#79cdee' }],
    ['monsoon-cap', 'hat', 'Muson kepi', 'Yağmur ormanından koyu yeşil', 55, '#246e60', { hat: 'cap', hatColor: '#246e60' }],
    ['taiga-coat', 'jacket', 'Tayga ceketi', 'Çam yeşili saha kıyafeti', 45, '#42614b', { jacket: '#42614b' }],
    ['glacier-coat', 'jacket', 'Buzul parkası', 'Kar beyazı keşif ceketi', 65, '#c5dfec', { jacket: '#c5dfec' }],
    ['canyon-coat', 'jacket', 'Kanyon ceketi', 'Kızıl kaya tonlarında ceket', 60, '#a35049', { jacket: '#a35049' }],
    ['olive-pack', 'pack', 'Zeytinlik çantası', 'Ege esintili zeytin yeşili', 30, '#8a943f', { pack: '#8a943f' }],
    ['summit-pack', 'pack', 'Zirve çantası', 'Dağ rotaları için gece mavisi', 55, '#355680', { pack: '#355680' }],
    ['dune-pad', 'pad', 'Kumtaşı kapak', 'Pad başlığına sıcak çöl tonları', 40, '#a85e31', {}],
    ['aurora-pad', 'pad', 'Kutup Işığı kapağı', 'Pad başlığına mor ve turkuaz', 70, '#583f80', {}],
    ['river-bucket', 'hat', 'Nehir balıkçı şapkası', 'Turkuaz kumaş ve aşağı eğimli siperlik', 50, '#388981', { hat: 'safari', hatColor: '#388981' }],
    ['steppe-ranger', 'hat', 'Bozkır şapkası', 'Geniş kenarlı hardal şapka ve koyu bant', 65, '#b68838', { hat: 'safari', hatColor: '#b68838' }],
    ['snowline-jacket', 'jacket', 'Kar hattı montu', 'Beyaz şeritli lacivert kış montu', 70, '#395c71', { jacket: '#395c71' }],
    ['sunset-jacket', 'jacket', 'Gün batımı ceketi', 'Altın şeritli mercan keşif ceketi', 60, '#b9503f', { jacket: '#b9503f' }],
    ['delta-pack', 'pack', 'Delta çantası', 'Çift cepli su yeşili saha çantası', 55, '#367f76', { pack: '#367f76' }],
    ['expedition-pack', 'pack', 'Sefer çantası', 'Krem cepli koyu mor dağcı çantası', 70, '#605069', { pack: '#605069' }],
    ['atlas-pad', 'pad', 'Atlas kapağı', 'Mavi üzerine enlem ve boylam çizgileri', 55, '#315d89', {}],
    ['violet-hair', 'hair', 'Menekşe', 'Koyu mor saç tonu', 45, '#744c87', { hairColor: '#744c87' }],
    ['blue-hair', 'hair', 'Gece mavisi', 'Soğuk mavi saç tonu', 45, '#26546e', { hairColor: '#26546e' }],
    ['no-hat', 'hat', 'Şapkasız', 'Saç modelini şapkasız kullan', 0, '#92a19d', { hat: 'none' }],
    ...CLASSIC_HATS,
    ['classic-blue-jacket', 'jacket', 'Okyanus ceketi', 'Klasik mavi', 20, '#2f6fd6', { jacket: '#2f6fd6' }],
    ['classic-green-jacket', 'jacket', 'Orman ceketi', 'Klasik yeşil', 20, '#2e8b57', { jacket: '#2e8b57' }],
    ['classic-red-jacket', 'jacket', 'Kızıl ceket', 'Klasik kırmızı', 20, '#c0392b', { jacket: '#c0392b' }],
    ['classic-purple-jacket', 'jacket', 'Mor ceket', 'Klasik mor', 20, '#7d4fb5', { jacket: '#7d4fb5' }],
    ['classic-yellow-jacket', 'jacket', 'Hardal ceketi', 'Klasik sarı', 20, '#d9a520', { jacket: '#d9a520' }],
    ['classic-leather-pack', 'pack', 'Deri çanta', 'Klasik kahverengi', 20, '#7a4a2a', { pack: '#7a4a2a' }],
    ['classic-navy-pack', 'pack', 'Lacivert çanta', 'Klasik koyu mavi', 20, '#2c3e50', { pack: '#2c3e50' }],
    ['classic-wine-pack', 'pack', 'Bordo çanta', 'Klasik koyu kırmızı', 20, '#9c2f2f', { pack: '#9c2f2f' }],
    ['classic-dark-hair', 'hair', 'Koyu kahve', 'Klasik saç tonu', 15, '#2a1b12', { hairColor: '#2a1b12' }],
    ['classic-copper-hair', 'hair', 'Bakır', 'Klasik saç tonu', 15, '#a8652b', { hairColor: '#a8652b' }],
    ['classic-gold-hair', 'hair', 'Altın sarısı', 'Klasik saç tonu', 15, '#e0bd70', { hairColor: '#e0bd70' }],
    ['classic-silver-hair', 'hair', 'Gümüş', 'Klasik saç tonu', 15, '#b9b4ad', { hairColor: '#b9b4ad' }],
    ['classic-red-hair', 'hair', 'Kızıl', 'Klasik saç tonu', 15, '#c2452f', { hairColor: '#c2452f' }],
  ].map(([id, category, name, description, price, color, appearance]) =>
    Object.freeze({ id, category, name, description, price, color, appearance: Object.freeze(appearance) })));

  const items = new Map(CATALOG.map((item) => [item.id, item]));
  const dateKey = /^\d{4}-\d{2}-\d{2}$/;
  const CLUE_IDS = ['tree', 'soil', 'sunstick', 'altimeter', 'fauna'];
  const rating = (stars) => Number.isInteger(stars) && stars >= 1 && stars <= 3;
  const clueIds = (value) => CLUE_IDS.filter((id) => Array.isArray(value) && value.includes(id));
  const cleanDiscoveries = (value) => Object.fromEntries(Object.entries(value || {})
    .filter(([id, entry]) => /^[a-z][a-z0-9-]*$/.test(id) && rating(entry?.stars))
    .map(([id, entry]) => [id, { stars: entry.stars, clues: clueIds(entry.clues) }]));
  const clean = (record = {}) => {
    const owned = Array.isArray(record.owned) ? [...new Set(record.owned.filter((id) => items.has(id)))] : [];
    const equipped = {};
    for (const category of Object.keys(CATEGORIES)) {
      const id = record.equipped?.[category];
      if (owned.includes(id) && items.get(id)?.category === category) equipped[category] = id;
    }
    return {
      coins: Number.isSafeInteger(record.coins) && record.coins >= 0 ? record.coins : STARTER,
      owned, equipped,
      styleMigrated: record.styleMigrated === true,
      locations: Array.isArray(record.locations) ? [...new Set(record.locations.filter((id) => typeof id === 'string'))] : [],
      daily: typeof record.daily === 'string' && dateKey.test(record.daily) ? record.daily : '',
      discoveries: cleanDiscoveries(record.discoveries),
      weekly: {
        key: dateKey.test(record.weekly?.key || '') ? record.weekly.key : '',
        stars: Array.isArray(record.weekly?.stars) && record.weekly.stars.every(rating)
          ? record.weekly.stars.slice(0, 3) : [],
      },
    };
  };

  class ExplorerShop {
    static get storageKey() { return KEY; }

    constructor(storage, locks, locationIds = [], { previousHero, defaultHero } = {}) {
      this.storage = storage;
      this.locks = locks;
      this.locations = new Set(locationIds);
      this.memory = clean();
      this.previousHero = previousHero;
      this.defaultHero = defaultHero;
    }

    snapshot() {
      if (this.storage) {
        try {
          return this._migrateStyle(clean(JSON.parse(this.storage.getItem(KEY)) || {}));
        } catch {
          return this._migrateStyle(clean());
        }
      }
      return this._migrateStyle(clean(this.memory));
    }

    _migrateStyle(state) {
      if (state.styleMigrated || !this.defaultHero) return state;
      const previous = this.previousHero;
      if (previous) {
        for (const category of ['hat', 'jacket', 'pack', 'hair']) {
          const item = CATALOG.find((candidate) => {
            if (candidate.category !== category) return false;
            const entries = Object.entries(candidate.appearance);
            return entries.some(([key, value]) => this.defaultHero[key] !== value)
              && entries.every(([key, value]) => previous[key] === value);
          });
          if (!item) continue;
          if (!state.owned.includes(item.id)) state.owned.push(item.id);
          if (!state.equipped[category]) state.equipped[category] = item.id;
        }
      }
      state.styleMigrated = true;
      return state;
    }

    appearance(base, state = this.snapshot()) {
      const result = { ...base };
      if (this.defaultHero) {
        for (const field of ['hat', 'hatColor', 'jacket', 'pack', 'hairColor']) result[field] = this.defaultHero[field];
      }
      for (const id of Object.values(state.equipped)) Object.assign(result, items.get(id).appearance);
      return result;
    }

    buy(id) {
      return this._change((state) => {
        const item = items.get(id);
        if (!item) return { ok: false, reason: 'unknown' };
        if (state.owned.includes(id)) return { ok: false, reason: 'owned' };
        if (state.coins < item.price) return { ok: false, reason: 'balance' };
        state.coins -= item.price;
        state.owned.push(id);
        return { ok: true };
      });
    }

    equip(id) {
      return this._change((state) => {
        const item = items.get(id);
        if (!item || !state.owned.includes(id)) return { ok: false, reason: 'locked' };
        if (state.equipped[item.category] === id) {
          delete state.equipped[item.category];
          return { ok: true, equipped: false };
        }
        state.equipped[item.category] = id;
        return { ok: true, equipped: true };
      });
    }

    rewardLocation(id, { stars, repeatable = false, observations } = {}) {
      return this._change((state) => {
        if (!rating(stars) || !this.locations.has(id)) return { ok: false };
        const first = !state.locations.includes(id);
        if (first) state.locations.push(id);
        const updated = observations && this._recordDiscovery(state, id, stars, observations);
        const coins = (first || repeatable) ? REGION_REWARDS[stars] : 0;
        if (!coins && !updated) return { ok: false };
        state.coins += coins;
        return { ok: true, coins, balance: state.coins };
      });
    }

    _recordDiscovery(state, id, stars, observations) {
      const previous = state.discoveries[id];
      const clues = clueIds([...(previous?.clues || []), ...observations]);
      const best = Math.max(previous?.stars || 0, stars);
      state.discoveries[id] = { stars: best, clues };
      return !previous || previous.stars !== best || previous.clues.length !== clues.length;
    }

    recordWeekly(plan, stage, id, stars, observations) {
      return this._change((state) => {
        if (!dateKey.test(plan.key) || !rating(stars) || !this.locations.has(id)
            || plan.steps.length !== 3 || plan.steps[stage]?.location?.id !== id || plan.key < state.weekly.key) return { ok: false };
        const progress = state.weekly.key === plan.key ? state.weekly.stars : [];
        if (progress.length !== stage) return { ok: false };
        state.weekly = { key: plan.key, stars: [...progress, stars] };
        if (!state.locations.includes(id)) state.locations.push(id);
        this._recordDiscovery(state, id, stars, observations);
        const finished = state.weekly.stars.length === plan.steps.length;
        const coins = REGION_REWARDS[stars] + (finished ? plan.reward : 0);
        state.coins += coins;
        return { ok: true, coins, progress: state.weekly.stars };
      });
    }

    rewardDaily(key) {
      return this._change((state) => {
        if (typeof key !== 'string' || !dateKey.test(key) || key <= state.daily) return { ok: false };
        state.daily = key;
        state.coins += DAILY_REWARD;
        return { ok: true, coins: DAILY_REWARD };
      });
    }

    async _change(update) {
      const apply = () => {
        const state = this.snapshot();
        const result = update(state);
        if (!result.ok) return result;
        if (this.storage) {
          try {
            this.storage.setItem(KEY, JSON.stringify(state));
          } catch {
            return { ok: false, reason: 'storage' };
          }
        } else {
          this.memory = state;
        }
        return result;
      };
      return this.storage && this.locks ? this.locks.request(KEY, apply) : apply();
    }
  }

  Object.assign(GS, { ExplorerShop, SHOP_CATALOG: CATALOG, SHOP_CATEGORIES: CATEGORIES });
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
