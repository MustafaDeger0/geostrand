/** Market and wardrobe views share the same catalog and character renderer. */
(function (GS) {
  'use strict';

  const CATEGORY_ICONS = { all: '▦', hat: '🧢', jacket: '🧥', pack: '🎒', hair: '🎨', pad: '📒' };

  class ShopPanel {
    constructor(root, { balance, onEquip, onProfile }) {
      this.root = root;
      this.doc = root.ownerDocument;
      this.onEquip = onEquip;
      this.view = 'market';
      this.category = 'all';
      this.balance = balance;
      this.root.innerHTML = `
        <div class="shop-nav">
          <nav class="shop-views" aria-label="Kâşif Pazarı bölümleri">
            <button type="button" data-shop-view="market">Mağaza</button>
            <button type="button" data-shop-view="wardrobe">Dolabım</button>
            <button type="button" id="shop-profile">Profilim</button>
          </nav>
          <div class="shop-categories" role="group" aria-label="Ürün kategorileri"></div>
        </div>
        <div class="shop-scroll">
          <div class="shop-list-heading">
            <h3 id="shop-category-title"></h3>
            <span id="shop-count" class="shop-count"></span>
          </div>
          <p class="shop-earn">Bölge ödülü: 1 yıldız +5, 2 yıldız +10, 3 yıldız +20 jeton · Günlük rota +35, haftalık rota +40 jeton</p>
          <div class="shop-grid" id="shop-grid"></div>
        </div>
        <p class="shop-status" id="shop-status" role="status"></p>`;
      const categoryList = root.querySelector('.shop-categories');
      this.categories = Object.entries({ all: 'Tümü', ...GS.SHOP_CATEGORIES }).map(([id, title]) => {
        const button = this.doc.createElement('button');
        button.type = 'button';
        button.dataset.category = id;
        button.innerHTML = '<span class="shop-category-icon" aria-hidden="true"></span><span></span>';
        button.firstElementChild.textContent = CATEGORY_ICONS[id];
        button.lastElementChild.textContent = title;
        button.addEventListener('click', () => {
          if (this.category === id) return;
          this.category = id;
          this._showList();
        });
        categoryList.appendChild(button);
        return button;
      });
      this.scroll = root.querySelector('.shop-scroll');
      this.grid = root.querySelector('#shop-grid');
      this.earn = root.querySelector('.shop-earn');
      this.categoryTitle = root.querySelector('#shop-category-title');
      this.count = root.querySelector('#shop-count');
      this.status = root.querySelector('#shop-status');
      this.views = [...root.querySelectorAll('[data-shop-view]')];
      this.views.forEach((button) => button.addEventListener('click', () => this._switchView(button.dataset.shopView)));
      root.querySelector('#shop-profile').addEventListener('click', onProfile);
      this.grid.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-item]');
        if (button && !button.disabled) void this._act(button);
        if (event.target.closest('[data-shop-browse]')) this._switchView('market', true);
      });
      this.doc.defaultView.addEventListener('storage', (event) => {
        if (event.key === GS.ExplorerShop.storageKey || event.key === null) {
          if (!this.root.classList.contains('hidden') && !this.root.closest('.overlay').classList.contains('hidden')) this.render();
        }
      });
    }

    open(view = 'market') {
      this.view = view;
      this.category = 'all';
      this._showList();
    }

    _switchView(view, focus = false) {
      if (this.view === view) return;
      this.view = view;
      this._showList();
      if (focus) this.views.find((button) => button.dataset.shopView === view)?.focus();
    }

    _showList() {
      this.status.textContent = '';
      this.scroll.scrollTop = 0;
      this.render();
    }

    render() {
      const state = GS.shop.snapshot();
      this.balance.textContent = state.coins.toLocaleString('tr-TR');
      this.views.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.shopView === this.view)));
      this.categories.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.category === this.category)));
      const wardrobe = this.view === 'wardrobe';
      const list = GS.SHOP_CATALOG.filter((item) =>
        (this.category === 'all' || this.category === item.category)
        && (!wardrobe || state.owned.includes(item.id)));
      this.categoryTitle.textContent = this.category === 'all'
        ? (wardrobe ? 'Dolabımdaki parçalar' : 'Tüm parçalar')
        : GS.SHOP_CATEGORIES[this.category];
      this.count.textContent = list.length + ' parça';
      this.earn.hidden = wardrobe;
      this.grid.replaceChildren();
      if (!list.length) {
        const empty = this.doc.createElement('div');
        empty.className = 'shop-empty';
        empty.innerHTML = `
          <span aria-hidden="true">🎒</span>
          <h4>Burada henüz parça yok</h4>
          <p>Mağazadan aldığın parçalar burada görünür.</p>
          <button type="button" class="shop-action" data-shop-browse>Mağazaya git</button>`;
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
            <h4></h4><p></p>
            <div class="shop-item-footer">
              <span class="shop-price"></span>
              <button type="button" class="shop-action"></button>
            </div>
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
        card.querySelector('h4').textContent = item.name;
        card.querySelector('p').textContent = item.description;
        const button = card.querySelector('button');
        button.dataset.item = item.id;
        button.dataset.action = owned ? 'equip' : 'buy';
        const price = card.querySelector('.shop-price');
        const missing = item.price - state.coins;
        if (equipped) {
          price.textContent = '✓ Takılı';
        } else if (owned) {
          price.textContent = 'Dolabında';
        } else {
          price.textContent = item.price === 0 ? 'Ücretsiz' : '🪙 ' + item.price;
        }
        button.textContent = equipped ? 'Çıkar' : owned ? 'Tak' : missing > 0 ? missing + ' jeton eksik' : 'Al';
        if (!owned && item.price) price.setAttribute('aria-label', item.price + ' Keşif Jetonu');
        button.setAttribute('aria-label', item.name + ' · ' + button.textContent);
        button.disabled = this.busy || (!owned && missing > 0);
        card.classList.toggle('shop-equipped', equipped);
        this.grid.appendChild(card);
      }
    }

    async _act(button) {
      if (this.busy) return;
      const item = GS.SHOP_CATALOG.find(({ id }) => id === button.dataset.item);
      if (!item) return;
      const owned = button.dataset.action === 'equip';
      const view = this.view;
      const category = this.category;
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
        if (!this.root.classList.contains('hidden')) {
          this.render();
          if (view === this.view && category === this.category) {
            this.grid.querySelector(`[data-item="${item.id}"]`)?.focus({ preventScroll: true });
          }
        }
      }
    }
  }

  GS.ShopPanel = ShopPanel;
})(window.GS = window.GS || {});
