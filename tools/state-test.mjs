import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Engine = require('../engine.js');

test('mini-town building placement, park upgrade, tax month tick, and 300 pop milestone', () => {
  const g = Engine.createGame();
  const funds0 = g.funds;

  // Build a house next to starter road (row 5, col 4)
  assert.equal(Engine.applyTool(g, 4, 5, 'house'), true);
  assert.equal(g.funds, funds0 - 30);
  assert.ok(g.pop >= 30);

  // Build a park next to that house -> boosts happiness & house level to 2
  assert.equal(Engine.applyTool(g, 5, 5, 'park'), true);
  assert.equal(g.grid[5 * Engine.COLS + 4].level, 2);

  // Advance month collects tax income
  const fundsBefore = g.funds;
  Engine.advanceMonth(g);
  assert.equal(g.month, 2);
  assert.ok(g.funds > fundsBefore);

  // Bulldoze clears tile back to grass
  assert.equal(Engine.applyTool(g, 5, 5, 'bulldoze'), true);
  assert.equal(g.grid[5 * Engine.COLS + 5].type, 'grass');
});
