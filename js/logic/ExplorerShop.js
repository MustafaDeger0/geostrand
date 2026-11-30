/** Device-local cosmetic inventory. A purchase and its debit share one storage record. */
(function (GS) {
  'use strict';

  const KEY = 'geostrand-explorer-shop-v1';
  const STARTER = 30;
  const LOCATION_REWARD = 20;
  const DAILY_REWARD = 35;
  const CATEGORIES = Object.freeze({
    hat: 'Şapkalar', jacket: 'Kıyafetler', pack: 'Çantalar', pad: 'Pad kapakları',
  });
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
  ].map(([id, category, name, description, price, color, appearance]) =>
    Object.freeze({ id, category, name, description, price, color, appearance: Object.freeze(appearance) })));

  const items = new Map(CATALOG.map((item) => [item.id, item]));
  const dateKey = /^\d{4}-\d{2}-\d{2}$/;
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
      locations: Array.isArray(record.locations) ? [...new Set(record.locations.filter((id) => typeof id === 'string'))] : [],
      daily: typeof record.daily === 'string' && dateKey.test(record.daily) ? record.daily : '',
    };
  };

  class ExplorerShop {
    static get storageKey() { return KEY; }

    constructor(storage, locks, locationIds = []) {
      this.storage = storage;
      this.locks = locks;
      this.locations = new Set(locationIds);
      this.memory = clean();
    }

    snapshot() {
      if (this.storage) {
        try {
          return clean(JSON.parse(this.storage.getItem(KEY)) || {});
        } catch {
          return clean();
        }
      }
      return clean(this.memory);
    }

    appearance(base, state = this.snapshot()) {
      const result = { ...base };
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

    rewardLocation(id) {
      return this._change((state) => {
        if (!this.locations.has(id) || state.locations.includes(id)) return { ok: false };
        state.locations.push(id);
        state.coins += LOCATION_REWARD;
        return { ok: true, coins: LOCATION_REWARD };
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
