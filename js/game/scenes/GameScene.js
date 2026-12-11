/**
 * ============================================================================
 *  GeoStrand — Ana Oyun Sahnesi (GameScene)
 * ============================================================================
 *  "Orkestra şefi": Modülleri oluşturur, birbirine bağlar ve oyun döngüsünü
 *  yürütür. Kendi başına neredeyse hiç kural içermez; kurallar logic/
 *  klasöründeki sınıflardadır.
 *
 *  OYUN DÖNGÜSÜ:
 *    Bölgeye düş → ipucu nesnelerini incele (E) → Pad'de tahmin et →
 *      DOĞRU  : +50 Su / +50 Isı ödülü, puan + ⭐, ceza silinir, sonraki bölgeye uç
 *      YANLIŞ : 45 sn boyunca barlar 2 kat hızlı düşer, puan azalır, tekrar dene
 *    HP 0 → Oyun biter (R ile yeniden başla)
 *
 *  ÇEŞİTLİLİK (her bölge farklı):
 *    • Kademeler: Bölge 3'te yer şekli, Bölge 5'te kıta sorusu açılır
 *    • 19 konum, aynı iklim arka arkaya gelmez
 *    • Harita iklim + yer şekline göre kurulur (dağlık, plato kanyonu, ova tarlaları)
 *    • Hava olayları (Bölge 3+), yardım sandıkları
 *
 *  ZAMAN AKIŞI:
 *    normal oyun : 1×
 *    Pad açık    : 0,25× (okuma/düşünme süresi; gerilim sürer)
 *    Menü / Rehber / karakter oluşturucu / uçuş : 0× (tam duraklama)
 *    Açılış animasyonu (cinematic)              : 0× — IntroCutscene kamerayı
 *                                                 yönetir, bitince oyun başlar
 * ============================================================================
 */
