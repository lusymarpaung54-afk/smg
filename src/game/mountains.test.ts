import test from 'node:test';
import assert from 'node:assert/strict';
import { MOUNTAINS, getMountainById, getTerrainHeight, distanceToTrail, worldYToAltitudeMeters } from './mountains';

test('contains all 10 required Indonesian mountains with unique IDs and names', () => {
  assert.equal(MOUNTAINS.length, 10);
  const ids = new Set(MOUNTAINS.map((m) => m.id));
  assert.equal(ids.size, 10);
  const expected = ['semeru', 'rinjani', 'merapi', 'kerinci', 'bromo', 'prau', 'gede', 'slamet', 'sibayak', 'sinabung'];
  for (const id of expected) {
    assert.ok(ids.has(id as never), `missing mountain ${id}`);
  }
});

test('every mountain has a distinct procedural terrain profile', () => {
  const signatures = new Set<string>();
  const sampleCoords = [
    [0, 0],
    [15, -15],
    [-25, 10],
    [0, 50],
    [40, 0],
    [-10, -40],
  ];
  for (const m of MOUNTAINS) {
    const sig = sampleCoords.map(([x, z]) => Math.round(getTerrainHeight(m, x, z) * 10)).join(',');
    signatures.add(sig);
    assert.equal(m.waypoints.length, 5, `${m.id} should have 5 waypoints`);
    assert.ok(distanceToTrail(m, m.trailPoints[0].x, m.trailPoints[0].z) < 0.01);
  }
  assert.equal(signatures.size, 10, 'each mountain must produce a unique height signature');
});

test('summit elevation maps accurately from terrain height to mdpl', () => {
  for (const m of MOUNTAINS) {
    const summit = m.waypoints.find((w) => w.id === 'summit')!;
    const y = getTerrainHeight(m, summit.x, summit.z);
    const alt = worldYToAltitudeMeters(m, y);
    assert.ok(Math.abs(alt - m.elevationMeters) <= 5, `${m.id} summit altitude mismatch: ${alt} vs ${m.elevationMeters}`);
  }
});

test('getMountainById falls back safely and finds sibayak', () => {
  const sib = getMountainById('sibayak');
  assert.equal(sib.name, 'Gunung Sibayak');
  assert.equal(sib.elevationMeters, 2094);
});
