(function (GS) {
  'use strict';

  class WeeklyPanel {
    constructor(doc) {
      this.doc = doc;
      this.root = doc.getElementById('weekly-panel');
      this.root.querySelector('#weekly-close').addEventListener('click', () => this.close());
      this.root.addEventListener('cancel', (event) => {
        event.preventDefault();
        this.close();
      });
      this.action = this.root.querySelector('#weekly-action');
      this.action.addEventListener('click', () => {
        const start = this.start;
        this.close();
        start?.();
      });
    }

    get isOpen() { return this.root.open; }

    open(plan, stars, { start, onClose } = {}) {
      this.start = start;
      this.onClose = onClose;
      const completed = stars.length === plan.steps.length;
      this.root.querySelector('#weekly-title').textContent = plan.title;
      this.root.querySelector('#weekly-intro').textContent = completed
        ? 'Rota tamamlandı. Üç bölgedeki gölgeleri karşılaştır.'
        : plan.summary + ' Üç bölgeyi tamamla ve +' + plan.reward + ' Keşif Jetonu kazan.';
      this.root.querySelector('#weekly-date').textContent =
        GS.Daily.label(plan.key) + ' – ' + GS.Daily.label(GS.Daily.shiftKey(plan.key, 6));
      const items = plan.steps.map(({ location }, i) => {
        const row = this.doc.createElement('li');
        const title = this.doc.createElement('b');
        const detail = this.doc.createElement('span');
        const solved = !!stars[i];
        title.textContent = solved ? location.name : 'Bölge ' + (i + 1);
        if (solved) {
          const { length, direction } = GS.ClueFactory.sunStickClue(location).shadow;
          detail.textContent = '⭐'.repeat(stars[i]) + ' · ' + length.toFixed(2).replace('.', ',')
            + ' m ' + (direction === 'N' ? 'kuzeye' : 'güneye') + ' · ' + location.latitude + '°';
        } else {
          detail.textContent = i === stars.length ? 'Sıradaki bölge' : 'Önceki bölgeyi tamamla';
        }
        row.append(title, detail);
        return row;
      });
      this.root.querySelector('#weekly-stages').replaceChildren(...items);
      this.action.hidden = !start || completed;
      this.action.textContent = stars.length ? 'Kaldığın yerden devam et' : 'Haftalık rotaya başla';
      this.root.querySelector('#weekly-close').textContent = onClose ? 'Ana menüye dön' : 'Kapat';
      this.root.showModal();
    }

    close() {
      if (!this.isOpen) return;
      const finish = this.onClose;
      this.start = this.onClose = null;
      this.root.close();
      finish?.();
    }
  }

  GS.WeeklyPanel = WeeklyPanel;
})(window.GS = window.GS || {});
