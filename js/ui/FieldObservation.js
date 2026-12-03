/* Kısa saha gözlemleri. Pad yalnız tamamlanan gözlemi kaydeder. */
(function (GS) {
  'use strict';

  const LEAVES = {
    broadleaf: 'Geniş yaprak', acacia: 'Küçük yapraklar', palm: 'Dilimli palmiye yaprağı',
    cactus: 'Dikenli gövde', olive: 'Uzun, dar yaprak', shrub: 'Alçak bitki örtüsü', conifer: 'İğne yaprak',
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

    open(target, location, { onSave, onClose }) {
      this.onSave = onSave;
      this.onClose = onClose;
      this.body.replaceChildren();
      this.save.disabled = true;
      this.title.textContent = { tree: 'Bitkiyi incele', soil: 'Toprak örneği al', sunstick: 'Gölgeyi ölç' }[target.type];
      if (target.type === 'sunstick') this._shadow(target.clue.shadow);
      if (target.type === 'soil') this._soil(target.clue, location.soilColor);
      if (target.type === 'tree') this._plant(location.treeStyle);
      this.root.showModal();
    }

    close(saved = false) {
      if (!this.isOpen) return;
      const finish = this.onSave, restore = this.onClose;
      this.onSave = this.onClose = null;
      this.root.close();
      restore?.();
      if (saved) finish?.();
    }

    _shadow(shadow) {
      const north = shadow.direction === 'N';
      const ticks = shadow.length > 3 ? 5 : shadow.length > 1.7 ? 3 : shadow.length > 0.85 ? 2 : 1;
      this.body.innerHTML = `
        <p>Cetvelin işaretçisini koyu gölgenin ucuna getir. Uç, kuzey veya güney yönünü de gösterir.</p>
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

    _soil(clue, color) {
      this.body.innerHTML = `
        <p>Fırçayı toprağın üzerinde gezdir veya keseklere dokun. Yüzey açıldıkça örneğin dokusu ortaya çıkar.</p>
        <div class="field-soil" role="group" aria-label="Toprak numunesi">
          ${Array.from({ length: 6 }, (_, i) =>
            `<button type="button" class="field-clod" aria-label="${i + 1}. keseği temizle"><span aria-hidden="true"></span></button>`
          ).join('')}
        </div>
        <p class="field-measure" role="status">Temizlenen alan 0/6</p>`;
      const tray = this.body.querySelector('.field-soil');
      const status = this.body.querySelector('[role="status"]');
      tray.style.setProperty('--soil-color', '#' + color.toString(16).padStart(6, '0'));
      const total = tray.children.length;
      let cleared = 0;
      const sweep = (target) => {
        const cell = target?.closest('.field-clod');
        if (!cell || !tray.contains(cell) || cell.classList.contains('cleared')) return;
        cell.classList.add('cleared');
        cell.setAttribute('aria-disabled', 'true');
        cleared += 1;
        const ready = cleared === total;
        status.textContent = ready ? clue.tags.join(' · ') : `Temizlenen alan ${cleared}/${total}`;
        status.classList.toggle('aligned', ready);
        this.save.disabled = !ready;
      };
      tray.addEventListener('click', (event) => sweep(event.target));
      tray.addEventListener('pointerdown', (event) => {
        if (event.button === 0) sweep(event.target);
      });
      tray.addEventListener('pointermove', (event) => {
        if (event.buttons & 1) sweep(tray.ownerDocument.elementFromPoint(event.clientX, event.clientY));
      });
    }

    _plant(style) {
      const specimen = Object.hasOwn(LEAVES, style) ? style : 'broadleaf';
      this.body.innerHTML = `
        <p>Büyüteci örneğin üç noktasına tut. İnceleme tamamlanınca bitkinin özelliği ortaya çıkar.</p>
        <div class="field-leaf-sample" role="group" aria-label="Bitki örneği">
          <span class="field-leaf ${specimen}" aria-hidden="true"></span>
          <span class="field-lens" hidden aria-hidden="true">
            <span class="field-leaf ${specimen}"></span>
          </span>
          ${Array.from({ length: 3 }, (_, i) =>
            `<button type="button" class="field-mark" aria-label="${i + 1}. noktayı büyüt"><span aria-hidden="true">${i + 1}</span></button>`
          ).join('')}
        </div>
        <p class="field-measure" role="status">İncelenen nokta 0/3</p>`;
      const sample = this.body.querySelector('.field-leaf-sample');
      const marks = sample.querySelectorAll('.field-mark');
      const lens = sample.querySelector('.field-lens');
      const status = this.body.querySelector('[role="status"]');
      let inspected = 0;
      marks.forEach((mark, index) => {
        mark.addEventListener('click', () => {
          sample.dataset.point = String(index + 1);
          lens.hidden = false;
          if (mark.classList.contains('inspected')) return;
          mark.classList.add('inspected');
          mark.firstElementChild.textContent = '✓';
          mark.setAttribute('aria-label', `${index + 1}. nokta incelendi, yeniden büyüt`);
          inspected += 1;
          const ready = inspected === marks.length;
          status.textContent = ready ? LEAVES[specimen] : `İncelenen nokta ${inspected}/${marks.length}`;
          status.classList.toggle('aligned', ready);
          this.save.disabled = !ready;
        });
      });
    }
  }

  GS.FieldObservation = FieldObservation;
  GS.matchesShadow = matchesShadow;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
