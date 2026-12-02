/** Profile, home-screen settings and resident conversations share one focus-managed dialog. */
(function (GS) {
  'use strict';
  class PlayerHub {
    constructor(doc) {
      this.doc = doc;
      this.isOpen = false;
      this.root = doc.createElement('div');
      this.root.id = 'player-hub';
      this.root.className = 'overlay hidden';
      this.root.innerHTML = `
        <section class="player-hub-card" role="dialog" aria-modal="true" aria-labelledby="hub-title">
          <header class="hub-header">
            <h2 id="hub-title"></h2>
            <div id="hub-shop-balance" class="shop-balance hidden">
              <span class="shop-coin-icon" aria-hidden="true">🪙</span>
              <div><span>Keşif Jetonu</span><b id="shop-coins"></b></div>
            </div>
            <button type="button" class="btn-ghost icon" id="hub-close" aria-label="Kapat">✕</button>
          </header>
          <div id="hub-profile" class="hub-section">
            <div class="hub-identity"><canvas id="hub-portrait" width="120" height="160" aria-hidden="true"></canvas><div><h3 id="hub-name"></h3><p>Kâşif profili · bu cihazda saklanır</p></div></div>
            <div class="hub-stats">
              <p class="hub-coins">🪙 Keşif Jetonu <strong id="hub-coins"></strong></p>
              <button type="button" id="hub-trophies">
                Rozetler <span aria-hidden="true">›</span> <strong id="hub-badges"></strong><span id="hub-badge-icons" class="hub-badge-icons" aria-hidden="true"></span>
              </button>
              <p>En iyi puan <strong id="hub-best"></strong></p>
              <p>Günlük seri <strong id="hub-streak"></strong></p>
            </div>
            <button type="button" class="btn-signal" id="hub-edit">🧭 Kâşifi düzenle</button>
            <div class="hub-shop-links">
              <button type="button" class="btn-ghost" id="hub-market">🛍 Kâşif Pazarı</button>
              <button type="button" class="btn-ghost" id="hub-wardrobe">🎒 Dolabım</button>
              <button type="button" class="btn-ghost" id="hub-journal-open">🗺️ Keşif defteri</button>
            </div>
          </div>
          <div id="hub-journal" class="hub-section hidden">
            <p id="hub-journal-count"></p>
            <div id="hub-journal-map"></div>
            <div id="hub-journal-cards" class="journal-cards"></div>
            <button type="button" class="btn-ghost" id="hub-journal-back">Profilime dön</button>
          </div>
          <div id="hub-shop" class="hub-section hidden"></div>
          <div id="hub-settings" class="hub-section">
            <p>Ses ayarların bu cihazda hatırlanır.</p>
            <label class="hub-mute"><input type="checkbox" id="hub-mute"> Tüm sesleri kapat</label>
            <div id="hub-volumes"></div>
            <div class="hub-settings-actions">
              <button type="button" class="btn-ghost" id="hub-guide">📖 Rehber</button>
              <button type="button" class="btn-ghost" id="hub-full">⛶ Tam ekranı aç / kapat</button>
            </div>
          </div>
          <div id="hub-dialogue" class="hub-section">
            <div class="hub-identity"><canvas id="hub-resident" width="96" height="128" aria-hidden="true"></canvas><h3 id="hub-resident-name"></h3></div>
            <p id="hub-speech"></p><p class="hub-tip" id="hub-tip"></p>
            <p class="hub-note">Bölge sakinlerinin gözlemlerini, topladığın ipuçlarıyla birlikte değerlendir.</p>
            <div id="hub-quest" class="hub-quest" hidden>
              <h3 id="hub-quest-title"></h3><p id="hub-quest-text"></p>
              <button type="button" class="btn-signal" id="hub-quest-accept">Görevi kabul et</button>
            </div>
            <button type="button" class="btn-ghost" id="hub-goodbye">Görüşürüz</button>
          </div>
        </section>`;
      doc.body.appendChild(this.root);
      const $ = (id) => doc.getElementById(id);
      this.$ = $;
      this.shopPanel = new GS.ShopPanel($('hub-shop'), {
        balance: $('shop-coins'),
        onEquip: () => { if (this.onSave) this.onSave(GS.creator.equipped); },
        onProfile: () => this._showView('profile'),
      });
      $('hub-market').addEventListener('click', () => this._showView('shop'));
      $('hub-wardrobe').addEventListener('click', () => this._showView('shop', 'wardrobe'));
      $('hub-trophies').addEventListener('click', () => this._openPanel('hub-trophies', (resume) => GS.trophies.open(resume)));
      $('hub-guide').addEventListener('click', () => this._openPanel('hub-guide', (resume) => GS.guide.open('play', { onClose: resume })));
      $('hub-journal-open').addEventListener('click', () => this._showView('journal'));
      $('hub-journal-back').addEventListener('click', () => {
        this._showView('profile');
        $('hub-journal-open').focus();
      });
      $('hub-quest-accept').addEventListener('click', () => {
        const accept = this.onAccept;
        this.close();
        accept?.();
      });
      $('hub-close').addEventListener('click', () => this.close());
      $('hub-goodbye').addEventListener('click', () => this.close());
      $('hub-full').addEventListener('click', () => GS.toggleFullscreen());
      this.root.addEventListener('click', (event) => { if (event.target === this.root) this.close(); });
      const labels = { master: 'Ana ses', music: 'Müzik', ambience: 'Doğa sesleri', sfx: 'Efektler' };
      Object.entries(labels).forEach(([channel, label]) => {
        const row = doc.createElement('label');
        row.className = 'hub-slider';
        row.innerHTML = `<span>${label}</span><input type="range" min="0" max="100" data-channel="${channel}" aria-label="${label}"><output></output>`;
        const input = row.querySelector('input');
        input.addEventListener('input', () => {
          GS.audio.init();
          GS.audio.setVolume(channel, Number(input.value) / 100);
          row.querySelector('output').textContent = input.value + '%';
          $('hub-mute').checked = GS.audio.muted;
        });
        $('hub-volumes').appendChild(row);
      });
      $('hub-mute').addEventListener('change', () => {
        GS.audio.init();
        if ($('hub-mute').checked !== GS.audio.muted) GS.audio.toggleMute();
      });
      $('hub-edit').addEventListener('click', () => {
        this.root.classList.add('hidden');
        GS.creator.open({
          mode: 'edit',
          onSave: () => { if (this.onSave) this.onSave(GS.creator.equipped); },
          onClose: () => {
            if (!this.isOpen) return;
            this._profile();
            this.root.classList.remove('hidden');
            $('hub-edit').focus();
          },
        });
      });
      doc.addEventListener('keydown', (event) => {
        if (!this.isOpen || this.root.classList.contains('hidden') || event.defaultPrevented) return;
        if (event.key === 'Escape') {
          event.preventDefault(); event.stopImmediatePropagation(); this.close();
        } else if (event.key === 'Tab') {
          const nodes = [...this.root.querySelectorAll('button, input, summary')].filter((n) => n.getClientRects().length && !n.disabled);
          const first = nodes[0], last = nodes[nodes.length - 1];
          if (event.shiftKey ? doc.activeElement === first : doc.activeElement === last) {
            event.preventDefault(); (event.shiftKey ? last : first).focus();
          }
        }
      }, true);
    }
    open(view, { onSave, onClose, resident, appearance, quest, onAccept } = {}) {
      if (this.isOpen) this.close();
      this.returnFocus = this.doc.activeElement;
      this.onSave = onSave;
      this.onClose = onClose;
      this.onAccept = onAccept;
      this.isOpen = true;
      this.doc.getElementById('intro').inert = true;
      this._showView(view);
      if (view === 'settings') {
        const settings = GS.audio.getSettings();
        this.root.querySelectorAll('[data-channel]').forEach((input) => {
          input.value = Math.round(settings[input.dataset.channel] * 100);
          input.nextElementSibling.textContent = input.value + '%';
        });
        this.$('hub-mute').checked = settings.muted;
      }
      if (view === 'dialogue') {
        this.$('hub-resident-name').textContent = resident.name;
        this.$('hub-speech').textContent = resident.text;
        this.$('hub-tip').textContent = resident.tip;
        GS.CharacterRenderer.drawPortrait(this.$('hub-resident'), appearance);
        this.$('hub-quest').hidden = !quest;
        if (quest) {
          this.$('hub-quest-title').textContent = quest.title;
          this.$('hub-quest-text').textContent = quest.text;
          this.$('hub-quest-accept').hidden = !onAccept;
        }
      }
      this.root.classList.remove('hidden');
      this.$('hub-close').focus();
    }
    _showView(view, shopView = 'market') {
      ['profile', 'shop', 'settings', 'dialogue', 'journal'].forEach((id) => this.$('hub-' + id).classList.toggle('hidden', id !== view));
      this.root.classList.toggle('hub-shop-open', view === 'shop');
      this.$('hub-shop-balance').classList.toggle('hidden', view !== 'shop');
      this.$('hub-title').textContent = {
        profile: 'Profilim', shop: 'Kâşif Pazarı', settings: 'Ayarlar', dialogue: 'Bölgeden bir ses', journal: 'Keşif defteri',
      }[view];
      if (view === 'profile') this._profile();
      if (view === 'journal') this._journal();
      if (view === 'shop') this.shopPanel.open(shopView);
      this.root.querySelector('.player-hub-card').scrollTop = 0;
      this.$('hub-close').focus();
    }
    _openPanel(focusId, open) {
      this.root.classList.add('hidden');
      open(() => {
        if (!this.isOpen) return;
        this.root.classList.remove('hidden');
        this.$(focusId).focus();
      });
    }
    _profile() {
      const hero = GS.creator.equipped, summary = GS.achievements.summary();
      this.$('hub-name').textContent = hero.name;
      GS.CharacterRenderer.drawPortrait(this.$('hub-portrait'), hero);
      this.$('hub-best').textContent = GS.readBestScore().toLocaleString('tr-TR');
      this.$('hub-badges').textContent = summary.badges + ' / ' + summary.badgeTotal;
      this.$('hub-coins').textContent = GS.shop.snapshot().coins.toLocaleString('tr-TR');
      this.$('hub-badge-icons').textContent = GS.achievements.list()
        .filter((badge) => badge.tier > 0)
        .sort((a, b) => (b.unlockedAt || '').localeCompare(a.unlockedAt || ''))
        .slice(0, 3).map((badge) => badge.def.icon).join(' ');
      this.$('hub-streak').textContent = GS.daily.status().streak + ' gün';
    }
    _journal() {
      const { locations, discoveries } = GS.shop.snapshot();
      const route = GS.LOCATIONS.filter((loc) => locations.includes(loc.id))
        .map((loc) => ({ loc, stars: discoveries[loc.id]?.stars }));
      this.$('hub-journal-count').textContent = route.length
        ? route.length + ' / ' + GS.LOCATIONS.length + ' bölge keşfedildi'
        : 'Bir bölgeden kurtulduğunda ilk keşif kaydın burada görünecek.';
      this.$('hub-journal-map').innerHTML = GS.RouteMap.svg({ route, labels: false, connect: false });
      const cards = route.map(({ loc, stars }) => {
        const item = this.doc.createElement('details');
        const header = this.doc.createElement('summary');
        const body = this.doc.createElement('ul');
        header.textContent = loc.name + (stars ? ' · ' + '★'.repeat(stars) : '');
        const ids = discoveries[loc.id]?.clues || [];
        const notes = GS.ClueFactory.build(loc, ids, { landforms: GS.LANDFORMS });
        for (const id of ids) {
          const line = this.doc.createElement('li');
          const clue = notes[id];
          line.textContent = clue.icon + ' ' + clue.title + ' · ' + clue.tags.join(', ');
          body.appendChild(line);
        }
        if (!ids.length) {
          const line = this.doc.createElement('li');
          line.textContent = 'Bu keşif için kayıtlı saha gözlemi yok.';
          body.appendChild(line);
        }
        item.append(header, body);
        return item;
      });
      this.$('hub-journal-cards').replaceChildren(...cards);
    }

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.root.classList.add('hidden');
      const callback = this.onClose;
      this.onClose = null;
      this.onSave = null;
      this.onAccept = null;
      this.doc.getElementById('intro').inert = false;
      if (callback) callback();
      if (this.returnFocus && this.returnFocus.isConnected) this.returnFocus.focus();
    }
  }
  GS.PlayerHub = PlayerHub;
})(window.GS = window.GS || {});
