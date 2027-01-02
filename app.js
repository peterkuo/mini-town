(function () {
  'use strict';

  const Engine = window.TownEngine;
  const AudioFX = window.TownAudio;

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const playCol = document.getElementById('playCol');
  const hudPop = document.getElementById('hudPop');
  const hudFunds = document.getElementById('hudFunds');
  const hudPower = document.getElementById('hudPower');
  const hudHappy = document.getElementById('hudHappy');
  const hudMonth = document.getElementById('hudMonth');
  const toolBar = document.getElementById('toolBar');
  const nextMonthBtn = document.getElementById('nextMonthBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const restartBtn = document.getElementById('restartBtn');
  const resultOverlay = document.getElementById('resultOverlay');
  const resTitle = document.getElementById('resTitle');
  const resSub = document.getElementById('resSub');
  const continueBtn = document.getElementById('continueBtn');
  const shareResBtn = document.getElementById('shareResBtn');
  const themeBtn = document.getElementById('themeBtn');
  const muteBtn = document.getElementById('muteBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const fsExitBtn = document.getElementById('fsExitBtn');
  const shareBtn = document.getElementById('shareBtn');
  const langSelect = document.getElementById('lang');
  const helpBtn = document.getElementById('helpBtn');
  const helpDialog = document.getElementById('helpDialog');
  const closeHelp = document.getElementById('closeHelp');
  const toastEl = document.getElementById('toast');

  let lang = '';
  let lcdTheme = false;
  let state = Engine.createGame();
  let hoverCell = null;
  let lastTs = 0;
  let toastTimer = null;

  function t(key) {
    const dict = (window.messages && window.messages[lang]) || (window.messages && window.messages.en) || {};
    return dict[key] || (window.messages && window.messages.en && window.messages.en[key]) || key;
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    try {
      if (toastEl.matches(':popover-open')) toastEl.hidePopover();
      toastEl.showPopover();
    } catch (_) { toastEl.style.display = 'block'; }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      try { toastEl.hidePopover(); } catch (_) { toastEl.style.display = 'none'; }
    }, 2200);
  }

  function populateLangs() {
    if (!langSelect || !window.messages) return;
    langSelect.innerHTML = '';
    Object.keys(window.messages).forEach(function (code) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = window.messages[code].name || code;
      langSelect.appendChild(opt);
    });
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get('lang');
    const detected = (typeof window.detectLanguage === 'function')
      ? window.detectLanguage(navigator.languages, navigator.language)
      : 'zh-TW';
    lang = (qLang && window.messages[qLang]) ? qLang : (window.messages[detected] ? detected : 'en');
    langSelect.value = lang;
  }

  function applyTexts() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('title');
    document.querySelectorAll('[data-text]').forEach(function (el) {
      const k = el.getAttribute('data-text');
      if (k) el.textContent = t(k);
    });
    updateHud();
  }

  function updateHud() {
    hudPop.textContent = state.pop + '/' + Engine.GOAL_POP;
    hudFunds.textContent = '$' + state.funds;
    hudPower.textContent = state.powerDemand + '/' + state.powerSupply;
    hudHappy.textContent = state.happiness + '%';
    hudMonth.textContent = 'M' + state.month;
    pauseBtn.textContent = state.phase === 'paused' ? t('resumeBtn') : t('pauseBtn');
    if (state.goalShown) {
      resultOverlay.hidden = false;
      resTitle.textContent = t('goalTitle');
      resSub.textContent = t('goalSummary').replace('{pop}', String(state.pop)).replace('{month}', String(state.month));
    } else {
      resultOverlay.hidden = true;
    }
  }

  function selectTool(toolId) {
    state.tool = toolId;
    toolBar.querySelectorAll('.tool-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tool === toolId);
    });
  }

  function cellAtPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
    const offX = (rect.width - canvas.width * scale) / 2;
    const offY = (rect.height - canvas.height * scale) / 2;
    const x = (e.clientX - rect.left - offX) / scale;
    const y = (e.clientY - rect.top - offY) / scale;
    if (x < 0 || x >= canvas.width || y < 0 || y >= canvas.height) return null;
    const c = Math.floor(x / (canvas.width / Engine.COLS));
    const r = Math.floor(y / (canvas.height / Engine.ROWS));
    if (c < 0 || c >= Engine.COLS || r < 0 || r >= Engine.ROWS) return null;
    return { c: c, r: r };
  }

  function drawScene() {
    const W = canvas.width;
    const H = canvas.height;
    const tw = W / Engine.COLS;
    const th = H / Engine.ROWS;

    const pal = lcdTheme ? {
      grass: '#9bac72', grassAlt: '#91a269', water: '#586b35', road: '#3a4a24', roadDash: '#c7d69e',
      house: '#2a3a18', houseRoof: '#16220c', shop: '#435726', shopAwning: '#dce8b8',
      power: '#18260c', park: '#6c7f43', grid: 'rgba(22,34,12,0.18)', hover: '#16220c',
    } : {
      grass: '#2d6a4f', grassAlt: '#275d45', water: '#0284c7', road: '#334155', roadDash: '#facc15',
      house: '#fef3c7', houseRoof: '#dc2626', shop: '#dbeafe', shopAwning: '#2563eb',
      power: '#eab308', park: '#4ade80', grid: 'rgba(255,255,255,0.08)', hover: '#facc15',
    };

    for (let r = 0; r < Engine.ROWS; r++) {
      for (let c = 0; c < Engine.COLS; c++) {
        const cell = state.grid[r * Engine.COLS + c];
        const x = c * tw;
        const y = r * th;

        // Base tile
        ctx.fillStyle = cell.type === 'water' ? pal.water : ((r + c) % 2 === 0 ? pal.grass : pal.grassAlt);
        ctx.fillRect(x, y, tw, th);

        if (cell.type === 'road') {
          ctx.fillStyle = pal.road;
          ctx.fillRect(x + 2, y + 2, tw - 4, th - 4);
          ctx.fillStyle = pal.roadDash;
          ctx.fillRect(x + tw / 2 - 5, y + th / 2 - 2, 10, 4);
        } else if (cell.type === 'house') {
          ctx.fillStyle = pal.house;
          ctx.fillRect(x + 9, y + 18, tw - 18, th - 23);
          ctx.fillStyle = pal.houseRoof;
          ctx.beginPath();
          ctx.moveTo(x + 6, y + 20); ctx.lineTo(x + tw / 2, y + 6); ctx.lineTo(x + tw - 6, y + 20);
          ctx.closePath(); ctx.fill();
          if (cell.level >= 2) {
            // Lv2 upgraded golden star badge
            ctx.fillStyle = pal.power;
            ctx.fillRect(x + tw / 2 - 3, y + 25, 6, 6);
          }
        } else if (cell.type === 'shop') {
          ctx.fillStyle = pal.shop;
          ctx.fillRect(x + 7, y + 14, tw - 14, th - 19);
          ctx.fillStyle = pal.shopAwning;
          ctx.fillRect(x + 5, y + 10, tw - 10, 9);
          ctx.fillStyle = pal.road;
          ctx.fillRect(x + 14, y + 25, tw - 28, 10);
        } else if (cell.type === 'power') {
          ctx.fillStyle = pal.road;
          ctx.fillRect(x + 6, y + 12, tw - 12, th - 17);
          ctx.fillStyle = pal.power;
          ctx.beginPath();
          ctx.moveTo(x + tw / 2 + 2, y + 15); ctx.lineTo(x + tw / 2 - 7, y + 28);
          ctx.lineTo(x + tw / 2, y + 28); ctx.lineTo(x + tw / 2 - 3, y + 40);
          ctx.lineTo(x + tw / 2 + 8, y + 25); ctx.lineTo(x + tw / 2 + 1, y + 25);
          ctx.closePath(); ctx.fill();
        } else if (cell.type === 'park') {
          ctx.fillStyle = pal.park;
          ctx.beginPath(); ctx.arc(x + tw / 2, y + th / 2 - 2, 13, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = pal.road;
          ctx.fillRect(x + tw / 2 - 2, y + th / 2 + 8, 4, 8);
        }

        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, tw, th);
      }
    }

    if (hoverCell) {
      ctx.strokeStyle = pal.hover;
      ctx.lineWidth = 3;
      ctx.strokeRect(hoverCell.c * tw + 2, hoverCell.r * th + 2, tw - 4, th - 4);
    }
  }

  function handleEvents() {
    for (let i = 0; i < state.events.length; i++) {
      const ev = state.events[i];
      if (ev.type === 'build') AudioFX.playBuild();
      else if (ev.type === 'bulldoze') AudioFX.playBulldoze();
      else if (ev.type === 'deny') {
        AudioFX.playDeny();
        if (ev.data.reason === 'funds') showToast(t('noFundsToast'));
      } else if (ev.type === 'tick') AudioFX.playTick();
      else if (ev.type === 'goal') AudioFX.playGoal();
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenEnabled) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    else playCol.requestFullscreen().catch(function () {});
  }

  function doShare() {
    const txt = t('shareText').replace('{pop}', String(state.pop)).replace('{month}', String(state.month)).replace('{happy}', String(state.happiness));
    if (navigator.share) { navigator.share({ title: t('title'), text: txt }).catch(function () {}); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { showToast(t('copiedToast')); }).catch(function () { fallbackCopy(txt); });
    } else fallbackCopy(txt);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); showToast(t('copiedToast')); } catch (_) {}
    document.body.removeChild(ta);
  }

  function handleKeyDown(e) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (helpDialog && helpDialog.open) return;
    const k = e.key.toLowerCase();
    if (k === 'f') { e.preventDefault(); toggleFullscreen(); return; }
    if (k === 'm') { e.preventDefault(); AudioFX.unlock(); AudioFX.setMuted(!AudioFX.isMuted()); muteBtn.textContent = AudioFX.isMuted() ? '🔇' : '🔊'; return; }
    if (k === 'p') { e.preventDefault(); state.phase = state.phase === 'playing' ? 'paused' : 'playing'; updateHud(); return; }
    if (k === 'r') { e.preventDefault(); state = Engine.createGame(); updateHud(); return; }
    if (k === ' ') { e.preventDefault(); AudioFX.unlock(); state.events = []; Engine.advanceMonth(state); handleEvents(); updateHud(); return; }
    const map = { '1': 'house', '2': 'shop', '3': 'road', '4': 'park', '5': 'power', '6': 'bulldoze' };
    if (map[k]) selectTool(map[k]);
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (!document.hidden && (!helpDialog || !helpDialog.open)) {
      Engine.step(state, dt);
      if (state.events.length > 0) {
        handleEvents();
        updateHud();
      }
    }
    drawScene();
    requestAnimationFrame(loop);
  }

  populateLangs();
  applyTexts();
  if (!document.fullscreenEnabled && fullscreenBtn) fullscreenBtn.hidden = true;

  canvas.addEventListener('pointermove', function (e) { hoverCell = cellAtPointer(e); });
  canvas.addEventListener('pointerleave', function () { hoverCell = null; });
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    AudioFX.unlock();
    const cell = cellAtPointer(e);
    if (!cell) return;
    Engine.applyTool(state, cell.c, cell.r);
    handleEvents();
    updateHud();
  });

  toolBar.addEventListener('click', function (e) {
    const btn = e.target.closest('.tool-btn');
    if (!btn) return;
    AudioFX.unlock();
    selectTool(btn.dataset.tool);
  });

  nextMonthBtn.addEventListener('click', function () {
    AudioFX.unlock();
    state.events = [];
    Engine.advanceMonth(state);
    handleEvents();
    updateHud();
  });
  pauseBtn.addEventListener('click', function () { state.phase = state.phase === 'playing' ? 'paused' : 'playing'; updateHud(); });
  restartBtn.addEventListener('click', function () { AudioFX.unlock(); state = Engine.createGame(); selectTool('house'); updateHud(); });
  continueBtn.addEventListener('click', function () { state.goalShown = false; updateHud(); });

  langSelect.addEventListener('change', function () { lang = langSelect.value; applyTexts(); });
  themeBtn.addEventListener('click', function () { lcdTheme = !lcdTheme; document.body.classList.toggle('theme-lcd', lcdTheme); });
  muteBtn.addEventListener('click', function () { AudioFX.unlock(); AudioFX.setMuted(!AudioFX.isMuted()); muteBtn.textContent = AudioFX.isMuted() ? '🔇' : '🔊'; });
  if (fullscreenBtn) fullscreenBtn.addEventListener('click', toggleFullscreen);
  if (fsExitBtn) fsExitBtn.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', function () { if (fsExitBtn) fsExitBtn.hidden = !document.fullscreenElement; });
  if (shareBtn) shareBtn.addEventListener('click', doShare);
  if (shareResBtn) shareResBtn.addEventListener('click', doShare);

  helpBtn.addEventListener('click', function () { AudioFX.suspend(); if (helpDialog && typeof helpDialog.showModal === 'function') helpDialog.showModal(); });
  closeHelp.addEventListener('click', function () { if (helpDialog) helpDialog.close(); });
  if (helpDialog) helpDialog.addEventListener('close', function () { AudioFX.resume(); });

  document.addEventListener('keydown', handleKeyDown);
  document.addEventListener('visibilitychange', function () { if (document.hidden) AudioFX.suspend(); else AudioFX.resume(); });
  window.addEventListener('pagehide', function () { AudioFX.release(); });

  requestAnimationFrame(loop);
})();

