/**
 * ============================================================================
 *  GeoStrand: Enlemden Kaçış — Giriş Noktası
 * ============================================================================
 *  • İlk açılışta "Göreve başla" → önce "Kâşifini hazırla" ekranı, sonra oyun.
 *    Kâşif kayıtlıysa doğrudan oyuna geçilir ("Kâşifi düzenle" ile değiştirilebilir).
 *  • Oyun tuvali TÜM PENCEREYİ kaplar (Phaser.Scale.RESIZE).
 *  • Tam ekran: F tuşu ya da ⛶ düğmesi (HTML arayüzü de tam ekranda kalır).
 *  • Ses tarayıcı kuralı gereği ancak kullanıcı etkileşiminde başlatılabilir.
 *  • Rehber ve karakter oluşturucu oyundan önce de kullanılabildiği için
 *    burada, sahneden bağımsız olarak bir kez oluşturulur (GS.guide, GS.creator).
 *  • Çevrim içi yarış: "🌍 Çevrim içi yarış" → lobi (hızlı eşleşme / oda) →
 *    yarış başlayınca RaceScene. Oyun bir sunucudan açılmalıdır (README).
 *  Sahne sırası: BootScene (dokular) → GameScene (tek oyunculu) ya da RaceScene (yarış).
 * ============================================================================
 */
