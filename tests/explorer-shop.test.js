'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ExplorerShop, SHOP_CATALOG } = require('../js/logic/ExplorerShop');

function device() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

test('debit and ownership are saved together and one item cannot charge twice', async () => {
  const storage = device();
  let queue = Promise.resolve();
  const locks = { request(_name, apply) {
    const result = queue.then(apply);
    queue = result.catch(() => {});
    return result;
  } };
  const a = new ExplorerShop(storage, locks);
  const b = new ExplorerShop(storage, locks);
  const results = await Promise.all([a.buy('sahara-hat'), b.buy('sahara-hat')]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.deepEqual(new ExplorerShop(storage).snapshot().owned, ['sahara-hat']);
  assert.equal(b.snapshot().coins, 0);
  assert.equal((await b.buy('olive-pack')).reason, 'balance');
  assert.equal((await b.equip('olive-pack')).reason, 'locked');
});

test('region and daily rewards are awarded once and persist between sessions', async () => {
  const storage = device();
  const a = new ExplorerShop(storage, null, ['canyon']);
  assert.equal((await a.rewardLocation('unknown', { stars: 3 })).ok, false);
  assert.equal((await a.rewardLocation('canyon', { stars: 3 })).coins, 20);
  assert.equal((await a.rewardDaily('2026-11-30')).coins, 35);
  const b = new ExplorerShop(storage, null, ['canyon']);
  assert.equal((await b.rewardLocation('canyon', { stars: 3 })).ok, false);
  assert.equal((await b.rewardDaily('2026-11-30')).ok, false);
  assert.equal((await b.rewardDaily('2026-11-29')).ok, false);
  assert.equal((await b.rewardDaily('november')).ok, false);
  assert.equal(b.snapshot().coins, 85);
});

test('story pays for every correct solve of the same region and protects the daily first-clear bonus', async () => {
  const storage = device();
  const shop = new ExplorerShop(storage, null, ['canyon']);
  assert.equal((await shop.rewardLocation('canyon', { stars: 3 })).coins, 20);
  assert.equal((await shop.rewardLocation('canyon', { stars: 1, repeatable: true })).coins, 5);
  assert.equal((await shop.rewardLocation('canyon', { stars: 2, repeatable: true })).coins, 10);
  assert.equal((await shop.rewardLocation('canyon', { stars: 3 })).ok, false);
  const reopened = new ExplorerShop(storage, null, ['canyon']);
  assert.equal((await reopened.rewardLocation('canyon', { stars: 3, repeatable: true })).balance, 85);
  assert.equal((await reopened.rewardLocation('unknown', { stars: 3, repeatable: true })).ok, false);
  assert.equal((await reopened.buy('glacier-coat')).ok, true);
  assert.equal(reopened.snapshot().coins, 20);
  assert.deepEqual(reopened.snapshot().locations, ['canyon']);
});

test('an invalid star count leaves the balance and first-clear tracking untouched', async () => {
  const shop = new ExplorerShop(device(), null, ['canyon']);
  for (const stars of [undefined, -1, 0, 4, 1.5, '3']) {
    assert.equal((await shop.rewardLocation('canyon', { stars })).ok, false);
  }
  assert.equal(shop.snapshot().coins, 30);
  assert.deepEqual(shop.snapshot().locations, []);
  assert.equal((await shop.rewardLocation('canyon', { stars: 1 })).balance, 35);
});

test('wardrobe replaces only the equipped category and removing a piece restores base appearance', async () => {
  const shop = new ExplorerShop(device());
  const base = { hat: 'none', jacket: '#c0392b' };
  await shop.rewardDaily('2026-11-30');
  await shop.rewardDaily('2026-12-01');
  await shop.buy('sahara-hat');
  await shop.buy('polar-hat');
  await shop.equip('sahara-hat');
  assert.equal(shop.appearance(base).hat, 'safari');
  await shop.equip('polar-hat');
  assert.equal(shop.appearance(base).hat, 'beanie');
  assert.equal(shop.appearance(base).jacket, base.jacket);
  assert.equal(shop.snapshot().equipped.hat, 'polar-hat');
  await shop.equip('polar-hat');
  assert.deepEqual(shop.appearance(base), base);
  assert.equal(shop.snapshot().owned.length, 2);
});

test('failed writes leave wallet and ownership intact', async () => {
  const storage = { getItem: () => null, setItem: () => { throw new Error('Quota'); } };
  const shop = new ExplorerShop(storage);
  assert.equal((await shop.buy('sahara-hat')).reason, 'storage');
  assert.equal(shop.snapshot().coins, 30);
  assert.deepEqual(shop.snapshot().owned, []);
});

test('outdated records can retain valid purchases without equipping unowned or wrong-category pieces', () => {
  const storage = device();
  storage.setItem(ExplorerShop.storageKey, JSON.stringify({
    coins: 7, owned: ['sahara-hat', 'removed-item', 'sahara-hat'],
    equipped: { hat: 'polar-hat', pad: 'sahara-hat' },
  }));
  const state = new ExplorerShop(storage).snapshot();
  assert.deepEqual(state.owned, ['sahara-hat']);
  assert.deepEqual(state.equipped, {});
  assert.equal(state.coins, 7);
  assert.equal(new Set(SHOP_CATALOG.map((item) => item.id)).size, SHOP_CATALOG.length);
});

const DEFAULT_HERO = {
  hat: 'safari', hatColor: '#c9a35a', jacket: '#e0782f', pack: '#4b5d3a', hairColor: '#5b3a21',
};

test('the old editor selections transfer to the wardrobe free and keep their combined appearance', async () => {
  const storage = device();
  const previousHero = {
    name: 'Deniz', skin: '#f0b581', hairStyle: 'curly',
    hat: 'cap', hatColor: '#7d4fb5', jacket: '#c0392b', pack: '#7a4a2a', hairColor: '#e0bd70',
  };
  const options = { previousHero, defaultHero: DEFAULT_HERO };
  const shop = new ExplorerShop(storage, null, [], options);
  assert.deepEqual(shop.appearance(previousHero), previousHero);
  const { equipped, coins } = shop.snapshot();
  assert.equal(coins, 30);
  assert.deepEqual(Object.keys(equipped).sort(), ['hair', 'hat', 'jacket', 'pack']);
  await shop.equip(equipped.hat);
  const reopened = new ExplorerShop(storage, null, [], options);
  assert.equal(reopened.appearance(previousHero).hat, DEFAULT_HERO.hat);
  assert.equal(reopened.appearance(previousHero).hatColor, DEFAULT_HERO.hatColor);
  assert.ok(reopened.snapshot().owned.includes(equipped.hat));
  assert.ok(!reopened.snapshot().equipped.hat);
});

test('migration keeps the existing balance, purchases and equipped shop pieces', async () => {
  const storage = device();
  const original = new ExplorerShop(storage);
  await original.buy('sahara-hat');
  await original.equip('sahara-hat');
  const oldHero = { ...DEFAULT_HERO, hat: 'none', jacket: '#2f6fd6' };
  const shop = new ExplorerShop(storage, null, [], { previousHero: oldHero, defaultHero: DEFAULT_HERO });
  assert.equal(shop.snapshot().coins, 0);
  assert.equal(shop.snapshot().equipped.hat, 'sahara-hat');
  assert.ok(shop.snapshot().owned.includes('no-hat'));
  assert.equal(shop.appearance(oldHero).jacket, '#2f6fd6');
  assert.equal(shop.appearance(oldHero).hatColor, '#d9a66c');
});

test('discoveries keep the best star count and accumulate field notes', async () => {
  const storage = device();
  const shop = new ExplorerShop(storage, null, ['canyon']);
  await shop.rewardLocation('canyon', { stars: 3 });
  const result = await shop.rewardLocation('canyon', { stars: 1, observations: ['sunstick'] });
  assert.equal(result.coins, 0);
  await shop.rewardLocation('canyon', { stars: 3, repeatable: true, observations: ['soil', 'unrecognized'] });
  await shop.rewardLocation('canyon', { stars: 1, repeatable: true, observations: ['tree'] });
  const journal = new ExplorerShop(storage).snapshot().discoveries;
  assert.deepEqual(journal.canyon, { stars: 3, clues: ['tree', 'soil', 'sunstick'] });
});

test('weekly stages persist across sessions and award the completion coins once', async () => {
  const { WeeklyExpedition } = require('../js/logic/WeeklyExpedition');
  const { Daily } = require('../js/logic/Daily');
  const { LOCATIONS } = require('../js/data/locations');
  const keys = LOCATIONS.map(({ id }) => id);
  for (const date of ['2026-11-29', '2026-12-02', '2026-12-07']) {
    const route = WeeklyExpedition.plan(date, Daily.hash, LOCATIONS);
    assert.equal(new Date(route.key + 'T12:00:00Z').getUTCDay(), 1);
    assert.equal(new Set(route.steps.map(({ location }) => location.id)).size, 3);
  }
  const plan = WeeklyExpedition.plan('2026-12-02', Daily.hash, LOCATIONS);
  assert.deepEqual(plan, WeeklyExpedition.plan('2026-12-06', Daily.hash, LOCATIONS));
  const [a, b, c] = plan.steps.map(({ location }) => location.id);
  const storage = device();
  const shop = new ExplorerShop(storage, null, keys);
  const commit = (wallet, stage, id, stars) => wallet.recordWeekly(plan, stage, id, stars, ['sunstick']);
  assert.equal((await commit(shop, 1, b, 3)).ok, false);
  assert.equal((await commit(shop, 0, a, 1)).coins, 5);
  const reopen = new ExplorerShop(storage, null, keys);
  assert.deepEqual(reopen.snapshot().weekly.stars, [1]);
  assert.equal((await commit(reopen, 1, b, 2)).coins, 10);
  assert.equal((await commit(reopen, 2, c, 3)).coins, 60);
  assert.equal((await commit(shop, 2, c, 3)).ok, false);
  assert.equal(shop.snapshot().coins, 105);
  assert.deepEqual(shop.snapshot().weekly.stars, [1, 2, 3]);
  assert.deepEqual(shop.snapshot().discoveries[c], { stars: 3, clues: ['sunstick'] });
});
