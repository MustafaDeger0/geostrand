'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const GS = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/ui/GeographerPad.js'), 'utf8'), { window: { GS } });
const Pad = GS.GeographerPad;

test('shadow helper accepts Turkish and decimal-point measurements including zero', () => {
  assert.equal(Pad.latitudeFromShadow('0,58'), 30);
  assert.equal(Pad.latitudeFromShadow(' 0.58 '), 30);
  assert.equal(Pad.latitudeFromShadow('1'), 45);
  assert.equal(Pad.latitudeFromShadow('0'), 0);
  assert.equal(Pad.latitudeFromShadow('2,75'), 70);
  assert.equal(Pad.latitudeFromShadow('.58'), 30);
});

test('shadow helper rejects missing, negative, non-finite and non-decimal measurements', () => {
  for (const value of ['', ' ', '-1', 'Infinity', 'NaN', 'abc', '0,5,8', '0x10', '1e3']) {
    assert.equal(Pad.latitudeFromShadow(value), null, String(value));
  }
});

function helper() {
  const elements = {
    'shadow-length': { value: '' },
    'shadow-answer': { textContent: '' },
    'shadow-load': { disabled: true },
  };
  const pad = Object.create(Pad.prototype);
  pad.doc = { getElementById: (id) => elements[id] };
  pad.notes = new Map();
  pad.clueIds = ['tree', 'soil', 'sunstick'];
  pad.el = { count: { textContent: '' } };
  pad._renderSlot = () => {};
  return { pad, elements };
}

test('inspecting the sun stick automatically fills its measurement and explains the estimate', () => {
  const { pad, elements } = helper();
  pad.addNote({ id: 'sunstick', shadow: { length: Math.tan(Math.PI / 6), direction: 'N' } });
  assert.equal(elements['shadow-length'].value, '0,58');
  assert.equal(elements['shadow-load'].disabled, false);
  assert.match(elements['shadow-answer'].textContent, /30°/);
  assert.match(elements['shadow-answer'].textContent, /Tahmin/);
  assert.equal(pad.el.count.textContent, '1/3');
});

test('manual calculation and restoring the observed measurement do not change the prediction', () => {
  const { pad, elements } = helper();
  const prediction = { latitude: 45 };
  pad.el.latInput = prediction;
  pad.addNote({ id: 'sunstick', shadow: { length: 1, direction: 'S' } });
  elements['shadow-length'].value = '0.58';
  pad._syncShadowCalculation();
  assert.match(elements['shadow-answer'].textContent, /30°/);
  assert.equal(prediction.latitude, 45);
  pad._useShadowMeasurement();
  assert.equal(elements['shadow-length'].value, '1,00');
  assert.match(elements['shadow-answer'].textContent, /45°/);
  elements['shadow-length'].value = 'yanlış';
  pad._syncShadowCalculation();
  assert.match(elements['shadow-answer'].textContent, /0,58/);
});

const geometry = require('../js/render/Region3DGeometry').Region3DGeometry;
const { ClueFactory } = require('../js/logic/ClueFactory');
const camera = { width: 900, height: 520, x: 1200, y: 900, zoom: 0.8 };

test('3D ground taps reverse the tilted camera projection', () => {
  for (const [x, y] of [[1100, 1050], [1200, 900], [1600, 510]]) {
    const point = geometry.project(x, y, 0, camera);
    const ground = geometry.groundPoint(point.x, point.y, camera);
    assert.ok(Math.abs(ground.x - x) < 1e-9);
    assert.ok(Math.abs(ground.y - y) < 1e-9);
  }
  const up = geometry.screenVector(0, -0.6);
  const projected = geometry.project(camera.x + up.x, camera.y + up.y, 0, camera);
  assert.ok(Math.abs(projected.x - camera.width / 2) < 1e-9);
  assert.ok(projected.y < camera.height / 2);
  assert.ok(Math.abs(Math.hypot(up.x, up.y) - 0.6) < 1e-9);
});

test('3D sun stick and Pad share the measured equinox length and direction', () => {
  for (const hemisphere of ['KUZEY', 'GUNEY']) {
    const clue = ClueFactory.sunStickClue({ latitude: 37, hemisphere });
    const tip = geometry.shadowEnd(camera.x, camera.y, clue.shadow);
    const distance = Math.hypot(tip.x - camera.x, tip.y - camera.y);
    assert.ok(Math.abs(distance / geometry.STICK_HEIGHT - clue.shadow.length) < 1e-9);
    assert.equal(Pad.latitudeFromShadow(clue.shadow.length.toFixed(2)), 37);
    const p = geometry.project(tip.x, tip.y, 0, camera);
    assert.equal(p.y < camera.height / 2, hemisphere === 'KUZEY');
    assert.equal(p.x < camera.width / 2, hemisphere === 'KUZEY');
  }
});
