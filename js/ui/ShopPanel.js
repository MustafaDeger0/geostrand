/** Market and wardrobe views share the same catalog and character renderer. */
(function (GS) {
  'use strict';

  class ShopPanel {
    constructor(root, { onEquip, onProfile }) {
      this.root = root;
      this.doc = root.ownerDocument;
      this.onEquip = onEquip;
      this.view = 'market';
      this.root.innerHTML = `
        <div class="shop-toolbar">
          <div class="shop-views" role="group" aria-label="Mağaza görünümü">
            <button type="button" class="btn-ghost" data-shop-view="market">Mağaza</button>
            <button type="button" class="btn-ghost" data-shop-view="wardrobe">Dolabım</button>
            <button type="button" class="btn-ghost" id="shop-profile">Profilim</button>
          </div>
          <div class="shop-balance"><span aria-hidden="true">🪙</span> <b id="shop-coins"></b> Keşif Jetonu</div>
        </div>
        <div class="shop-filter">
          <label for="shop-category">Kategori</label>
          <select id="shop-category"><option value="all">Tüm parçalar</option></select>
        </div>
        <p class="shop-earn">Bir bölgeyi ilk kez çöz: +20 jeton · Günlük görevi tamamla: +35 jeton</p>
        <p class="shop-status" id="shop-status" role="status"></p>
        <div class="shop-grid" id="shop-grid"></div>`;
      this.category = root.querySelector('#shop-category');
      for (const [id, title] of Object.entries(GS.SHOP_CATEGORIES)) {
        const option = this.doc.createElement('option');
        option.value = id;
        option.textContent = title;
        this.category.appendChild(option);
      }
      this.grid = root.querySelector('#shop-grid');
      this.status = root.querySelector('#shop-status');
      this.views = [...root.querySelectorAll('[data-shop-view]')];
      this.views.forEach((button) => button.addEventListener('click', () => this.open(button.dataset.shopView)));
      root.querySelector('#shop-profile').addEventListener('click', onProfile);
      this.category.addEventListener('change', () => {
        this.status.textContent = '';
        this.render();
      });
      this.grid.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-item]');
        if (button && !button.disabled) void this._act(button);
      });
      this.doc.defaultView.addEventListener('storage', (event) => {
        if (event.key === GS.ExplorerShop.storageKey || event.key === null) {
          if (!this.root.classList.contains('hidden') && !this.root.closest('.overlay').classList.contains('hidden')) this.render();
        }
      });
    }

    open(view = 'market') {
      this.view = view;
      this.category.value = 'all';
      this.status.textContent = '';
      this.render();
    }

    render() {
      const state = GS.shop.snapshot();
      this.root.querySelector('#shop-coins').textContent = state.coins.toLocaleString('tr-TR');
      this.views.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.shopView === this.view)));
      const list = GS.SHOP_CATALOG.filter((item) =>
        (this.category.value === 'all' || this.category.value === item.category)
        && (this.view !== 'wardrobe' || state.owned.includes(item.id)));
      this.grid.replaceChildren();
      if (!list.length) {
        const empty = this.doc.createElement('p');
        empty.className = 'shop-empty';
        empty.textContent = 'Bu kategoride henüz parçan yok. Mağazadan bir parça alıp burada takabilirsin.';
        this.grid.appendChild(empty);
      }
      const hero = GS.shop.appearance(GS.creator.current, state);
      for (const item of list) {
        const owned = state.owned.includes(item.id);
        const equipped = state.equipped[item.category] === item.id;
        const card = this.doc.createElement('article');
        card.className = 'shop-item';
        card.innerHTML = `
          <div class="shop-preview" aria-hidden="true"></div>
          <div class="shop-item-body">
            <h3></h3><p></p>
            <button type="button" class="btn-ghost"></button>
          </div>`;
        card.style.setProperty('--item-color', item.color);
        const preview = card.querySelector('.shop-preview');
        if (item.category === 'pad') {
          preview.classList.add('shop-preview-pad');
          preview.dataset.cover = item.id;
          preview.innerHTML = '<span>🧭</span>';
        } else {
          const canvas = this.doc.createElement('canvas');
          canvas.width = 108;
          canvas.height = 132;
          const context = canvas.getContext('2d');
          context.scale(3, 3);
          const previewHero = { ...hero, ...item.appearance };
          if (item.category === 'hair') {
            previewHero.hat = 'none';
            if (previewHero.hairStyle === 'none') previewHero.hairStyle = 'short';
          }
          GS.CharacterRenderer.drawFrame(context, previewHero, item.category === 'pack' ? 'up' : 'down', 0);
          preview.appendChild(canvas);
        }
        card.querySelector('h3').textContent = item.name;
        card.querySelector('p').textContent = item.description;
        const button = card.querySelector('button');
        button.dataset.item = item.id;
        button.dataset.action = owned ? 'equip' : 'buy';
        button.textContent = equipped ? 'Çıkar' : owned ? 'Tak' : item.price === 0 ? 'Ücretsiz al' : '🪙 ' + item.price + ' · Al';
        button.setAttribute('aria-label', item.name + ' · ' + button.textContent);
        button.disabled = this.busy || (!owned && state.coins < item.price);
        card.classList.toggle('shop-equipped', equipped);
        if (equipped) {
          const label = this.doc.createElement('span');
          label.className = 'shop-wearing';
          label.textContent = 'Takılı';
          preview.appendChild(label);
          preview.removeAttribute('aria-hidden');
          const canvas = preview.querySelector('canvas');
          if (canvas) canvas.setAttribute('aria-hidden', 'true');
          else preview.firstElementChild.setAttribute('aria-hidden', 'true');
        }
        this.grid.appendChild(card);
      }
    }

    async _act(button) {
      if (this.busy) return;
      const item = GS.SHOP_CATALOG.find(({ id }) => id === button.dataset.item);
      if (!item) return;
      const owned = button.dataset.action === 'equip';
      const view = this.view;
      this.busy = true;
      button.disabled = true;
      try {
        const result = await (owned ? GS.shop.equip(item.id) : GS.shop.buy(item.id));
        if (!result.ok) {
          this.status.textContent = {
            balance: 'Bu parça için yeterli jetonun yok.',
            owned: 'Bu parça zaten Dolabım’da.',
            storage: 'İşlem kaydedilemedi. Tarayıcının depolamasını kontrol et.',
          }[result.reason] || 'İşlem tamamlanamadı.';
        } else if (owned) {
          this.onEquip();
          this.status.textContent = item.name + (result.equipped ? ' takıldı.' : ' çıkarıldı.');
        } else {
          this.status.textContent = item.name + ' Dolabım’a eklendi.';
        }
      } catch {
        this.status.textContent = 'İşlem tamamlanamadı. Tekrar dene.';
      } finally {
        this.busy = false;
        if (view === this.view && !this.root.classList.contains('hidden')) {
          this.render();
          this.grid.querySelector(`[data-item="${item.id}"]`)?.focus();
        }
      }
    }
  }

  GS.ShopPanel = ShopPanel;
})(window.GS = window.GS || {});
