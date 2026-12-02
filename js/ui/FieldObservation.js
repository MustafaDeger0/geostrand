/* Kısa saha gözlemleri. Pad yalnız tamamlanan gözlemi kaydeder. */
(function (GS) {
  'use strict';

  const LEAVES = {
    broadleaf: 'Geniş yaprak', acacia: 'Küçük yapraklar', palm: 'Dilimli palmiye yaprağı',
    cactus: 'Dikenli gövde', olive: 'Uzun, dar yaprak', shrub: 'Alçak bitki örtüsü', conifer: 'İğne yaprak',
  };
  const OPTIONS = Object.keys(LEAVES);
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
        <p>Yüzeyden küçük bir örnek alıp rengini ve dokusunu karşılaştır.</p>
        <div class="field-soil" aria-hidden="true"></div>
        <button type="button" class="btn-ghost field-sample">Örneği al</button>
        <p class="field-measure" role="status"></p>`;
      this.body.querySelector('.field-soil').style.backgroundColor = '#' + color.toString(16).padStart(6, '0');
      const button = this.body.querySelector('button');
      button.addEventListener('click', () => {
        this.body.querySelector('[role="status"]').textContent = clue.tags.join(' · ');
        this.body.querySelector('.field-soil').classList.add('collected');
        button.hidden = true;
        this.save.disabled = false;
        this.save.focus();
      });
    }

    _plant(style) {
      const index = OPTIONS.indexOf(style);
      const choices = [OPTIONS[(index + 2) % OPTIONS.length], style, OPTIONS[(index + 4) % OPTIONS.length]];
      choices.push(...choices.splice(0, index % choices.length));
      this.body.innerHTML = `
        <p>Örneğin biçimine bak ve gördüğün özelliği seç.</p>
        <div class="field-leaf-sample"><span class="field-leaf ${style}" role="img" aria-label="${LEAVES[style]}"></span></div>
        <div class="field-choices" role="group" aria-label="Bitki özellikleri"></div>
        <p class="field-measure" role="status"></p>`;
      const group = this.body.querySelector('.field-choices');
      const status = this.body.querySelector('[role="status"]');
      for (const option of choices) {
        const button = this.body.ownerDocument.createElement('button');
        button.type = 'button';
        button.className = 'btn-ghost';
        button.textContent = LEAVES[option];
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', () => {
          const match = option === style;
          for (const other of group.children) other.setAttribute('aria-pressed', String(other === button));
          status.textContent = match ? 'Gözlem hazır.' : 'Örneğin biçimine bir daha bak.';
          this.save.disabled = !match;
        });
        group.appendChild(button);
      }
    }
  }

  GS.FieldObservation = FieldObservation;
  GS.matchesShadow = matchesShadow;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
