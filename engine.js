(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TownEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 12;
  const ROWS = 9;
  const GOAL_POP = 300;
  const TICK_SEC = 2.5;

  const TOOLS = {
    house: { id: 'house', cost: 30, power: -1 },
    shop: { id: 'shop', cost: 45, power: -1 },
    power: { id: 'power', cost: 80, power: 12 },
    road: { id: 'road', cost: 10, power: 0 },
    park: { id: 'park', cost: 25, power: 0 },
    bulldoze: { id: 'bulldoze', cost: 5, power: 0 },
  };

  function makeInitialGrid() {
    const grid = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        // Scenic river bend along right edge
        const isWater = (c === 10 && r >= 2 && r <= 6) || (c === 11 && r >= 3 && r <= 7);
        grid.push({ type: isWater ? 'water' : 'grass', level: 1 });
      }
    }
    // Starter road strip so new players see immediate structure
    for (let c = 2; c <= 7; c++) grid[4 * COLS + c] = { type: 'road', level: 1 };
    grid[3 * COLS + 2] = { type: 'power', level: 1 };
    grid[3 * COLS + 4] = { type: 'house', level: 1 };
    return grid;
  }

  function createGame() {
    const state = {
      phase: 'playing', // 'playing' | 'paused'
      month: 1,
      funds: 360,
      pop: 15,
      happiness: 75,
      powerSupply: 12,
      powerDemand: 1,
      income: 0,
      goalReached: false,
      goalShown: false,
      tool: 'house',
      tickAcc: 0,
      grid: makeInitialGrid(),
      events: [],
    };
    recalcStats(state);
    return state;
  }

  function pushEvent(state, type, data) {
    state.events.push({ type: type, data: data || {} });
  }

  function neighbors(c, r) {
    const out = [];
    if (c > 0) out.push([c - 1, r]);
    if (c < COLS - 1) out.push([c + 1, r]);
    if (r > 0) out.push([c, r - 1]);
    if (r < ROWS - 1) out.push([c, r + 1]);
    return out;
  }

  function hasAdjacent(grid, c, r, type) {
    return neighbors(c, r).some(function (pt) {
      return grid[pt[1] * COLS + pt[0]].type === type;
    });
  }

  function recalcStats(state) {
    let supply = 0;
    let demand = 0;
    let parks = 0;
    let houses = 0;
    let shops = 0;

    for (let i = 0; i < state.grid.length; i++) {
      const t = state.grid[i].type;
      if (t === 'power') supply += 12;
      else if (t === 'house') { demand += 1; houses += 1; }
      else if (t === 'shop') { demand += 1; shops += 1; }
      else if (t === 'park') parks += 1;
    }

    const powered = supply >= demand;
    let pop = 0;
    let tax = 0;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = state.grid[r * COLS + c];
        if (cell.type === 'house') {
          const road = hasAdjacent(state.grid, c, r, 'road');
          const park = hasAdjacent(state.grid, c, r, 'park');
          cell.level = (powered && road && park) ? 2 : 1;
          const pVal = powered ? (road ? (park ? 28 : 18) : 8) : 4;
          pop += pVal;
          tax += Math.round(pVal * 0.45);
        } else if (cell.type === 'shop') {
          const road = hasAdjacent(state.grid, c, r, 'road');
          const nearHouse = hasAdjacent(state.grid, c, r, 'house');
          cell.level = (powered && road && nearHouse) ? 2 : 1;
          tax += powered ? (road ? (nearHouse ? 22 : 14) : 6) : 2;
        }
      }
    }

    const happy = Math.max(20, Math.min(100,
      62 + parks * 8 + (powered ? 10 : -24) + (shops >= Math.ceil(houses / 3) ? 8 : -6)
    ));

    state.powerSupply = supply;
    state.powerDemand = demand;
    state.pop = pop;
    state.happiness = happy;
    state.income = Math.max(5, Math.round(tax * (0.6 + happy / 160)));
  }

  function applyTool(state, c, r, toolId) {
    state.events = [];
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
    const tId = toolId || state.tool;
    const spec = TOOLS[tId];
    if (!spec) return false;

    const idx = r * COLS + c;
    const cell = state.grid[idx];
    if (cell.type === 'water') {
      pushEvent(state, 'deny', { reason: 'water' });
      return false;
    }

    if (tId === 'bulldoze') {
      if (cell.type === 'grass') return false;
      if (state.funds < spec.cost) { pushEvent(state, 'deny', { reason: 'funds' }); return false; }
      state.funds -= spec.cost;
      state.grid[idx] = { type: 'grass', level: 1 };
      recalcStats(state);
      pushEvent(state, 'bulldoze', { c: c, r: r });
      return true;
    }

    if (cell.type !== 'grass') {
      pushEvent(state, 'deny', { reason: 'occupied' });
      return false;
    }

    if (state.funds < spec.cost) {
      pushEvent(state, 'deny', { reason: 'funds' });
      return false;
    }

    state.funds -= spec.cost;
    state.grid[idx] = { type: tId, level: 1 };
    recalcStats(state);
    pushEvent(state, 'build', { type: tId, c: c, r: r });
    checkGoal(state);
    return true;
  }

  function checkGoal(state) {
    if (!state.goalReached && state.pop >= GOAL_POP) {
      state.goalReached = true;
      state.goalShown = true;
      pushEvent(state, 'goal', { pop: state.pop, month: state.month });
    }
  }

  function advanceMonth(state) {
    recalcStats(state);
    state.month += 1;
    state.funds += state.income;
    pushEvent(state, 'tick', { month: state.month, income: state.income });
    checkGoal(state);
  }

  function step(state, dt) {
    state.events = [];
    if (state.phase !== 'playing') return;
    const delta = Math.min(0.05, Math.max(0, dt || 0));
    state.tickAcc += delta;
    if (state.tickAcc >= TICK_SEC) {
      state.tickAcc -= TICK_SEC;
      advanceMonth(state);
    }
  }

  return {
    COLS: COLS,
    ROWS: ROWS,
    GOAL_POP: GOAL_POP,
    TOOLS: TOOLS,
    createGame: createGame,
    applyTool: applyTool,
    advanceMonth: advanceMonth,
    recalcStats: recalcStats,
    step: step,
  };
});