/* Retro Encyclopedia Fullscreen Max-Fill Fit v2 */
;(function () {
  function fitFsCanvas() {
    const fsEl = document.fullscreenElement;
    const all = document.querySelectorAll('canvas:not(#contactSheet)');
    if (!fsEl) {
      all.forEach(function (cv) {
        cv.style.removeProperty('width');
        cv.style.removeProperty('height');
      });
      return;
    }
    const cv = fsEl.querySelector('canvas:not(#contactSheet)');
    if (!cv) return;
    const wrap = cv.parentElement || fsEl;
    const availW = Math.max(100, wrap.clientWidth);
    const availH = Math.max(100, wrap.clientHeight);
    const cw = cv.width || 480;
    const ch = cv.height || 320;
    const scale = Math.min(availW / cw, availH / ch);
    cv.style.setProperty('width', Math.floor(cw * scale) + 'px', 'important');
    cv.style.setProperty('height', Math.floor(ch * scale) + 'px', 'important');
  }
  function scheduleFit() {
    fitFsCanvas();
    requestAnimationFrame(fitFsCanvas);
    setTimeout(fitFsCanvas, 120);
  }
  document.addEventListener('fullscreenchange', scheduleFit);
  window.addEventListener('resize', function () {
    if (document.fullscreenElement) fitFsCanvas();
  });
})();
