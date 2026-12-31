import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addXp,
  applyInventoryItem,
  bearingDegrees,
  computeAmbientTempC,
  computeOxygenPct,
  createInitialStats,
  createMissionsForMountain,
  defaultProgress,
  formatClock,
  getTimePhase,
  stepSurvival,
} from './survival';
import { getMountainById } from './mountains';
import { CHARACTERS, createInitialInventory } from './data';

test('time phases and clock formatting match day-night cycle', () => {
  assert.equal(getTimePhase(5.5), 'sunrise');
  assert.equal(getTimePhase(8.0), 'pagi');
  assert.equal(getTimePhase(12.0), 'siang');
  assert.equal(getTimePhase(15.5), 'sore');
  assert.equal(getTimePhase(17.5), 'sunset');
  assert.equal(getTimePhase(22.0), 'malam');
  assert.equal(formatClock(6.5), '06:30');
});

test('altitude reduces oxygen and temperature, fire and tent warm up player', () => {
  const semeru = getMountainById('semeru');
  assert.equal(computeOxygenPct(1800), 100);
  assert.ok(computeOxygenPct(3676) < 80);

  const coldNight = computeAmbientTempC(semeru, 3600, 2, 'badai', false, false);
  const nearCamp = computeAmbientTempC(semeru, 3600, 2, 'badai', true, true);
  assert.ok(nearCamp > coldNight + 10);
});

test('running drains stamina and resting restores it', () => {
  const sib = getMountainById('sibayak');
  const char = CHARACTERS[0];
  const initial = createInitialStats(sib);

  const afterRun = stepSurvival({
    stats: initial,
    mountain: sib,
    character: char,
    dt: 3,
    speed: 6.5,
    isRunning: true,
    isClimbing: false,
    isResting: false,
    isSleeping: false,
    nearFire: false,
    inTent: false,
    weather: 'cerah',
    timeOfDay: 7,
    altitudeMeters: 1500,
  });
  assert.ok(afterRun.stats.stamina < initial.stamina);

  const afterSleep = stepSurvival({
    stats: afterRun.stats,
    mountain: sib,
    character: char,
    dt: 2,
    speed: 0,
    isRunning: false,
    isClimbing: false,
    isResting: true,
    isSleeping: true,
    nearFire: true,
    inTent: true,
    weather: 'cerah',
    timeOfDay: 23,
    altitudeMeters: 1500,
  });
  assert.ok(afterSleep.stats.stamina > afterRun.stats.stamina);
});

test('inventory items restore stats and decrement quantity', () => {
  const sib = getMountainById('sibayak');
  const stats = { ...createInitialStats(sib), thirst: 40, hunger: 30, health: 40 };
  const inv = createInitialInventory();

  const resWater = applyInventoryItem(stats, inv, 'water');
  assert.equal(resWater.used, true);
  assert.ok(resWater.stats.thirst > stats.thirst);

  const resMed = applyInventoryItem(resWater.stats, resWater.items, 'medkit');
  assert.ok(resMed.stats.health > stats.health);
  assert.equal(resMed.items.find((i) => i.id === 'medkit')?.quantity, 2);

  const resTent = applyInventoryItem(stats, inv, 'tent');
  assert.equal(resTent.special, 'tent');
});

test('missions, XP leveling, and compass bearings work accurately', () => {
  const sib = getMountainById('sibayak');
  const missions = createMissionsForMountain(sib);
  assert.ok(missions.length >= 6);
  assert.equal(missions[0].completed, true);

  const p0 = defaultProgress();
  const res = addXp(p0, 300);
  assert.equal(res.leveledUp, true);
  assert.ok(res.progress.level >= 2);

  assert.equal(Math.round(bearingDegrees(0, 0, 0, -10)), 0); // North
  assert.equal(Math.round(bearingDegrees(0, 0, 10, 0)), 90); // East
});