(function (GS) {
  'use strict';

  /** Tam ekranı aç/kapat (desteklenmiyorsa sessizce geçer) */
  GS.toggleFullscreen = function toggleFullscreen() {
    const doc = document;
    if (doc.fullscreenElement) {
      doc.exitFullscreen().catch(() => {});
    } else if (doc.documentElement.requestFullscreen) {
      doc.documentElement.requestFullscreen().catch(() => {});
    }
  };

  // Sahneden bağımsız parçalar
  GS.audio = new GS.AudioEngine();          // ayarlar okunur, çalma ilk tıklamada başlar
  GS.creator = new GS.CharacterCreator(document);
  GS.guide = new GS.Guide(document);
  GS.cutscene = new GS.IntroCutscene(document);
  // Rozetler (kalıcı istatistik) + vitrin, günlük meydan okuma
  GS.achievements = new GS.Achievements(safeStorage());
  GS.soloOpeningHistory = new GS.SoloOpeningHistory(safeStorage());
  GS.trophies = new GS.Trophies(document, GS.achievements);
  GS.daily = new GS.DailyChallenge(document);
  GS.field = new GS.FieldObservation(document);
  GS.weeklyPanel = new GS.WeeklyPanel(document);
  GS.shop = new GS.ExplorerShop(safeStorage(), navigator.locks, GS.LOCATIONS.map((location) => location.id), {
    previousHero: GS.HeroStore.load(),
    defaultHero: GS.CharacterRenderer.DEFAULT,
  });
  GS.hub = new GS.PlayerHub(document);
  GS.dailyRun = null;
  GS.weeklyRun = null;
  GS.learningMode = false;
  GS.daily.retryPending();
  window.addEventListener('online', () => GS.daily.retryPending());

  /** localStorage kapalıysa (gizli sekme vb.) hata vermesin */
  function safeStorage() {
    try {
      const k = '__gs_test';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  const intro = document.getElementById('intro');

  /** Başlık ekranındaki günlük meydan okuma durumu */
  function refreshDailyStatus() {
    const st = GS.daily.status();
    const statusEl = document.getElementById('daily-status');
    const streakEl = document.getElementById('daily-streak');
    const btn = document.getElementById('btn-daily');
    if (st.played) {
      const t = st.today;
      statusEl.textContent = `✔ Bugün: ${t.solved}/5 bölge · ${t.score.toLocaleString('tr-TR')} puan`;
      btn.classList.add('done');
    } else if (st.abandoned) {
      statusEl.textContent = 'Bugünkü hakkın yarıda kaldı · antrenman yapabilirsin';
      btn.classList.add('done');
    } else {
      statusEl.textContent = `${st.label} · herkese aynı 5 bölge`;
      btn.classList.remove('done');
    }
    streakEl.textContent = `🔥 ${st.streak}`;
    streakEl.classList.toggle('hidden', st.streak < 1);
  }
  refreshDailyStatus();

  function weeklyState() {
    const plan = GS.WeeklyExpedition.plan(GS.Daily.dateKey(), GS.Daily.hash, GS.LOCATIONS);
    const saved = GS.shop.snapshot().weekly;
    const progress = saved.key === plan.key ? saved.stars : [];
    return { plan, progress };
  }

  function openWeekly() {
    if (GS.game || GS._startingDaily || GS.creator.isOpen || GS.cutscene.isPlaying || GS.lobby.isOpen
      || GS.hub.isOpen || GS.weeklyPanel.isOpen || document.getElementById('btn-race').disabled) return;
    const { plan, progress } = weeklyState();
    GS.weeklyPanel.open(plan, progress, { start: startWeekly });
  }

  function startWeekly() {
    if (GS.game) return;
    const { plan, progress } = weeklyState();
    if (progress.length >= plan.steps.length) {
      openWeekly();
      return;
    }
    GS.audio.init();
    if (!GS.creator.hasSaved) {
      GS.creator.open({ mode: 'start', onSave: startWeekly });
      return;
    }
    GS.weeklyRun = plan;
    launch();
  }

  const { plan: weeklyPlan, progress: weeklyProgress } = weeklyState();
  document.getElementById('weekly-status').textContent = weeklyProgress.length
    ? weeklyPlan.title + ' · ' + weeklyProgress.length + '/' + weeklyPlan.steps.length
    : weeklyPlan.title + ' · +' + weeklyPlan.reward + ' jeton';

  function refreshIntroPortrait() {
    GS.CharacterRenderer.drawPortrait(document.getElementById('intro-portrait'), GS.creator.equipped);
  }
  refreshIntroPortrait();

  /**
   * Phaser oyununu kur.
   * @param {boolean} [cinematic] true: açılış animasyonu sürüyor (kamera yakın, kâşif yerde, HUD gizli)
   * @param {string} [sceneKey] 'GameScene' (tek oyunculu) | 'RaceScene' (çevrim içi yarış)
   */
  function launch(cinematic = false, sceneKey = 'GameScene') {
    intro.classList.add('hidden');
    GS.audio.init();
    if (GS.game) {
      // Oyun zaten kurulu (ör. özel odada yeni yarış): sahne çalışmıyorsa başlat
      if (!GS.game.scene.isActive(sceneKey)) GS.game.scene.start(sceneKey);
      return;
    }
    GS.cinematicStart = cinematic;
    GS.startScene = sceneKey;
    GS.game = new Phaser.Game({
      type: Phaser.AUTO,              // WebGL varsa onu, yoksa Canvas kullan
      parent: 'game-container',
      backgroundColor: '#08181b',
      // İki ekran kartlı dizüstülerde güçlü olanı iste (tarayıcı izin verirse)
      powerPreference: 'high-performance',
      physics: {
        default: 'arcade',
        arcade: { debug: false },     // true yaparsanız çarpışma kutuları görünür
      },
      scale: {
        mode: Phaser.Scale.RESIZE,    // tuval her zaman pencere kadar
        width: window.innerWidth,
        height: window.innerHeight,
      },
      input: { activePointers: 3 },   // dokunmatik: joystick + düğmeler aynı anda
      // Yavaş cihazda da oyun gerçek hızda aksın: Phaser açılışta 120 kare boyunca zamanı
      // 60 fps'ye göre kısıyordu (30 fps'lik telefonda ilk 4 sn yarı hız). Kısa tutulur.
      fps: { panicMax: 10 },
      scene: [GS.BootScene, GS.GameScene, GS.RaceScene],
    });
    // Pencere görünür ama odakta değilken (projeksiyon, başka pencereye tıklama) Phaser zamanı
    // yine kısar ve oyun ağır çekime girer. Sekme gerçekten gizlenince Phaser oyunu zaten
    // duraklattığı için, odak kaybında kısma kapatılır.
    GS.game.events.on(Phaser.Core.Events.BLUR, () => {
      GS.game.loop.inFocus = true;
    });
  }

  /**
   * Ana menüye dön (Esc menüsü / oyun sonu). Oyunun tüm durumu temiz bir
   * şekilde sıfırlansın diye sayfa yeniden yüklenir; en iyi puan, kâşif ve
   * ses ayarları tarayıcıda saklandığı için kaybolmaz. Tam ekrandaysa
   * yeniden yükleme tam ekrandan çıkarır, bu yüzden önce çıkılır.
   */
  GS.returnToMainMenu = function returnToMainMenu({ quickMatch = false } = {}) {
    const go = async () => {
      const reward = activeScene()?.shopReward;
      if (reward) await reward;
      try {
        // "Yeni rakip ara": sayfa yenilenince hızlı eşleşme kendiliğinden başlar
        if (quickMatch) sessionStorage.setItem(AUTO_QUICK, '1');
      } catch (e) { /* depolama kapalı */ }
      window.location.reload();
    };
    // Çevrim içi yarıştaysak odadan düzgünce çık (yoksa 60 sn "bağlantısı koptu" görünürdü)
    if (GS.net && GS.net.session) {
      GS.net.leave();
      setTimeout(() => (document.fullscreenElement ? document.exitFullscreen().then(go, go) : go()), 150);
      return;
    }
    if (document.fullscreenElement) document.exitFullscreen().then(go, go);
    else go();
  };
  document.getElementById('btn-home').addEventListener('click', () => GS.returnToMainMenu());

  /** Hikâye girişini oynat; patlama anında oyunu sinematik modda kurar */
  function playStory() {
    intro.classList.add('hidden');
    GS.cutscene.play({
      hero: GS.creator.equipped,
      launchGame: () => launch(true),
    });
  }

  /**
   * Günlük meydan okuma: hikâye animasyonu olmadan doğrudan günün 1. bölgesine.
   * Günün ilk denemesi sıralamaya girer; sonrakiler antrenmandır.
   */
  async function startDaily() {
    if (GS.hub.isOpen || GS.game || GS._startingDaily || GS.creator.isOpen || GS.cutscene.isPlaying || GS.lobby.isOpen || GS.trophies.isOpen) return;
    GS.audio.init();
    if (!GS.creator.hasSaved) {
      GS.creator.open({ mode: 'start', onSave: () => startDaily() });
      return;
    }
    if (GS._startingDaily) return;
    GS._startingDaily = true;
    const button = document.getElementById('btn-daily');
    button.disabled = true;
    try {
      GS.dailyRun = await GS.daily.prepareRun();
      if (GS.game || !intro || GS.lobby.isOpen) return;
      launch(false, 'GameScene');
    } finally {
      GS._startingDaily = false;
      button.disabled = false;
    }
  }

  function startLearning() {
    if (GS.hub.isOpen || GS.game || GS._startingDaily || GS.cutscene.isPlaying || GS.creator.isOpen || GS.lobby.isOpen || GS.guide.isOpen || GS.trophies.isOpen) return;
    GS.audio.init();
    if (!GS.creator.hasSaved) {
      GS.creator.open({ mode: 'start', onSave: startLearning });
      return;
    }
    GS.dailyRun = null;
    GS.learningMode = true;
    launch(false, 'GameScene');
  }

  /** "Göreve başla": kâşif yoksa önce oluşturucu, sonra açılış animasyonu */
  function start() {
    if (GS.hub.isOpen || GS._startingDaily || GS.game || GS.creator.isOpen || GS.cutscene.isPlaying || GS.lobby.isOpen || GS.trophies.isOpen) return;
    GS.audio.init(); // ilk tıklamada sesi hazırla
    if (GS.creator.hasSaved) {
      playStory();
    } else {
      GS.creator.open({ mode: 'start', onSave: () => playStory() });
    }
  }

  // ------------------------------------------------------------------ //
  //  Çevrim içi yarış
  // ------------------------------------------------------------------ //
  const AUTO_QUICK = 'geostrand-auto-quick';
  GS.lobby = new GS.Lobby(document, { onStart: () => launch(false, 'RaceScene') });
  GS.mod = new GS.Moderation(document);
  const netMsg = document.getElementById('intro-net-msg');

  function showNetError(kind) {
    netMsg.innerHTML = kind === 'file'
      ? 'Çevrim içi yarış için oyunu internet adresinden aç (ör. <b>…onrender.com</b>). Dosyayı çift tıklayarak açınca yalnızca tek oyunculu mod çalışır. Kurulum: README → "Çevrim içi yayın".'
      : 'Çevrim içi sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.';
    netMsg.classList.remove('hidden');
  }

  async function startRace({ quickMatch = false } = {}) {
    if (GS.hub.isOpen || GS._startingDaily || GS.game || GS.creator.isOpen || GS.cutscene.isPlaying || GS.lobby.isOpen) return;
    GS.audio.init();
    if (!GS.creator.hasSaved) {
      GS.creator.open({ mode: 'start', onSave: () => startRace({ quickMatch }) });
      return;
    }
    const btn = document.getElementById('btn-race');
    btn.disabled = true;
    try {
      await GS.NetClient.load();
    } catch (e) {
      showNetError(e.message);
      return;
    } finally {
      btn.disabled = false;
    }
    netMsg.classList.add('hidden');
    if (!GS.net) {
      GS.net = new GS.NetClient();
      GS.lobby.attach(GS.net);
    }
    GS.lobby.open({ quickMatch });
  }

  document.getElementById('btn-race').addEventListener('click', () => startRace());
  // Paylaşılan bağlantıyla gelindiyse (…?oda=KPZT) ya da "Yeni rakip ara"dan dönüldüyse
  let autoQuick = false;
  try {
    autoQuick = sessionStorage.getItem(AUTO_QUICK) === '1';
    sessionStorage.removeItem(AUTO_QUICK);
  } catch (e) { /* depolama kapalı */ }
  if (autoQuick) startRace({ quickMatch: true });
  else if (GS.lobby.pendingCode || GS.NetClient.hasSession()) document.getElementById('btn-race').classList.add('pulse');

  // ------------------------------------------------------------------ //
  //  Mobil uygulama: geri tuşu ve arka plana alınma (Native.js çağırır)
  // ------------------------------------------------------------------ //
  /** Şu an çalışan oyun sahnesi (tek oyunculu ya da yarış) */
  function activeScene() {
    if (!GS.game) return null;
    return ['RaceScene', 'GameScene'].map((k) => GS.game.scene.getScene(k)).find((s) => s && s.sys.isActive() && s.world) || null;
  }

  /** Android geri tuşu: en üstteki pencereyi kapat; yoksa menü; başlıkta çıkış */
  GS.handleBack = function handleBack() {
    const hidden = (id) => document.getElementById(id).classList.contains('hidden');
    if (GS.cutscene.isPlaying) return GS.cutscene.skip();
    if (GS.weeklyPanel.isOpen) return GS.weeklyPanel.close();
    if (GS.field.isOpen) return GS.field.close();
    if (GS.trophies.isOpen) return GS.trophies.close();
    if (GS.daily.isOpen) return GS.returnToMainMenu();
    if (GS.creator.isOpen) return GS.creator.close(false);
    if (GS.guide.isOpen) return GS.guide.close();
    if (GS.hub.isOpen) return GS.hub.close();
    if (GS.lobby.isOpen) {
      if (GS.lobby.view === 'choose') GS.lobby.close();
      else document.getElementById(GS.lobby.view === 'quick' ? 'quick-cancel' : 'lobby-leave').click();
      return undefined;
    }
    const scene = activeScene();
    if (scene) {
      if (scene.hud.celebrationOpen) return scene.hud.closeCelebration();
      if (!hidden('gameover')) return GS.returnToMainMenu();
      if (scene.pad.isOpen) return scene.pad.close();
      if (scene.menu.isOpen) return scene.menu.close();
      if (!hidden('race-final')) return GS.returnToMainMenu();
      return scene.bus.emit(GS.EVENTS.UI_MENU);
    }
    return GS.Native.exit();
  };

  /** Uygulama/sekme arka plana: ses sussun, tek oyunculuda oyun dursun (menü açılır) */
  GS.onAppPause = function onAppPause() {
    GS.audio.pause();
    const scene = activeScene();
    if (scene && scene.scene.key === 'GameScene' && !scene.cinematic && !scene.survival.isDead
      && !scene.menu.isOpen && !scene.traveling && !scene.hud.celebrationOpen
      && !scene.shopReward && !GS.field.isOpen && !GS.weeklyPanel.isOpen) {
      scene.pad.close();
      scene.menu.open();
    }
  };

  GS.onAppResume = function onAppResume() {
    GS.audio.resume();
  };

  document.getElementById('btn-start').addEventListener('click', start);
  document.getElementById('btn-learn').addEventListener('click', () => startLearning());
  document.getElementById('btn-daily').addEventListener('click', startDaily);
  document.getElementById('btn-weekly').addEventListener('click', openWeekly);
  document.getElementById('btn-hero').addEventListener('click', () => GS.hub.open('profile', { onClose: refreshIntroPortrait }));
  document.getElementById('btn-market').addEventListener('click', () => {
    const raceLoading = document.getElementById('btn-race').disabled;
    if (!GS.hub.isOpen && !GS._startingDaily && !raceLoading) GS.hub.open('shop', { onClose: refreshIntroPortrait });
  });
  document.getElementById('btn-settings').addEventListener('click', () => GS.hub.open('settings'));
  document.addEventListener('keydown', function onIntroKey(e) {
    if (GS.game) {
      document.removeEventListener('keydown', onIntroKey);
      return;
    }
    if (e.defaultPrevented || GS.weeklyPanel.isOpen || GS.hub.isOpen || GS.creator.isOpen || GS.guide.isOpen
      || GS.cutscene.isPlaying || GS.lobby.isOpen || GS.trophies.isOpen) return;
    if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') start();
    if (e.key === 'f' || e.key === 'F') GS.toggleFullscreen();
  });

  // Uygulamada açılış ekranını (splash) kaldır: başlık ekranı hazır
  GS.Native.ready();
})(window.GS = window.GS || {});