(function (GS) {
  'use strict';

  const BEST_KEY = 'geostrand-best';

  class GameScene extends Phaser.Scene {
    /** @param {string} [key] Çevrim içi yarış (RaceScene) bu sınıftan türer ve kendi anahtarını verir */
    constructor(key = 'GameScene') {
      super(key);
    }

    // ================================================================== //
    //  KURULUM
    // ================================================================== //
    create() {
      const C = GS.CONFIG;
      this.cfg = C;

      // --- Mantık katmanı (Phaser'dan bağımsız) --------------------------
      this.bus = new GS.EventBus();
      this.survival = new GS.SurvivalSystem(C.SURVIVAL, this.bus, GS.EVENTS);
      this.dayNight = new GS.DayNightCycle(C.DAY_NIGHT);
      this.inventory = new GS.Inventory(C.INVENTORY.starting);
      this.evaluator = new GS.PredictionEvaluator({
        latitudeTolerance: C.PREDICTION.latitudeTolerance,
        climates: GS.CLIMATES,
      });
      this.locations = new GS.LocationManager(GS.LOCATIONS);
      this.score = new GS.ScoreKeeper(C.SCORE);

      // --- Dünya, oyuncu, kamera -----------------------------------------
      this.hero = GS.creator.equipped;
      this.spawn = { x: C.WORLD.width / 2, y: C.WORLD.height / 2 };
      this.physics.world.setBounds(0, 0, C.WORLD.width, C.WORLD.height);
      this.player = new GS.Player(this, this.spawn.x, this.spawn.y, C.PLAYER, this.hero);
      // Kamera her zaman kâşifi ortalar: sınır, haritanın dışına "kenar payı" kadar taşar
      // (eskiden harita kenarına yaklaşınca kamera durur, kâşif ekranın köşesine kayardı).
      // Kenar payındaki alan WorldBuilder'da koyulaşan zeminle çizilir; kâşif oraya giremez.
      const M = C.WORLD.outerMargin;
      this.cameras.main.setBounds(-M, -M, C.WORLD.width + M * 2, C.WORLD.height + M * 2);
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
      // Açılış animasyonu: oyun ilk kez kurulurken kamera kâşife çok yakın başlar,
      // kâşif yerde yatar; IntroCutscene sırayla cineWake/cineZoomOut/endCinematic çağırır.
      this.cinematic = !!GS.cinematicStart;
      GS.cinematicStart = false;
      this._zoomMul = this.cinematic ? 2.6 : 1;
      if (this.cinematic) {
        document.body.classList.add('cine');
        this.player.setAngle(-90);
      }
      this._applyZoom();
      this._onResize = () => this._applyZoom();
      this.scale.on('resize', this._onResize);

      // --- Oyun sistemleri (Phaser'a bağlı) ------------------------------
      this.worldBuilder = new GS.WorldBuilder(this, C.WORLD);
      this.rescueFlight = new GS.RescueFlight(this, document.getElementById('rescue-status'));
      this.rescueSite = null;
      this.routeDialog = document.getElementById('weather-route');
      this.routePressed = (event) => {
        const button = event.target.closest('button');
        if (button?.dataset.weatherRoute) this._takeWeatherRoute(button.dataset.weatherRoute);
        else if (button?.id === 'weather-route-dismiss') this._closeWeatherRoute();
      };
      this.routeCancelled = (event) => {
        event.preventDefault();
        this._closeWeatherRoute();
      };
      this.routeDialog.addEventListener('click', this.routePressed);
      this.routeDialog.addEventListener('cancel', this.routeCancelled);
      this.targets = [];
      this.interaction = new GS.InteractionSystem(this, this.player, this.bus, C.PLAYER.interactRange);
      // Telefon / tablet: kaydır (joystick) ya da dokunduğun yere yürü
      this.touch = new GS.TouchControls(this, this.player, {
        range: C.PLAYER.interactRange,
        getTargets: () => this.targets,
        onInteract: (obj) => this.bus.emit(GS.EVENTS.INTERACT, obj),
      });
      this.lighting = new GS.LightingOverlay(this, C.DAY_NIGHT);
      this.weatherFX = new GS.WeatherFX(this, document);

      // --- Ses (main.js'te kullanıcı tıklamasıyla başlatılır; sahneler arası kalıcı)
      this.audio = GS.audio;

      // --- Arayüz (HTML/DOM) --------------------------------------------
      this.hud = new GS.HUD(document, C, this.bus);
      this.pad = new GS.GeographerPad({ bus: this.bus, climates: GS.CLIMATES, doc: document });
      this.menu = new GS.PauseMenu({ bus: this.bus, doc: document, audioSettings: this.audio.getSettings() });
      this.indicators = new GS.OffscreenIndicators(document);
      this.hud.setMuted(this.audio.muted);
      this.hud.setFullscreen(!!document.fullscreenElement);
      this.hud.setHero(this.hero);
      this.interaction.onFocusChange((obj) => this.hud.setInteractTarget(obj));

      // --- Bağlantılar ----------------------------------------------------
      this._bindEvents();
      this._bindKeys();
      this._onFullscreenChange = () => this.hud.setFullscreen(!!document.fullscreenElement);
      document.addEventListener('fullscreenchange', this._onFullscreenChange);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this._teardown());

      this.elapsed = 0;
      this.traveling = false;
      this.route = [];          // kurtulunan yerler (kurtuluş haritası)
      this.wrongsTotal = 0;
      // Günlük meydan okuma: main.js GS.dailyRun'ı kurar (sahne yeniden başlasa da korunur)
      this.daily = this.scene.key === 'GameScene' && GS.dailyRun ? { ...GS.dailyRun, ranked: GS.daily.claim(GS.dailyRun) } : null;
      this.weekly = this.scene.key === 'GameScene' ? GS.weeklyRun : null;
      const checkpoint = this.weekly && GS.shop.snapshot().weekly;
      this.weeklyStage = checkpoint && checkpoint.key === this.weekly.key ? checkpoint.stars.length : 0;
      this.weeklySaveFailed = false;
      this._dailyStartedAt = Date.now();
      this._sending = false;
      this._pendingGuess = null;
      this.shopReward = null;
      this.dailyResults = [];
      this._dailyDone = false;
      this.learning = this.scene.key === 'GameScene' && !!GS.learningMode;
      if (this.scene.key === 'GameScene') GS.achievements.runStart();
      if (this.learning) this.coach = new GS.LearningCoach(document, () => this._openPad());
      this._begin();
      if (this.daily && this.daily.message) this.hud.toast(this.daily.message, 'info');
    }

    /** Oyunu başlat. Tek oyunculu: ilk bölgeyi yükle. (RaceScene: sunucudan gelen turu bekler) */
    _begin() {
      this._loadNextLocation();
    }

    /** EventBus dinleyicileri: modüller arası tüm akış burada okunabilir. */
    _bindEvents() {
      const E = GS.EVENTS;
      const bus = this.bus;

      // E tuşu: ipucu nesnesi → deftere yaz, görevi güncelle, Pad'i aç | sandık → eşya
      bus.on(E.INTERACT, (obj) => {
        if (this._isBlocked() || this.survival.isDead) return;
        if (obj.type === 'beacon') {
          if (this.rescueSite?.marker === obj) this._finishRescueSite();
          return;
        }
        if (obj.type === 'npc') {
          this._speakResident(obj);
          return;
        }
        if (obj.type === 'crate') {
          this._openCrate(obj);
          return;
        }
        if (obj.type === 'station') {
          this._inspectStation(obj);
          return;
        }
        const inspect = () => {
          this.audio.sfx('interact');
          obj.markInspected();
          this.found.add(obj.type);
          this._updateObjective();
          this.pad.addNote(obj.clue);
          this.pad.open(obj.clue);
        };
        if (this.scene.key === 'GameScene' && !obj.inspected && ['sunstick', 'soil', 'tree', 'altimeter', 'fauna'].includes(obj.type)
            && GS.field.root.showModal) {
          this._openFieldObservation(obj, inspect);
        } else inspect();
      });

      // Pad / menü açılınca Phaser klavyesini sustur (form alanları tuşları alabilsin)
      bus.on(E.PAD_OPENED, ({ quiet } = {}) => {
        this._setGameKeyboard(false);
        if (!quiet) this.audio.sfx('padOpen');
      });
      bus.on(E.PAD_CLOSED, () => this._setGameKeyboard(true));
      bus.on(E.MENU_OPENED, () => this._setGameKeyboard(false));
      bus.on(E.MENU_CLOSED, () => this._setGameKeyboard(true));

      // Tahmin
      bus.on(E.PREDICTION_SUBMIT, (guess) => this._handlePrediction(guess));
      bus.on(E.LEVEL_NEXT, () => this._travelToNext());

      bus.on(E.PENALTY_END, () => {
        if (!this.levelSolved) this.hud.toast('Ceza bitti, barlar normal hızda', 'info');
      });

      // Ölüm
      bus.on(E.PLAYER_DIED, () => {
        this.pad.close();
        this.menu.close();
        this._clearTrail();
        this.player.setVelocity(0, 0);
        this.audio.sfx('death');
        if (this.daily) {
          this._finishDaily();
          return;
        }
        const best = readBest();
        const newBest = this.score.total > best;
        if (newBest) writeBest(this.score.total);
        this.hud.showGameOver({
          escaped: this.locations.escapedCount,
          day: this.dayNight.dayCount,
          minutes: Math.floor(this.elapsed / 60),
          seconds: Math.floor(this.elapsed % 60),
          score: this.score.total,
          stars: this.score.totalStars,
          best: Math.max(best, this.score.total),
          newBest: newBest && this.score.total > 0,
          route: this.route,
        });
      });
      bus.on(E.RESTART, () => this._restart());

      // Arayüz düğmeleri
      bus.on(E.UI_OPEN_PAD, () => this._openPad());
      bus.on(E.UI_TOGGLE_MUTE, () => this._toggleMute());
      bus.on(E.UI_FULLSCREEN, () => GS.toggleFullscreen());
      bus.on(E.UI_MENU, () => this._openMenu());
      bus.on(E.UI_USE_ITEM, (type) => this._useItem(type));
      bus.on(E.UI_GUIDE, (tab) => this._openGuide(tab));
      bus.on(E.UI_EDIT_HERO, () => this._editHero());
      bus.on(E.UI_INTERACT, () => this.interaction.trigger());

      // Ses ayarları
      bus.on(E.VOLUME_CHANGED, ({ channel, value }) => {
        this.audio.setVolume(channel, value);
        this.hud.setMuted(this.audio.muted);
      });
    }

    _openFieldObservation(target, onSave) {
      this.touch.cancelMove();
      this._setGameKeyboard(false);
      GS.field.open(target, this.world.location, {
        onSave, onClose: () => this._setGameKeyboard(true), onFeedback: (sound) => this.audio.sfx(sound),
      });
    }


    _speakResident(obj) {
      const task = this.world.quests.find(({ host }) => host === obj);
      const state = task?.state;
      const canStart = !this.activeQuest && (state === 'available' || state === 'expired');
      const canDeliver = this.activeQuest === task && state === 'returning';
      const quest = task && !this.levelSolved ? {
        title: task.title,
        text: ({
          available: this.activeQuest ? 'Önce açık görevi bitir.' : `${task.destination}. ${task.route} · ${task.seconds} sn`,
          active: 'Mavi işareti izle.',
          returning: 'Kayıt hazır.',
          done: 'Teşekkürler!',
          expired: this.activeQuest ? 'Önce açık görevi bitir.' : 'Süre doldu. Tekrar deneyebilirsin.',
        })[state],
        action: canDeliver ? 'Kaydı teslim et' : state === 'expired' ? 'Tekrar dene' : 'Görevi al',
      } : null;
      this._setGameKeyboard(false);
      this.touch.cancelMove();
      GS.hub.open('dialogue', {
        resident: obj.resident, appearance: obj.appearance, quest,
        onAccept: quest && canDeliver ? () => this._completeFieldQuest(task)
          : quest && canStart ? () => this._acceptFieldQuest(task) : null,
        onClose: () => this._setGameKeyboard(true),
      });
    }

    _refreshTargets() {
      if (!this.world) return;
      const { interactables, crates, residents } = this.world;
      this.targets = [...interactables, ...crates, ...residents];
      if (this.activeQuest?.state === 'active') this.targets.push(this.activeQuest.station);
      if (this.rescueSite?.marker.visible) this.targets.push(this.rescueSite.marker);
      this.interaction.setTargets(this.targets);
    }

    _acceptFieldQuest(task) {
      if (this.activeQuest || this.levelSolved || !['available', 'expired'].includes(task.state)) return;
      this.activeQuest = task;
      task.state = 'active';
      task.deadline = this.elapsed + task.seconds;
      task.host.marker.setText('…');
      task.station.setVisible(true);
      task.station.marker.setVisible(true);
      this._refreshTargets();
      this._updateFieldQuest();
    }

    _updateFieldQuest() {
      const task = this.activeQuest;
      if (task?.state !== 'active') return;
      const left = Math.ceil(task.deadline - this.elapsed);
      if (left > 0) {
        this.hud.setQuest('1/2 · ' + task.destination, left);
        return;
      }
      this._endFieldQuest('expired');
      this.hud.toast('Süre doldu. Görevi yeniden alabilirsin.', 'info');
    }

    _inspectStation(obj) {
      const task = this.activeQuest;
      if (task?.state !== 'active' || task.station !== obj) return;
      const record = () => {
        if (this.activeQuest !== task || task.state !== 'active') return;
        task.state = 'returning';
        task.station.marker.setVisible(false);
        task.host.marker.setText('↩');
        this._refreshTargets();
        this.hud.setQuest('2/2 · Kaydı teslim et');
        this.audio.sfx('interact');
      };
      if (GS.field.root.showModal) this._openFieldObservation({ type: 'station', clue: task }, record);
      else record();
    }

    _endFieldQuest(state) {
      const task = this.activeQuest;
      task.state = state;
      this.activeQuest = null;
      task.station.setVisible(false);
      task.station.marker.setVisible(false);
      task.host.marker.setText(state === 'expired' ? '!' : '✓');
      this._refreshTargets();
      this.hud.setQuest(null);
    }

    _completeFieldQuest(task) {
      if (this.activeQuest !== task || task.state !== 'returning' || this.levelSolved) return;
      this._endFieldQuest('done');
      let reward;
      if (task.item) {
        this.inventory.add(task.item);
        const item = this.cfg.INVENTORY.items[task.item];
        reward = `${item.icon} +1 ${item.label}`;
      } else {
        const added = this.survival.restore('hydration', task.recovery);
        reward = added > 0 ? `💧 +${Math.round(added)} su` : 'Örnek teslim edildi';
      }
      const clue = this.world.interactables.find((target) => target.type === task.observation);
      if (clue && !clue.inspected) {
        clue.markInspected();
        this.found.add(clue.type);
        this.pad.addNote(clue.clue);
        this._updateObjective();
        reward += ' · ' + clue.clue.title + ' ipucu';
      }
      this.audio.sfx('loot');
      this.hud.toast(reward, 'success');
    }

    _bindKeys() {
      const kb = this.input.keyboard;
      Object.entries(this.cfg.INVENTORY.items).forEach(([type, item]) => {
        kb.on(`keydown-${item.key}`, () => this._useItem(type)); // 1 / 2
      });
      kb.on('keydown-P', () => this._openPad());
      kb.on('keydown-M', () => this._toggleMute());
      kb.on('keydown-F', () => GS.toggleFullscreen());
      kb.on('keydown-ESC', () => this._openMenu());
      kb.on('keydown-R', () => {
        if (this.survival.isDead && !this.daily) this.bus.emit(GS.EVENTS.RESTART);
      });
    }

    // ================================================================== //
    //  OYUN DÖNGÜSÜ
    // ================================================================== //
    update(time, delta) {
      if (!this.world) return;
      const dt = Math.min(delta / 1000, 0.1); // sekme arka plandayken dev sıçramaları engelle
      if (this.coach) this.coach.setVisible(!this._isBlocked());
      const dead = this.survival.isDead;
      const halted = this._isHalted();                    // zaman durur
      const blocked = this._isBlocked() || dead;           // oyuncu hareket edemez

      if (!dead && !halted && !this.rescueSite) {
        const gameDt = dt * (this.pad.isOpen ? this.cfg.PAD.timeScale : 1);
        this.elapsed += gameDt;
        if (!this.levelSolved) this.score.tick(gameDt);
        this.dayNight.update(gameDt);                                // 1) Zaman
        this.survival.update(gameDt, this._currentEnvironment());   // 2) Hayatta kalma
      }
      this._updateFieldQuest();
      if (this.trail && Math.hypot(this.player.x - this.trail.end.x, this.player.y - this.trail.end.y) < 42) this._clearTrail();
      if (!blocked && this.weatherRouteAt && this.elapsed >= this.weatherRouteAt) {
        this.weatherRouteAt = null;
        if (this._offerWeatherRoute()) return;
      }

      // 3) Oyuncu ve etkileşim (klavye + dokunmatik)
      this.touch.setEnabled(!blocked);
      if (this.player.keyboardActive) this.touch.cancelMove();
      this.player.tick(blocked, this.touch.update(dt));
      this.interaction.update(!blocked);

      // 4) Görsel güncellemeler
      this.world.update(this.dayNight.lightLevel);
      this.lighting.update(this.dayNight.darkness, this.player);
      this.weatherFX.update(dt);
      this.hud.render(this._hudView());
      const bounds = this.hud.indicatorBounds;
      this.indicators.update(this.cameras.main, this.world.interactables, !blocked && this.showArrows, bounds);
      for (const task of this.world.quests) {
        this.indicators.update(this.cameras.main, [task.station], !blocked && task.state === 'active', bounds, true);
        this.indicators.update(this.cameras.main, [task.host], !blocked && task.state === 'returning', bounds, true);
      }

      if (this.rescueSite) this.indicators.update(this.cameras.main, [this.rescueSite.marker],
        !blocked && this.rescueSite.marker.visible, bounds, true);

      // 5) Ses: ortam karışımı + ayak sesleri (müzik kendi zamanlayıcısıyla çalar)
      this.audio.update(dt, {
        light: this.dayNight.lightLevel,
        waterDistance: this.world.distanceToWater(this.player.x, this.player.y),
        moving: !blocked && this.player.body.speed > 5,
        paused: blocked,
      });
    }

    /** Zaman tamamen durur mu? (menü, rehber, karakter oluşturucu, uçuş) */
    _isHalted() {
      return this._sending || (this.shopReward && !this.rescueSite) || this.rescueFlight.isPlaying
        || this.routeDialog.open || GS.field.isOpen
        || GS.weeklyPanel.isOpen || this.hud.celebrationOpen || this.cinematic
        || this.menu.isOpen || this.traveling || GS.guide.isOpen || GS.creator.isOpen || GS.hub.isOpen;
    }

    /** Oyuncu hareket edemez mi? (duraklama ya da Pad açık) */
    _isBlocked() {
      return this._isHalted() || this.pad.isOpen;
    }

    /** Baştan başla (menü / oyun sonu) */
    _restart() {
      this.scene.restart();
    }

    /**
     * Ortam çarpanları = iklim (gece/gündüz karışımı) × hava olayı × kademe zorluğu.
     * Örn. Çöl gecesi + kum fırtınası + Bölge 5 → su ve ısı çok hızlı düşer.
     */
    _currentEnvironment() {
      if (this.learning) return { hydrationFactor: 0, tempFactor: 0 };
      const climate = GS.CLIMATES[this.world.location.climate];
      const w = this.weather;
      const k = this.tier.decayMultiplier;
      const sheltered = this.trail?.kind === 'sheltered' && this._nearTrail();
      const exposure = (factor) => sheltered && factor > 1 ? 1 + (factor - 1) * 0.25 : factor;
      return {
        hydrationFactor: climate.hydrationFactor * exposure(w.hydration) * k,
        tempFactor: Phaser.Math.Linear(climate.tempDayFactor, climate.tempNightFactor, this.dayNight.nightness) * exposure(w.temp) * k,
      };
    }


    _offerWeatherRoute() {
      if (this.levelSolved || !this.routeDialog.showModal) return false;
      const soil = this.world.interactables.find((obj) => obj.type === 'soil' && !obj.inspected);
      if (!soil) return false;
      this.weatherChoices = GS.Navigation.weatherRoutes(this.world.navigation, this.player, soil);
      if (!this.weatherChoices) return false;
      this.touch.cancelMove();
      this._setGameKeyboard(false);
      const loss = this.weather.hydration > 1 && this.weather.temp > 1 ? 'Su ve ısı kaybı artıyor.'
        : this.weather.hydration > 1 ? 'Su kaybı artıyor.' : 'Isı kaybı artıyor.';
      this.routeDialog.querySelector('#weather-route-context').textContent = `${this.weather.icon} ${this.weather.label} · ${loss}`;
      this.routeDialog.showModal();
      return true;
    }

    _closeWeatherRoute() {
      if (!this.routeDialog.open) return;
      this.weatherChoices = null;
      this.routeDialog.close();
      this._setGameKeyboard(true);
    }

    _takeWeatherRoute(kind) {
      const choice = this.weatherChoices?.[kind];
      if (!choice || !this.routeDialog.open) return;
      this._closeWeatherRoute();
      this._clearTrail();
      const path = [{ x: this.player.x, y: this.player.y }, ...choice.path];
      const graphic = this.add.graphics().setDepth(2);
      const color = kind === 'sheltered' ? 0x93e8a5 : 0xffb55d;
      graphic.lineStyle(12, 0x122d30, 0.72);
      graphic.strokePoints(path, false);
      graphic.lineStyle(4, color, 0.95);
      graphic.strokePoints(path, false);
      this.trail = { kind, path, graphic, end: path.at(-1) };
      this.touch.followRoute(choice.path);
      this.hud.toast(kind === 'sheltered' ? 'Siperli rotada hava etkisi azalır.' : 'Kestirme toprak örneğine çıkar.', 'info');
    }

    _nearTrail() {
      const { path } = this.trail;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const along = Math.max(0, Math.min(1, ((this.player.x - a.x) * dx + (this.player.y - a.y) * dy)
          / (dx * dx + dy * dy || 1)));
        if (Math.hypot(this.player.x - a.x - along * dx, this.player.y - a.y - along * dy) <= 55) return true;
      }
      return false;
    }

    _clearTrail() {
      this.trail?.graphic.destroy();
      this.trail = null;
    }

    // ================================================================== //
    //  TAHMİN → ÖDÜL / CEZA
    // ================================================================== //
    async _handlePrediction(guess) {
      if (this.levelSolved || this.survival.isDead || this._sending) return;
      if (this.weekly && !this.found.has('sunstick')) {
        this.hud.toast('Haftalık rota için önce güneş çubuğunun gölgesini ölç.', 'info');
        this.pad.showMessage('Önce gölgeyi ölç.');
        return;
      }

      const errors = this.evaluator.validate(guess, this.tier.fields);
      if (errors.length) {
        this.pad.showErrors(errors);
        return;
      }
      let authoritative = null;
      if (this.daily && this.daily.ranked) {
        this._sending = true;
        this.pad.setSending(true);
        if (!this._pendingGuess) this._pendingGuess = { guess, id: GS.DailyChallenge.requestId() };
        try {
          authoritative = await GS.daily.guess(this.daily, this.locations.levelNumber, this._pendingGuess.guess, this._pendingGuess.id);
          guess = this._pendingGuess.guess;
          this._pendingGuess = null;
        } catch (err) {
          if (err.lockMs) { this._pendingGuess = null; this.pad.lockSubmit(err.lockMs); }
          this.hud.toast(err.lockMs ? err.message : 'Tahmin sunucuya ulaşmadı. Tekrar gönder: önceki tahmin güvenle yeniden denenecek.', 'danger');
          return;
        } finally {
          this._sending = false;
          if (this.sys.isActive()) this.pad.setSending(false);
        }
        if (!this.sys.isActive() || this._dailyDone) return;
      }
      const result = authoritative ? authoritative.result : this.evaluator.evaluate(guess, this.world.location, {
        fields: this.tier.fields,
        latitudeTolerance: this.tier.latitudeTolerance,
      });
      if (result.isCorrect) this._rewardCorrect(result, authoritative);
      else {
        this._punishWrong(result);
        if (authoritative && authoritative.lockMs) this.pad.lockSubmit(authoritative.lockMs);
      }
    }

    /** DOĞRU: +50 Su ve +50 Isı (çantaya ya da doğrudan), puan + yıldız, ceza silinir */
    _rewardCorrect(result, authoritative) {
      const { bonusAmount, autoApply } = this.cfg.REWARD;
      this.levelSolved = true;
      this._clearTrail();
      if (this.activeQuest) this._endFieldQuest('expired');
      this.locations.markEscaped();
      this.survival.clearPenalty();
      let scored = this.score.finishLevel(this.locations.levelNumber, this.tier.index);
      if (authoritative) {
        scored = authoritative.scored;
        this.score.history[this.score.history.length - 1] = scored;
        this.score.total = authoritative.total;
      }

      if (autoApply) {
        this.survival.restore('hydration', bonusAmount);
        this.survival.restore('bodyTemp', bonusAmount);
      } else {
        this.inventory.add('water');
        this.inventory.add('heat');
      }

      // Kurtuluş haritası + rozetler + günlük sonuç
      const solvedLoc = this.world.location;
      this.route.push({ loc: solvedLoc, stars: scored.stars });
      if (this.daily) this.dailyResults.push({ stars: scored.stars, points: scored.points, wrong: scored.wrong, seconds: scored.seconds });
      if (!this.learning) GS.trophies.report(GS.achievements.levelSolved({
        loc: solvedLoc,
        stars: scored.stars,
        wrongs: scored.wrong,
        seconds: scored.seconds,
        hp: this.survival.hp,
        night: this.dayNight.isNight,
        weather: this.weather.key,
        level: this.locations.levelNumber,
        runScore: this.score.total,
      }));
      const dailyLast = this.daily && this.dailyResults.length >= GS.Daily.REGIONS;
      const weeklyLast = this.weekly && this.weeklyStage === this.weekly.steps.length - 1;

      this._updateObjective();
      const loc = this.world.location;
      const climate = GS.CLIMATES[loc.climate];
      const badges = [
        `📍 ${loc.latitude}° ${GS.HEMISPHERES[loc.hemisphere].label}`,
        `${climate.icon} ${climate.label}`,
      ];
      if (this.tier.fields.includes('landform')) {
        const lf = GS.LANDFORMS[loc.landform];
        badges.push(`${lf.icon} ${lf.label} · ${loc.elevation.toLocaleString('tr-TR')} m`);
      }
      if (this.tier.fields.includes('continent')) {
        const ct = GS.CONTINENTS[loc.continent];
        badges.push(`${ct.icon} ${ct.label}`);
      }
      const nextLabel = weeklyLast ? 'Gölge karşılaştırmasını gör'
        : dailyLast ? 'Sonuçları gör' : 'Sonraki bölgeye uç';
      this.pad.showResult(result, {
        name: loc.name,
        badges,
        stars: scored.stars,
        points: scored.points,
        nextLabel,
      });
      const status = this.pad.el.result.querySelector('.shop-quest-reward');
      const next = this.pad.el.result.querySelector('#pad-next');
      next.disabled = true;
      const rewards = [];
      if (!this.learning && GS.shop) {
        const observations = [...this.found];
        if (this.weekly) rewards.push(GS.shop.recordWeekly(this.weekly, this.weeklyStage, loc.id, scored.stars, observations));
        else rewards.push(GS.shop.rewardLocation(loc.id, { stars: scored.stars, repeatable: !this.daily, observations }));
        if (dailyLast) rewards.push(GS.shop.rewardDaily(this.daily.key));
      }
      const solvedWorld = this.world;
      const rescue = this._startRescue();
      const completion = Promise.all([rescue, Promise.allSettled(rewards)]).then(([, results]) => {
        if (this.world !== solvedWorld || !this.sys.isActive() || !status.isConnected) return;
        const coins = results.reduce((sum, item) => sum + (item.value?.coins || 0), 0);
        const failed = results.some((item) => item.status === 'rejected' || item.value?.reason === 'storage');
        if (this.weekly) {
          this.weeklySaveFailed = !results[0]?.value?.ok;
          this.weeklyProgress = results[0]?.value?.progress;
        }
        if (coins || failed || this.weeklySaveFailed) {
          const balance = GS.shop.snapshot().coins.toLocaleString('tr-TR');
          const earned = coins ? `🪙 +${coins} Keşif Jetonu · Bakiye ${balance}` : '';
          const error = this.weeklySaveFailed ? 'Rota ilerlemesi kaydedilemedi. Ana menüden rotayı tekrar aç.'
            : failed ? 'Jeton ödülü bu cihaza kaydedilemedi.' : '';
          status.textContent = [earned, error].filter(Boolean).join(' ');
          status.hidden = false;
        }
        const label = this.weeklySaveFailed ? 'Ana menüye dön' : nextLabel;
        next.disabled = false;
        next.textContent = label;
        this.pad.open(null, { quiet: true });
        const visible = (coins > 0 || scored.stars === 3) && this.hud.showCelebration({
          place: loc.name, stars: scored.stars, points: scored.points, coins, nextLabel: label,
        });
        this.audio.sfx(visible ? 'celebration' : 'correct');
      }).finally(() => {
        if (this.shopReward === completion) this.shopReward = null;
      });
      this.shopReward = completion;
    }

    _startRescue() {
      const usesBeacon = !this.daily && !this.weekly && !this.learning && this.locations.levelNumber % 2 === 0;
      const position = usesBeacon && GS.Navigation.landingSite(this.world.navigation, this.player, this.targets);
      this.touch.cancelMove();
      if (!position) {
        const flight = this.rescueFlight.play();
        if (this.rescueFlight.isPlaying) this.pad.close();
        return flight;
      }
      const marker = new GS.Interactable(this, position.x, position.y, {
        type: 'beacon', texture: 'sunstick', prompt: 'Kurtarma işaretini yak',
        marker: { text: '🚁', color: '#8bd2d5' },
      });
      const ring = this.add.circle(position.x, position.y, 30, 0x75e2bd, 0.2)
        .setStrokeStyle(3, 0x91f1c3, 0.9).setDepth(3);
      this.pad.close();
      this.hud.setObjective({
        clueIds: [], found: this.found, solved: true, fields: this.tier.fields,
        solvedTitle: 'Koordinat doğru', solvedHint: GS.Device.say(
          'Açık alana git, <kbd>E</kbd> ile kurtarma işaretini yak',
          'Açık alandaki kurtarma işaretine dokun'),
      });
      return new Promise((resolve) => {
        this.rescueSite = { ...position, marker, ring, resolve };
        this._refreshTargets();
      });
    }

    _finishRescueSite() {
      const site = this.rescueSite;
      this.touch.cancelMove();
      site.marker.markInspected();
      site.marker.setVisible(false);
      site.marker.marker.setVisible(false);
      site.ring.setFillStyle(0xfdb75f, 0.68).setStrokeStyle(4, 0xffe3a0, 1);
      this._refreshTargets();
      this.audio.sfx('interact');
      this.rescueFlight.play(site).then(() => {
        if (this.rescueSite !== site) return;
        this._clearRescueSite();
        this._updateObjective();
      });
    }

    _clearRescueSite() {
      const site = this.rescueSite;
      if (!site) return;
      this.rescueSite = null;
      this.indicators.remove(site.marker);
      site.marker.destroy();
      site.ring.destroy();
      site.resolve();
    }

    /**
     * YANLIŞ: Su ve Isı anında düşer + barlar bir süre kat kat hızlı düşer.
     * Aynı bölgedeki her yanlış bir öncekinden, her bölge bir öncekinden ağırdır
     * (CONFIG.WRONG_GUESS). 3. yanlıştan sonra çanta dolu değilse kâşif yaşayamaz.
     */
    _punishWrong(result) {
      const W = this.cfg.WRONG_GUESS;
      const level = this.locations.levelNumber;
      this.levelWrongs += 1;
      this.wrongsTotal += 1;
      if (this.learning) {
        this.score.recordWrong();
        this.pad.showResult(result, null, { text: 'Ceza yok' });
        this.audio.sfx('wrong');
        return;
      }
      const pen = GS.Progression.wrongPenalty(W, this.levelWrongs, level);
      this.survival.drain('hydration', pen.drain);
      this.survival.drain('bodyTemp', pen.drain);
      this.survival.startPenalty(pen.duration, pen.multiplier);
      this.score.recordWrong();
      this.pad.showResult(result, null, {
        text: `Su/ısı −${pen.drain} · ${pen.duration} sn`,
      });
      this.audio.sfx('wrong');
      this.cameras.main.shake(260, 0.004 + Math.min(this.levelWrongs, 3) * 0.003);
      this.cameras.main.flash(220, 160, 20, 20, false);
    }

    /** Çantadan eşya kullan (1: Su Matarası, 2: Isı Paketi) */
    _useItem(type) {
      if (this.cinematic || this.survival.isDead || this.menu.isOpen) return;
      const item = this.cfg.INVENTORY.items[type];

      if (!this.inventory.has(type)) {
        this.hud.toast(`${item.label} kalmadı. Doğru tahminle ya da 📦 sandıklardan kazan.`, 'info');
        return;
      }
      if (this.survival.isFull(item.stat)) {
        this.hud.toast(`${item.label}: bar zaten dolu`, 'info');
        return;
      }
      this.inventory.consume(type);
      if (!this.learning) GS.achievements.itemUsed();
      const gained = this.survival.restore(item.stat, this.cfg.REWARD.bonusAmount);
      this.hud.toast(`${item.icon} ${item.label} kullanıldı: +${Math.round(gained)}`, 'success');
      this.audio.sfx('item');
    }

    /**
     * Yardım sandığı: hangi bar daha düşükse ona yarayan eşya çıkar.
     * Görünür olsun diye: sandık zıplayıp açılır, parıltılar saçılır, eşyanın
     * simgesi sandıktan yükselir ve ekranın ortasında büyük bir "ganimet"
     * kartı çıkar; kart kapanırken simge çantadaki yuvasına uçar.
     */
    _openCrate(crate) {
      if (crate.inspected) return;
      crate.markInspected();
      const type = this.survival.hydration <= this.survival.bodyTemp ? 'water' : 'heat';
      this.inventory.add(type);
      const item = this.cfg.INVENTORY.items[type];
      if (!this.learning) GS.trophies.report(GS.achievements.crateOpened());

      // 1) Sandık: zıpla, kapak açılsın
      this.tweens.add({
        targets: crate, scaleX: 1.25, scaleY: 0.8, duration: 90, yoyo: true,
        onComplete: () => crate.setTexture('crate_open'),
      });
      // 2) Parıltı patlaması (eşyanın rengiyle)
      const color = type === 'water' ? [0x8fd8ff, 0xffffff, 0x4fb0d6] : [0xffb15c, 0xffffff, 0xff7a2f];
      const burst = this.add.particles(crate.x, crate.y - 10, 'p_spark', {
        speed: { min: 90, max: 220 }, angle: { min: 200, max: 340 }, gravityY: 260,
        lifespan: 900, scale: { start: 1.3, end: 0 }, rotate: { min: 0, max: 360 },
        tint: color, quantity: 26, emitting: false,
      }).setDepth(4600);
      burst.explode(26);
      this.time.delayedCall(1200, () => burst.destroy());
      // 3) Simge sandıktan yükselir
      const icon = this.add.text(crate.x, crate.y - 20, `${item.icon}+1`, {
        fontFamily: 'Atkinson Hyperlegible, Segoe UI, Arial, sans-serif', fontSize: '22px', fontStyle: 'bold',
        color: '#ffffff', stroke: '#0f2a2e', strokeThickness: 5,
      }).setOrigin(0.5).setDepth(4700);
      this.tweens.add({ targets: icon, y: crate.y - 78, alpha: { from: 1, to: 0 }, duration: 1400, ease: 'Cubic.Out', onComplete: () => icon.destroy() });
      this.cameras.main.shake(120, 0.003);

      // 4) Ekranın ortasında ganimet kartı → simge çantaya uçar
      this.hud.showLoot({
        type,
        icon: item.icon,
        label: item.label,
        effect: type === 'water' ? `+${this.cfg.REWARD.bonusAmount} su` : `+${this.cfg.REWARD.bonusAmount} vücut ısısı`,
        key: type === 'water' ? '1' : '2',
        count: this.inventory.getCounts()[type],
      });
      this.audio.sfx('loot');
    }

    // ================================================================== //
    //  BÖLGE YÖNETİMİ
    // ================================================================== //

    /** Uçuş perdesi → yeni bölge yüklenir → perde kalkar */
    /**
     * Uçuş perdesi: kurtulunan yer dünya haritasına bayrak olarak dikilir (RouteMap),
     * sonra yeni bölge yüklenir. "Devam" / Enter / dokunuş ile beklemeden geçilebilir.
     */
    async _travelToNext() {
      if (this.traveling) return;
      this.traveling = true;
      if (this.shopReward) await this.shopReward;
      if (!this.sys.isActive()) return;
      this.pad.close();
      if (this.weeklySaveFailed) return GS.returnToMainMenu();
      if (this.weekly && this.weeklyStage === this.weekly.steps.length - 1) {
        GS.weeklyPanel.open(this.weekly, this.weeklyProgress, { onClose: () => GS.returnToMainMenu() });
        return;
      }
      const final = !!this.daily && this.dailyResults.length >= GS.Daily.REGIONS;
      this.hud.showTravel({ route: this.route, final });
      this.audio.sfx('arrive');
      // Perde HTML'dir ve gerçek zamanla oynar; bu yüzden Phaser saati yerine
      // tarayıcı saati kullanılır (yavaş bilgisayarda kare hızı düşse de takılmaz).
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (GS.hub.isOpen) GS.hub.close();
        window.clearTimeout(this._travelTimer);
        this._travelSkipOff();
        if (!this.sys.isActive()) return;
        this.hud.hideTravel();
        if (final) {
          this._finishDaily();
          return;
        }
        this._loadNextLocation();
        this.traveling = false;
      };
      // Önce animasyon biraz oynasın (yanlışlıkla çift tıklama geçmesin)
      const startedAt = performance.now();
      const skip = (e) => {
        if (performance.now() - startedAt < 700) return;
        if (e.type === 'keydown' && !['Enter', ' ', 'Escape'].includes(e.key)) return;
        if (e.type === 'keydown') e.preventDefault(); // aynı tuş, ardından açılan pencerede bir düğmeye basmasın
        finish();
      };
      const travelEl = document.getElementById('travel');
      travelEl.addEventListener('click', skip);
      document.addEventListener('keydown', skip);
      this._travelSkipOff = () => {
        travelEl.removeEventListener('click', skip);
        document.removeEventListener('keydown', skip);
        this._travelSkipOff = () => {};
      };
      this._travelTimer = window.setTimeout(finish, final ? 3200 : 3600);
    }

    /** Günlük meydan okuma bitti (5 bölge tamam ya da kâşif öldü): sonuç kartı */
    _finishDaily() {
      if (this._dailyDone) return;
      this._dailyDone = true;
      this.traveling = true; // oyun dursun
      this.pad.close();
      this.menu.close();
      const { unlocked } = GS.daily.finish({
        run: this.daily,
        results: this.dailyResults,
        score: this.score.total,
        timeMs: this.daily.ranked ? Date.now() - this._dailyStartedAt : this.elapsed * 1000,
        route: this.route,
        wrongs: this.wrongsTotal,
      });
      GS.trophies.report(unlocked);
    }

    _loadNextLocation() {
      if (this.daily) {
        this._loadDailyLocation();
        return;
      }
      if (this.weekly) {
        this._loadWeeklyLocation();
        return;
      }
      const location = this.locations.next();
      const n = this.locations.levelNumber;
      const tiers = this.cfg.PROGRESSION.tiers;
      const tier = GS.Progression.tierFor(n, tiers);
      const options = GS.CLIMATE_WEATHER[location.climate];
      const key = n === 3 && !this.learning && options?.length
        ? options[0] : GS.WeatherPicker.pick(location.climate, tier.weatherChance, GS.CLIMATE_WEATHER);
      const weather = GS.WEATHERS[key];
      // Regular exploration becomes scarce as the player learns to use supplies.
      const crates = this.learning ? tier.crates : Number(n <= 2 || n % 3 === 0);
      this._buildLocation(location, tier, weather, { crates, label: `Bölge ${n}`, levelNumber: n });
      this._afterLocationLoaded(n, tier, weather);
    }

    _loadWeeklyLocation() {
      if (this.weeklyStage >= this.weekly.steps.length) {
        GS.returnToMainMenu();
        return;
      }
      const n = this.locations.levelNumber ? this.locations.levelNumber + 1 : this.weeklyStage + 1;
      this.weeklyStage = n - 1;
      const { location, seed } = this.weekly.steps[this.weeklyStage];
      this.locations.levelNumber = n;
      this.locations.current = location;
      const tier = GS.Progression.tierFor(1, this.cfg.PROGRESSION.tiers);
      const weather = GS.WEATHERS.clear;
      this._buildLocation(location, tier, weather, {
        crates: tier.crates, label: `Haftalık bölge ${n}/3`, levelNumber: n, seed,
      });
      this.hud.setRegionLabel(`Haftalık ${n}/3`);
      this.hud.toast('Gölgeyi ölç, ardından Pad’den koordinatı gönder.', 'info');
    }

    /** Günlük: bölge, hava ve harita (tohum) günün planından; herkes için aynı */
    _loadDailyLocation() {
      const n = this.locations.levelNumber + 1;
      const step = this.daily.plan[n - 1];
      this.locations.levelNumber = n;
      this.locations.current = step.location;
      const tiers = this.cfg.PROGRESSION.tiers;
      const tier = GS.Progression.tierFor(n, tiers);
      const weather = GS.WEATHERS[step.weather] || GS.WEATHERS.clear;
      this._buildLocation(step.location, tier, weather, {
        crates: tier.crates, label: `Günlük ${n}/${GS.Daily.REGIONS}`, levelNumber: n, seed: step.seed,
      });
      this.hud.setRegionLabel(`📅 Günlük ${n}/${GS.Daily.REGIONS}`);
      if (n === 1) this.hud.toast(`📅 Günlük meydan okuma${this.daily.ranked ? '' : ' (antrenman)'}: bugün herkes aynı 5 bölgede!`, 'info');
      this._afterLocationLoaded(n, tier, weather);
    }

    _afterLocationLoaded(n, tier, weather) {
      const tiers = this.cfg.PROGRESSION.tiers;
      if (!this.learning) GS.trophies.report(GS.achievements.levelReached(n));

      if (!this.learning && n === this.cfg.GUIDE_ARROWS.untilLevel + 1) {
        // Okların kalktığı ilk bölge: oyuncuya söyle (yeni kademe afişiyle çakışmasın diye biraz sonra)
        window.setTimeout(() => {
          if (this.sys.isActive() && this.locations.levelNumber === n) {
            this.hud.toast('🧭 Artık yön okları yok: ipuçlarını haritada kendin keşfet!', 'info');
          }
        }, 4500);
      }
      if (GS.Progression.isUnlockLevel(n, tiers) && tier.unlock) {
        this.hud.showUnlock(tier.unlock);
      } else if (weather.key !== 'clear') {
        this.hud.toast(`${weather.icon} ${weather.label}: ${weather.why}`, 'info');
      }
    }

    /**
     * Bir konumu haritaya kur ve tüm sistemleri ona göre sıfırla.
     * @param {object} location
     * @param {object} tier   kademe (index dahil)
     * @param {object} weather GS.WEATHERS öğesi
     * @param {{crates:number, label:string, levelNumber:number, seed?:number}} opts
     *   seed verilirse harita bu tohumla kurulur → aynı tohum = aynı harita (çevrim içi yarış)
     */
    _buildLocation(location, tier, weather, { crates, label, levelNumber, seed }) {
      this._clearTrail();
      this._clearRescueSite();
      if (this.world) {
        this.worldCollider.destroy();
        this.world.destroy();
      }
      this.indicators.clear();
      this.showArrows = this._arrowsFor(levelNumber);
      this.tier = tier;
      this.weather = weather;
      this.weatherRouteAt = this.scene.key === 'GameScene' && !this.daily && !this.weekly && !this.learning
        && (weather.hydration > 1 || weather.temp > 1) ? this.elapsed + 2 : null;
      const clues = GS.ClueFactory.build(location, tier.clues, { landforms: GS.LANDFORMS });

      this.player.setPosition(this.spawn.x, this.spawn.y);
      this.player.body.reset(this.spawn.x, this.spawn.y);
      const fieldQuest = this.scene.key === 'GameScene' && !this.daily && !this.weekly && !this.learning;
      const build = () => this.worldBuilder.build(location, clues, this.spawn, { crates, fieldQuest });
      if (seed === undefined) {
        this.world = build();
      } else {
        // Zemin dokusu ilk kez üretilirken rastgele sayı tüketir; tohumlu bölümden ÖNCE hazırlanır,
        // yoksa dokusu hazır olan ile olmayan oyuncunun haritası farklılaşırdı
        this.worldBuilder.prepare(location);
        this.world = GS.SeededRandom.run(seed, build);
      }
      // Sabit çizimleri resme dönüştür (her karede yeniden çizilmesin → kasma olmaz)
      this.worldBuilder.bake();
      this.worldCollider = this.physics.add.collider(this.player, this.world.obstacles);
      this.activeQuest = null;
      this.hud.setQuest(null);
      this._refreshTargets();
      this.levelSolved = false;
      this.levelWrongs = 0; // bu bölgedeki yanlış sayısı (ceza her yanlışta ağırlaşır)
      this.found = new Set();
      this.score.startLevel();

      this.pad.resetForLocation(label, tier);
      this.hud.setRegion(levelNumber, this.learning ? 'Öğrenme modu · ceza yok' : tier.name);
      this._updateObjective();
      this.hud.setWeather(weather);
      this.weatherFX.set(weather);
      this.audio.setClimate(location.climate, weather);
      this.audio.sfx('arrive');
    }

    /**
     * Ekran kenarındaki sarı yön okları: yalnız ilk bölgelerde (öğrenme).
     * Sonrasında ipuçlarını oyuncu kendisi keşfeder. (RaceScene: hiç yok)
     */
    _arrowsFor(levelNumber) {
      return !!this.weekly || this.learning || levelNumber <= this.cfg.GUIDE_ARROWS.untilLevel;
    }

    _updateObjective() {
      if (this.coach) this.coach.update(this.found, this.tier.clues, this.levelSolved);
      this.hud.setObjective({
        clueIds: this.tier.clues,
        found: this.found,
        solved: this.levelSolved,
        fields: this.tier.fields,
      });
    }

    // ================================================================== //
    //  YARDIMCILAR
    // ================================================================== //

    /**
     * Ekran boyutuna göre yakınlaştırma: her ekranda benzer ALANDA dünya görünür.
     * Alan esaslı olduğu için telefon dikey de tutulsa yatay da tutulsa aynı
     * miktarda harita görünür (dikeyde daha uzun, yatayda daha geniş).
     */
    _applyZoom() {
      const { width, height } = this.scale;
      const c = this.cfg.CAMERA;
      const byArea = Math.sqrt((width * height) / (c.viewWidth * c.viewHeight));
      const zoom = Phaser.Math.Clamp(byArea, c.minZoom, c.maxZoom);
      this.cameras.main.setZoom(zoom * (this._zoomMul || 1));
    }

    // ================================================================== //
    //  AÇILIŞ ANİMASYONU (IntroCutscene yönetir)
    // ================================================================== //

    /** Sahne 3: Dr. Geo yerde gözlerini açar, kalkar, üstünü silkeler */
    cineWake() {
      const p = this.player;
      this.tweens.add({
        targets: p, angle: 0, duration: 650, ease: 'Back.Out', delay: 200,
        onComplete: () => {
          // Üstünü silkele: sağa sola hızlı kıpırdama + toz
          this.tweens.add({ targets: p, x: p.x + 3, duration: 60, yoyo: true, repeat: 5 });
          const dust = this.add.particles(p.x, p.y - 14, 'p_dust', {
            speed: { min: 20, max: 60 }, angle: { min: 180, max: 360 }, lifespan: 700,
            alpha: { start: 0.8, end: 0 }, scale: { start: 0.8, end: 0.2 }, quantity: 10, emitting: false,
          }).setDepth(p.depth + 1);
          dust.explode(14);
          this.time.delayedCall(900, () => dust.destroy());
          // Sağa sola bak: neredeyim?
          ['left', 'right', 'down'].forEach((dir, i) => this.time.delayedCall(700 + i * 520, () => {
            p.facing = dir;
            p.setFrame(`${dir}-0`);
          }));
        },
      });
    }

    /** Sahne 4: kamera kâşiften uzaklaşır, çevre görünür */
    cineZoomOut(duration = 2400) {
      this.tweens.addCounter({
        from: this._zoomMul, to: 1, duration, ease: 'Cubic.InOut',
        onUpdate: (tw) => {
          this._zoomMul = tw.getValue();
          this._applyZoom();
        },
      });
    }

    /** Animasyon bitti ya da geçildi: oyun başlar */
    endCinematic() {
      if (!this.cinematic) return;
      this.cinematic = false;
      this.tweens.killTweensOf(this.player);
      this.player.setAngle(0);
      this._zoomMul = 1;
      this._applyZoom();
      document.body.classList.remove('cine', 'cine-hud');
      this._setGameKeyboard(true);
      this.audio.sfx('arrive');
    }

    _openPad() {
      if (this.cinematic || this.survival.isDead || this.menu.isOpen || this.traveling
          || this.rescueFlight.isPlaying || this.routeDialog.open || GS.field.isOpen || this.shopReward) return;
      this.pad.open(null);
    }

    _openMenu() {
      if (this.cinematic || this.survival.isDead || this.pad.isOpen
        || this.traveling || this.hud.celebrationOpen || (this.shopReward && !this.rescueSite)
        || this.rescueFlight.isPlaying || this.routeDialog.open || GS.field.isOpen) return;
      this.menu.setRoute(this.route);
      this.menu.open();
    }

    /** Rehber: Pad ya da menünün üstünde açılır; kapanınca altındaki pencereye dönülür */
    _openGuide(tab) {
      GS.guide.open(tab);
    }

    /** Karakter oluşturucu (menüden): kaydedilince karakter anında değişir */
    _editHero() {
      this.menu.close();
      this._setGameKeyboard(false);
      GS.hub.open('profile', {
        onSave: (appearance) => {
          this.hero = appearance;
          this.player.setAppearance(appearance);
          this.hud.setHero(appearance);
          this.hud.toast(`${appearance.name} hazır!`, 'success');
        },
        onClose: () => this._setGameKeyboard(true),
      });
    }

    _toggleMute() {
      const muted = this.audio.toggleMute();
      this.hud.setMuted(muted);
      this.hud.toast(muted ? '🔇 Ses kapalı' : '🔊 Ses açık', 'info');
    }

    /** Pad/menü açıkken Phaser klavyeyi bırakır ki form alanları tuşları alabilsin */
    _setGameKeyboard(enabled) {
      const kb = this.input.keyboard;
      kb.enabled = enabled;
      kb.resetKeys(); // basılı kalmış tuş hatasını önler
      if (enabled) kb.enableGlobalCapture();
      else kb.disableGlobalCapture();
    }

    /** HUD'ın ihtiyaç duyduğu tüm veriler tek nesnede */
    _hudView() {
      return {
        survival: this.survival.getState(),
        clock: this.dayNight.formatClock(),
        day: this.dayNight.dayCount,
        phase: this.dayNight.phase,
        inventory: this.inventory.getCounts(),
        escaped: this.locations.escapedCount,
        score: this.score.total,
      };
    }

    /** Sahne kapanırken DOM dinleyicilerini temizle (restart'ta çift kayıt olmasın) */
    _teardown() {
      GS.field.close();
      this._closeWeatherRoute();
      this.routeDialog.removeEventListener('click', this.routePressed);
      this.routeDialog.removeEventListener('cancel', this.routeCancelled);
      this._clearTrail();
      this._clearRescueSite();
      this.rescueFlight.destroy();
      window.clearTimeout(this._travelTimer);
      if (this._travelSkipOff) this._travelSkipOff();
      if (this.coach) this.coach.destroy();
      this.weatherFX.clear();
      this.lighting.destroy();
      this.pad.destroy();
      this.menu.destroy();
      this.hud.destroy();
      this.indicators.destroy();
      this.touch.destroy();
      this.bus.clear();
      this.scale.off('resize', this._onResize);
      document.removeEventListener('fullscreenchange', this._onFullscreenChange);
      this.input.keyboard.enabled = true;
      this.input.keyboard.enableGlobalCapture();
      this.world = null;
      document.body.classList.remove('cine', 'cine-hud');
    }
  }

  /** En iyi puan tarayıcıda saklanır */
  function readBest() {
    try {
      return Number(window.localStorage.getItem(BEST_KEY)) || 0;
    } catch (e) {
      return 0;
    }
  }

  function writeBest(value) {
    try {
      window.localStorage.setItem(BEST_KEY, String(value));
    } catch (e) {
      /* depolama kapalı */
    }
  }

  GS.GameScene = GameScene;
  GS.readBestScore = readBest;
})(window.GS = window.GS || {});
