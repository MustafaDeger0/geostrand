/* Kısa saha gözlemleri. Pad yalnız tamamlanan gözlemi kaydeder. */
(function (GS) {
  'use strict';

  const LEAVES = {
    broadleaf: 'Geniş yaprak', acacia: 'Küçük yapraklar', palm: 'Dilimli palmiye yaprağı',
    cactus: 'Dikenli gövde', olive: 'Uzun, dar yaprak', shrub: 'Alçak bitki örtüsü', conifer: 'İğne yaprak',
  };
  const TRACKS = [
    { icon: '🐾', label: 'Pençe izi' },
    { icon: '⋔', label: 'Üç parmaklı iz' },
    { icon: '◕◕', label: 'Çift toynak izi' },
  ];
  const TERRAIN_PROFILES = {
    OVA: '0 80%, 22% 76%, 44% 80%, 69% 75%, 100% 77%',
    PLATO: '0 84%, 23% 32%, 59% 33%, 68% 69%, 79% 34%, 100% 36%',
    DAG: '0 88%, 16% 64%, 33% 17%, 53% 65%, 73% 27%, 100% 77%',
  };
  const format = (metres) => metres.toFixed(2).replace('.', ',') + ' m';

  function matchesShadow(reading, length) {
    const tolerance = Math.min(0.06, Math.max(0.02, length * 0.24));
    return Number.isFinite(reading) && Math.abs(reading - length) <= tolerance;
  }

  class FieldObservation {
    constructor(doc) {
      this.root = doc.getElementById('field-observation');
      this.title = doc.getElementById('field-title');
      this.body = doc.getElementById('field-body');
      this.save = doc.getElementById('field-save');
      this.cancel = doc.getElementById('field-cancel');
      this.save.addEventListener('click', () => this.close(true));
      this.cancel.addEventListener('click', () => this.close());
      this.root.addEventListener('cancel', (event) => {
        event.preventDefault();
        this.close();
      });
    }

    get isOpen() { return this.root.open; }

    open(target, location, { onSave, onClose, onFeedback }) {
      this.onSave = onSave;
      this.onClose = onClose;
      this.onFeedback = onFeedback;
      this.body.replaceChildren();
      this.save.disabled = true;
      this.title.textContent = {
        tree: 'Bitkiyi incele', soil: 'Toprak örneği al', sunstick: 'Gölgeyi ölç',
        altimeter: 'Yükseltiyi ölç', fauna: 'Hayvan izlerini takip et', station: target.clue?.title,
      }[target.type];
      if (target.type === 'sunstick') this._shadow(target.clue.shadow);
      if (target.type === 'soil') this._soil(target.clue, location.soilColor);
      if (target.type === 'tree') this._plant(location.treeStyle);
      if (target.type === 'altimeter') this._altimeter(target.clue, location.landform);
      if (target.type === 'fauna') this._fauna(target.clue, location.elevation);
      if (target.type === 'station') {
        if (target.clue.kind === 'sample') this._plant(location.treeStyle);
        else this._station(target.clue);
      }
      this.save.textContent = target.type === 'station' ? 'Kaydı al' : 'Pad’e kaydet';
      this.root.showModal();
    }

    close(saved = false) {
      if (!this.isOpen || (saved && this.save.disabled)) return;
      const finish = this.onSave, restore = this.onClose;
      this.onSave = this.onClose = this.onFeedback = null;
      this.root.close();
      restore?.();
      if (saved) finish?.();
    }

    _shadow(shadow) {
      const north = shadow.direction === 'N';
      const ticks = shadow.length > 3 ? 5 : shadow.length > 1.7 ? 3 : shadow.length > 0.85 ? 2 : 1;
      this.body.innerHTML = `
        <p>Cetvelin işaretçisini koyu gölgenin ucuna getir. Yönü yarım küreyi, uzunluğu enlemi tahmin etmene yardım eder.</p>
        <div class="field-compass"><span>Kuzey</span><span>Güney</span></div>
        <div class="field-ruler" dir="${north ? 'rtl' : 'ltr'}">
          <span class="field-axis" aria-hidden="true"></span><span class="field-shadow" aria-hidden="true"></span>
          <input type="range" min="0" max="${ticks * 100}" value="0" step="1" aria-label="Gölge cetveli">
        </div>
        <p class="field-hint">Ekinoks öğleni · Çubuk 1 m · Cetvel 0–${ticks} m</p>
        <output class="field-measure" aria-live="polite"></output>`;
      const ruler = this.body.querySelector('.field-ruler');
      const input = ruler.querySelector('input');
      const out = this.body.querySelector('output');
      const sync = () => {
        const reading = Number(input.value) / 100;
        const aligned = matchesShadow(reading, shadow.length);
        if (aligned && this.save.disabled) this.onFeedback?.('bip');
        ruler.classList.toggle('aligned', aligned);
        this.save.disabled = !aligned;
        const value = format(aligned ? shadow.length : reading);
        input.setAttribute('aria-valuetext', value);
        out.textContent = aligned ? value + (north ? ' · Kuzeye' : ' · Güneye') : value;
        out.classList.toggle('aligned', aligned);
      };
      ruler.style.setProperty('--shadow', Math.min(100, shadow.length / ticks * 100) + '%');
      input.addEventListener('input', sync);
      sync();
    }

    // Real pointer gestures and keyboard activation converge on the same tool action.
    _trackTool(stage, onContact) {
      let pointer = null;
      let previous = null;
      const move = (event) => {
        const { left, top } = stage.getBoundingClientRect();
        stage.style.setProperty('--tool-x', (event.clientX - left) + 'px');
        stage.style.setProperty('--tool-y', (event.clientY - top) + 'px');
        const cell = stage.ownerDocument.elementFromPoint(event.clientX, event.clientY)?.closest('button');
        const hit = cell && stage.contains(cell) ? cell : null;
        if (hit && hit !== previous) onContact(hit);
        previous = hit;
      };
      stage.addEventListener('pointerdown', (event) => {
        if (pointer !== null || event.button !== 0) return;
        pointer = event.pointerId;
        stage.setPointerCapture(pointer);
        stage.classList.add('tool-active');
        move(event);
      });
      stage.addEventListener('pointermove', (event) => {
        if (pointer === event.pointerId) move(event);
      });
      const end = (event) => {
        if (pointer !== event.pointerId) return;
        pointer = previous = null;
        stage.classList.remove('tool-active');
      };
      stage.addEventListener('pointerup', end);
      stage.addEventListener('pointercancel', end);
      stage.addEventListener('lostpointercapture', end);
      stage.addEventListener('click', (event) => {
        if (event.detail !== 0) return;
        const cell = event.target.closest('button');
        if (cell && stage.contains(cell)) onContact(cell);
      });
    }

    _soil(clue, color) {
      this.body.innerHTML = `
        <p>Fırçayı gezdir veya dokun. Her alanı iki kez temizle.</p>
        <div class="field-soil" role="group" aria-label="Toprak numunesi">
          ${Array.from({ length: 6 }, (_, i) =>
            `<button type="button" class="field-clod" aria-label="${i + 1}. alanı fırçala"><span aria-hidden="true"></span></button>`
          ).join('')}
          <span class="field-tool field-brush" aria-hidden="true"></span>
        </div>
        <progress class="field-progress" max="12" value="0" aria-label="Toprak incelemesi"></progress>
        <p class="field-measure" role="status">Temizlenen alan 0/6</p>`;
      const tray = this.body.querySelector('.field-soil');
      const progress = this.body.querySelector('progress');
      const status = this.body.querySelector('[role="status"]');
      tray.style.setProperty('--soil-color', '#' + color.toString(16).padStart(6, '0'));
      const cells = [...tray.querySelectorAll('.field-clod')];
      let cleared = 0;
      this._trackTool(tray, (cell) => {
        if (cell.classList.contains('cleared')) return;
        progress.value += 1;
        if (!cell.classList.contains('brushed')) {
          cell.classList.add('brushed');
          this.onFeedback?.('type');
          return;
        }
        cell.classList.add('cleared');
        cell.setAttribute('aria-disabled', 'true');
        const ready = ++cleared === cells.length;
        status.textContent = ready ? clue.tags.join(' · ') : `Temizlenen alan ${cleared}/${cells.length}`;
        status.classList.toggle('aligned', ready);
        this.save.disabled = !ready;
        this.onFeedback?.(ready ? 'bip' : 'interact');
      });
    }

    _plant(style) {
      const specimen = Object.hasOwn(LEAVES, style) ? style : 'broadleaf';
      this.body.innerHTML = `
        <p>Büyüteci gezdir veya üç noktaya dokun.</p>
        <div class="field-leaf-sample" role="group" aria-label="Bitki örneği">
          <span class="field-leaf ${specimen}" aria-hidden="true"></span>
          <span class="field-lens" hidden aria-hidden="true">
            <span class="field-leaf ${specimen}"></span>
          </span>
          ${Array.from({ length: 3 }, (_, i) =>
            `<button type="button" class="field-mark" data-point="${i + 1}" aria-label="${i + 1}. noktayı büyüt"><span aria-hidden="true">${i + 1}</span></button>`
          ).join('')}
          <span class="field-tool field-loupe" aria-hidden="true"></span>
        </div>
        <progress class="field-progress" max="3" value="0" aria-label="Bitki incelemesi"></progress>
        <p class="field-measure" role="status">İncelenen nokta 0/3</p>`;
      const sample = this.body.querySelector('.field-leaf-sample');
      const lens = sample.querySelector('.field-lens');
      const status = this.body.querySelector('[role="status"]');
      const progress = this.body.querySelector('progress');
      this._trackTool(sample, (mark) => {
        sample.dataset.point = mark.dataset.point;
        lens.hidden = false;
        if (mark.classList.contains('inspected')) return;
        mark.classList.add('inspected');
        mark.firstElementChild.textContent = '✓';
        mark.setAttribute('aria-label', `${mark.dataset.point}. nokta incelendi, yeniden büyüt`);
        progress.value += 1;
        const ready = progress.value === progress.max;
        status.textContent = ready ? LEAVES[specimen] : `İncelenen nokta ${progress.value}/${progress.max}`;
        status.classList.toggle('aligned', ready);
        this.save.disabled = !ready;
        this.onFeedback?.(ready ? 'bip' : 'interact');
      });
    }

    _altimeter(clue, landform) {
      const center = 32 + (Math.abs(clue.elevation) % 37);
      this.body.innerHTML = `
        <p>Yükselti ölçerin işaretçisini yeşil banda getir. Ardından arazi kesitine ve ölçülen yüksekliğe birlikte bak.</p>
        <div class="field-terrain" aria-hidden="true"></div>
        <label class="field-calibration">
          <span>Yükselti ölçer ayarı</span>
          <input type="range" min="0" max="100" step="1" value="0">
        </label>
        <p class="field-measure" role="status"></p>`;
      const terrain = this.body.querySelector('.field-terrain');
      terrain.style.setProperty('--terrain', TERRAIN_PROFILES[landform] || TERRAIN_PROFILES.OVA);
      const calibration = this.body.querySelector('.field-calibration');
      const input = calibration.querySelector('input');
      const status = this.body.querySelector('[role="status"]');
      calibration.style.setProperty('--band-start', (center - 7) + '%');
      calibration.style.setProperty('--band-end', (center + 7) + '%');
      const sync = () => {
        const difference = Number(input.value) - center;
        const ready = Math.abs(difference) <= 7;
        const signal = ready ? 'Ölçüm alındı' : (difference < 0 ? 'Ayarı artır' : 'Ayarı azalt');
        const message = ready ? clue.tags.join(' · ') : signal;
        if (status.textContent !== message) status.textContent = message;
        input.setAttribute('aria-valuetext', signal);
        status.classList.toggle('aligned', ready);
        terrain.classList.toggle('aligned', ready);
        terrain.style.setProperty('--scan', input.value + '%');
        if (ready && this.save.disabled) this.onFeedback?.('bip');
        this.save.disabled = !ready;
      };
      input.addEventListener('input', sync);
      sync();
    }

    _station(task) {
      this.body.innerHTML = `
        <div class="field-station">
          <button type="button" class="btn-ghost">① Sensörü aç</button>
          <button type="button" class="btn-ghost" disabled></button>
        </div>
        <label class="field-calibration" hidden>
          <span>Sensörü yeşil banda ayarla</span>
          <input type="range" min="0" max="100" step="1" value="0">
        </label>
        <p class="field-measure" role="status"></p>`;
      const [power, measure] = this.body.querySelectorAll('button');
      const calibration = this.body.querySelector('.field-calibration');
      const slider = calibration.querySelector('input');
      const status = this.body.querySelector('[role="status"]');
      const center = task.item === 'heat' ? 64 : 42;
      calibration.style.setProperty('--band-start', (center - 7) + '%');
      calibration.style.setProperty('--band-end', (center + 7) + '%');
      slider.addEventListener('input', () => {
        const offset = Number(slider.value) - center;
        const ready = Math.abs(offset) <= 7;
        const signal = ready ? 'Sensör hazır' : offset < 0 ? 'Ayarı artır' : 'Ayarı azalt';
        if (ready && measure.disabled) this.onFeedback?.('bip');
        measure.disabled = !ready;
        slider.setAttribute('aria-valuetext', signal);
        status.textContent = signal;
      });
      measure.textContent = '② ' + task.reading;
      power.addEventListener('click', () => {
        power.dataset.done = '';
        power.textContent = '✓ Sensör açık';
        power.disabled = true;
        calibration.hidden = false;
        slider.focus();
      });
      measure.addEventListener('click', () => {
        calibration.hidden = true;
        measure.dataset.done = '';
        measure.textContent = '✓ Ölçüm hazır';
        measure.disabled = true;
        status.textContent = task.icon + ' Kayıt hazır';
        status.classList.add('aligned');
        this.onFeedback?.('interact');
        this.save.disabled = false;
        this.save.focus();
      });
    }

    _fauna(clue, elevation) {
      const target = Math.abs(elevation) % TRACKS.length;
      // Aynı izden üç tane, diğer şekillerden toplam üç tane.
      const path = [0, 1, 0, 2, 1, 0];
      const offset = Math.abs(elevation) % path.length;
      const trail = path.map((_, i) => (path[(i + offset) % path.length] + target) % TRACKS.length);
      this.body.innerHTML = `
        <p>Örnekle aynı şekle sahip üç izi bul. İzleri tamamlayınca çevrede görülen hayvanlar ortaya çıkar.</p>
        <p class="field-track-reference"><span>Aranan iz</span> <span class="field-track-icon" aria-hidden="true">${TRACKS[target].icon}</span> ${TRACKS[target].label}</p>
        <div class="field-trail" role="group" aria-label="Hayvan izleri">
          ${trail.map((track, i) => `<button type="button" aria-label="${i + 1}. iz, ${TRACKS[track].label}"><span class="field-track-icon" aria-hidden="true">${TRACKS[track].icon}</span></button>`).join('')}
        </div>
        <p class="field-measure" role="status">Takip edilen iz 0/3</p>`;
      const status = this.body.querySelector('[role="status"]');
      const buttons = this.body.querySelectorAll('.field-trail button');
      let found = 0;
      buttons.forEach((button, index) => {
        button.addEventListener('click', () => {
          if (found === 3 || button.hasAttribute('aria-disabled')) return;
          if (trail[index] !== target) {
            status.textContent = `Bu iz farklı. Takip edilen iz ${found}/3`;
            return;
          }
          button.classList.add('tracked');
          this.onFeedback?.(found === 2 ? 'bip' : 'interact');
          button.setAttribute('aria-disabled', 'true');
          found += 1;
          const ready = found === 3;
          status.textContent = ready ? clue.tags.join(' · ') : `Takip edilen iz ${found}/3`;
          status.classList.toggle('aligned', ready);
          this.save.disabled = !ready;
        });
      });
    }
  }

  GS.FieldObservation = FieldObservation;
  GS.matchesShadow = matchesShadow;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
