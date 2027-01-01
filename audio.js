(function (root) {
  'use strict';

  let ctx = null;
  let muted = false;
  let unlocked = false;

  function ensureContext() {
    if (muted || !unlocked) return null;
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return ctx;
  }

  function unlock() { unlocked = true; ensureContext(); }
  function setMuted(val) {
    muted = !!val;
    if (muted && ctx && ctx.state === 'running') ctx.suspend().catch(function () {});
    else if (!muted && unlocked && ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
  }
  function isMuted() { return muted; }
  function suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(function () {}); }
  function resume() { if (!muted && unlocked && ctx && ctx.state === 'suspended') ctx.resume().catch(function () {}); }
  function release() { if (ctx) { ctx.close().catch(function () {}); ctx = null; } }

  function tone(type, f1, f2, dur, vol, delay) {
    const c = ensureContext();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t0);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  }

  function playBuild() { tone('triangle', 480, 720, 0.06, 0.13, 0); }
  function playBulldoze() { tone('sawtooth', 190, 90, 0.1, 0.12, 0); }
  function playDeny() { tone('square', 180, 140, 0.08, 0.09, 0); }
  function playTick() {
    tone('triangle', 660, 660, 0.05, 0.06, 0);
    tone('triangle', 880, 880, 0.07, 0.06, 0.05);
  }
  function playGoal() {
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone('square', f, f, 0.16, 0.11, i * 0.09); });
  }

  root.TownAudio = {
    unlock: unlock, setMuted: setMuted, isMuted: isMuted,
    suspend: suspend, resume: resume, release: release,
    playBuild: playBuild, playBulldoze: playBulldoze, playDeny: playDeny,
    playTick: playTick, playGoal: playGoal,
  };
})(typeof self !== 'undefined' ? self : this);
