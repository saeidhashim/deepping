/* deepping — daily tech trivia. No backend: state lives in localStorage. */
(function () {
  'use strict';

  var DATA = window.DEEPPING || { sets: [] };
  var LS = 'deepping.v1';
  var URL_TEXT = 'saeidhashim.github.io/deepping';

  var LAYERS = [
    { name: 'Surface', c: '#4DE3FF' },
    { name: 'Gateway', c: '#57F5B0' },
    { name: 'Subnet', c: '#8FA8FF' },
    { name: 'Server Room', c: '#B072FF' },
    { name: 'Mainframe', c: '#FF6FB5' },
    { name: 'Kernel', c: '#FF4D9D' },
    { name: 'Core', c: '#FF2D6F' }
  ];

  var RARITY = {
    surface: { label: 'Surface', medal: 'medal-surface', c: '#4DE3FF', hi: '#E6FBFF', lo: '#1FA9DC',
      sub: 'Top of the stack. Everyone gets this one.' },
    cached: { label: 'Cached', medal: 'medal-cached', c: '#57F5B0', hi: '#E8FFF5', lo: '#12A473',
      sub: 'Someone already had this one loaded. Now you do too.' },
    link: { label: 'Deep Link', medal: 'medal-link', c: '#B072FF', hi: '#F7EDFF', lo: '#6E33C9',
      sub: 'Past the index. You knew the exact path.' },
    root: { label: 'Root', medal: 'medal-root', c: '#FF6FB5', hi: '#FFE9F4', lo: '#B22C6B',
      sub: 'Privileged knowledge. Most players never get here.' },
    zeroday: { label: 'Zero Day', medal: 'medal-zeroday', c: '#FFD34B', hi: '#FFF7CE', lo: '#E0960A',
      sub: 'A hole nobody patched. You found it on the last hop.' }
  };
  var RARITY_ORDER = ['surface', 'cached', 'link', 'root', 'zeroday'];

  var $ = function (id) { return document.getElementById(id); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  function keyOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function shiftKey(k, n) {
    var p = k.split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + n); return keyOf(d);
  }
  function daysBetween(a, b) {
    return Math.round((Date.parse(b + 'T00:00:00') - Date.parse(a + 'T00:00:00')) / 86400000);
  }
  function rgba(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  var SETS = (DATA.sets || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  var START = DATA.startDate || (SETS[0] ? SETS[0].date : null);

  function setFor(k) {
    if (!SETS.length) return null;
    for (var i = 0; i < SETS.length; i++) if (SETS[i].date === k) return SETS[i];
    var idx = ((daysBetween(START, k) % SETS.length) + SETS.length) % SETS.length;
    return SETS[idx];
  }
  function dayNum(k) { return daysBetween(START, k) + 1; }
  function dayLabel(k) { return '#' + String(dayNum(k)).padStart(3, '0'); }

  /* ---------- state ---------- */
  function load() {
    try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; }
  }
  function save(s) { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) {} }
  function playFor(k) {
    var s = load();
    return (s.plays && s.plays[k]) || null;
  }

  var T = null;      // today's date key
  var SET = null;    // today's set
  var play = null;   // today's play record
  var idx = 0;       // current question index
  var sel = -1;      // selected option
  var cur = 'home';  // visible screen
  var busy = false;  // locking in: ignore input during the commit beat

  /* ---------- chrome ---------- */
  var BG = {
    home: ['bg-surface.webp', 'tint--top'],
    q: ['bg-deep.webp', 'tint--deep'],
    hit: ['bg-deep.webp', 'tint--deep'],
    hitGold: ['bg-core.webp', 'tint--gold'],
    miss: ['bg-deep.webp', 'tint--deep'],
    r: ['bg-core.webp', 'tint--deep']
  };
  var bgFront = 'bgA', lastBg = '';
  function paint(kind) {
    var b = BG[kind] || BG.home;
    if (kind !== lastBg) {
      var incoming = bgFront === 'bgA' ? 'bgB' : 'bgA';
      var inEl = $(incoming), outEl = $(bgFront);
      inEl.style.backgroundImage = 'url("' + b[0] + '")';
      inEl.classList.add('on');
      outEl.classList.remove('on');
      bgFront = incoming;
      lastBg = kind;
    }
    $('tint').className = 'tint ' + b[1];
  }
  var SCREENS = { home: 'scr-home', q: 'scr-q', hit: 'scr-hit', miss: 'scr-miss', r: 'scr-r' };
  var PRIMARY = { home: 'btnPlay', q: 'btnLock', hit: 'btnHitNext', miss: 'btnMissNext', r: 'btnCopy' };

  function focusEl(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  }
  /* Put the caret on the screen's main action so Enter/Space always has a target. */
  function focusPrimary() {
    var id = PRIMARY[cur];
    var el = id ? $(id) : null;
    if (el && !el.disabled) return focusEl(el);
    if (cur === 'q') return focusEl($('scr-q'));   // nothing picked yet: keep the ring off the answers
    focusEl(document.body);
  }

  /* every screen enters the same way: content rises in sequence, the old one leaves */
  function stagger(el) {
    var kids = el.children;
    for (var i = 0; i < kids.length; i++) kids[i].style.setProperty('--i', String(i));
  }

  function show(name, kind) {
    Object.keys(SCREENS).forEach(function (k) {
      var el = $(SCREENS[k]);
      if (k === name || !el.classList.contains('on')) { el.classList.remove('leaving'); return; }
      el.classList.remove('on');
      el.classList.add('leaving');
      setTimeout(function () { el.classList.remove('leaving'); }, 220);
    });
    var el = $(SCREENS[name]);
    cur = name;
    var inner = el.querySelector('.inner');
    stagger(inner);
    void el.offsetWidth;            // restart the entry animation
    el.classList.add('on');
    paint(kind || name);
    if (name === 'q' || name === 'r') inner.scrollTop = 0;
    requestAnimationFrame(focusPrimary);
  }
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, 1700);
  }

  /* ---------- shared art bits ---------- */
  function buildHomeLadder() {
    var box = $('homeLadder');
    if (!box || box.children.length) return;
    LAYERS.forEach(function (l, i) {
      var item = document.createElement('div');
      item.className = 'hl-item';
      item.style.setProperty('--i', String(i + 4));
      item.innerHTML = '<i class="hl-dot"></i><span></span>';
      item.querySelector('.hl-dot').style.setProperty('--c', l.c);
      item.querySelector('span').textContent = l.name;
      box.appendChild(item);
      if (i < LAYERS.length - 1) {
        var ln = document.createElement('i'); ln.className = 'hl-line'; box.appendChild(ln);
      }
    });
  }

  function buildStepper(activeKey, color) {
    var box = $('hitLadder');
    box.innerHTML = '';
    var active = RARITY_ORDER.indexOf(activeKey);
    RARITY_ORDER.forEach(function (key, i) {
      if (i) {
        var s = document.createElement('span'); s.className = 'arrow'; s.textContent = '›';
        if (i <= active) s.classList.add('lit');
        box.appendChild(s);
      }
      var step = document.createElement('div');
      step.className = 'step';
      var img = document.createElement('img');
      img.src = RARITY[key].medal + '.webp';
      img.alt = '';
      img.width = 26; img.height = 26;
      var lab = document.createElement('span');
      lab.textContent = RARITY[key].label;
      if (key === activeKey) { img.style.filter = 'drop-shadow(0 0 10px ' + rgba(color, .5) + ')'; lab.style.color = color; }
      step.appendChild(img); step.appendChild(lab);
      box.appendChild(step);
    });
    /* light the ladder up to the rarity you just pulled, one socket at a time */
    var steps = box.querySelectorAll('.step');
    for (var i = 0; i < steps.length; i++) {
      (function (el, n) {
        if (n > active) return;
        setTimeout(function () {
          el.classList.add(n === active ? 'on' : 'lit');
        }, 220 + n * 70);
      })(steps[i], i);
    }
  }

  /* ---------- home ---------- */
  function renderHome() {
    var s = load();
    var streak = (s.streak && s.streak.n) || 0;
    var bits = ['Set ' + dayLabel(T)];
    if (play && play.done) bits.push('done');
    if (streak > 1 && s.streak.last === T) bits.push(streak + '-day streak');
    else if (streak > 1 && s.streak.last === shiftKey(T, -1)) bits.push(streak + '-day streak');
    $('setLine').textContent = bits.join(' · ').toUpperCase();

    var b = $('btnPlay');
    if (play && play.done) {
      b.textContent = "See today's result";
      $('homeMicro').textContent = 'Next set at midnight';
    } else if (play && play.picks.length) {
      b.textContent = 'Continue today\'s set';
      $('homeMicro').textContent = 'Question ' + (play.picks.length + 1) + ' of 7 waiting';
    } else {
      b.textContent = "Play today's set";
      $('homeMicro').textContent = 'A new set drops at midnight';
    }
    buildHomeLadder();
    show('home');
  }

  /* ---------- question ---------- */
  function buildRail() {
    var rail = $('rail');
    rail.querySelectorAll('.node').forEach(function (n) { n.remove(); });
    for (var i = 0; i < 7; i++) {
      var n = document.createElement('div');
      n.className = 'node';
      n.style.top = (4 + i * 15.33) + '%';
      var lab = document.createElement('span');
      lab.className = 'nlab';
      lab.textContent = LAYERS[i].name;
      n.appendChild(lab);
      rail.appendChild(n);
    }
  }
  function paintRail() {
    var nodes = $('rail').querySelectorAll('.node');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i], layer = LAYERS[i];
      n.style.setProperty('--c', layer.c);
      n.className = 'node' + (play.correct[i] ? ' done' : (i === idx ? ' now' : ''));
    }
    var fill = $('railFill');
    if (fill) fill.style.height = (idx * 15.33) + '%';
  }
  function renderQuestion() {
    var q = SET.questions[idx];
    var layer = LAYERS[idx];
    var r = RARITY[q.rarity] || RARITY.surface;
    $('qLayer').textContent = 'L' + (idx + 1) + ' · ' + layer.name.toUpperCase();
    $('qLayer').style.setProperty('--lc', layer.c);
    $('qCat').textContent = q.cat;
    $('qRarity').textContent = r.label;
    $('qRarity').style.setProperty('--rc', r.c);
    $('qRarity').style.setProperty('--rcg', rgba(r.c, .3));
    $('qText').textContent = q.q;

    var plates = $('plates');
    plates.innerHTML = '';
    q.a.forEach(function (text, i) {
      var b = document.createElement('button');
      b.className = 'plate';
      b.type = 'button';
      b.dataset.i = String(i);
      b.style.setProperty('--i', String(i));
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<span class="k">' + 'ABCD'[i] + '</span><span class="t"></span>';
      b.querySelector('.t').textContent = text;
      b.addEventListener('click', function () { select(i); });
      plates.appendChild(b);
    });
    sel = -1;
    busy = false;
    $('btnLock').disabled = true;
    paintRail();
    show('q');
  }
  function select(i, focus) {
    if (busy || i < 0 || i > 3) return;
    sel = i;
    var plates = $('plates').children;
    for (var k = 0; k < plates.length; k++) {
      var on = k === i;
      plates[k].classList.toggle('plate--on', on);
      plates[k].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    $('btnLock').disabled = false;
    if (focus) focusEl(plates[i]);
  }
  function moveSel(d) {
    var n = sel < 0 ? (d > 0 ? 0 : 3) : Math.min(3, Math.max(0, sel + d));
    select(n, true);
  }

  /* ---------- answers ---------- */
  function lock() {
    if (busy || sel < 0 || idx >= 7) return;
    var q = SET.questions[idx];
    var right = sel === q.correct;
    var picked = sel;
    play.picks[idx] = sel;
    play.correct[idx] = right;
    var st = load();
    st.plays = st.plays || {};
    st.plays[T] = play;
    save(st);

    busy = true;
    var plates = $('plates').children;
    for (var k = 0; k < plates.length; k++) {
      if (k !== picked) plates[k].classList.add('plate--dim');
    }
    plates[picked].classList.add('plate--commit');
    $('btnLock').disabled = true;

    setTimeout(function () {
      busy = false;
      if (right) showHit(q); else showMiss(q);
    }, 250);
  }

  function showHit(q) {
    var r = RARITY[q.rarity] || RARITY.surface;
    var gold = q.rarity === 'zeroday';
    var scr = $('scr-hit');
    scr.style.setProperty('--rc', r.c);
    scr.style.setProperty('--rcg', rgba(r.c, .34));
    $('hitMedal').src = r.medal + '.webp';
    $('hitKicker').textContent = gold ? 'Rarest pull' : 'Answer accepted';
    $('hitKicker').style.color = r.c;
    $('hitTitle').textContent = r.label.toUpperCase();
    $('hitTitle').style.setProperty('--rc', r.c);
    $('hitTitle').style.setProperty('--hi', r.hi);
    $('hitTitle').style.setProperty('--lo', r.lo);
    $('hitSub').textContent = r.sub;

    buildStepper(q.rarity, r.c);

    var last = idx === 6;
    var btn = $('btnHitNext');
    btn.textContent = last ? 'See result' : 'Continue';
    show('hit', gold ? 'hitGold' : 'hit');
  }

  function showMiss(q) {
    $('mAns').textContent = 'ABCD'[q.correct] + ' · ' + q.a[q.correct];
    $('mWhy').textContent = q.why;
    var held = $('mHeld');
    held.innerHTML = '';
    for (var i = 0; i < 7; i++) {
      var it = document.createElement('i');
      if (play.correct[i]) { it.className = 'on'; it.style.setProperty('--c', LAYERS[i].c); }
      held.appendChild(it);
    }
    $('mHeldCap').textContent = 'Depth held · L' + (idx + 1) + ' ' + LAYERS[idx].name;
    $('btnMissNext').textContent = idx === 6 ? 'See result' : 'Next hop';
    show('miss');
    var big = $('mBig');
    big.classList.remove('glitch');
    void big.offsetWidth;
    big.classList.add('glitch');
  }

  function advance() {
    if (busy) return;
    idx++;
    if (idx >= 7) return finish();
    renderQuestion();
  }

  function countCorrect() {
    return play.correct.filter(Boolean).length;
  }
  function rarestHit() {
    var best = -1;
    for (var i = 0; i < 7; i++) {
      if (!play.correct[i]) continue;
      var r = SET.questions[i].rarity;
      best = Math.max(best, RARITY_ORDER.indexOf(r));
    }
    return best < 0 ? null : RARITY_ORDER[best];
  }

  function finish() {
    play.done = true;
    var s = load();
    s.plays = s.plays || {};
    s.plays[T] = play;
    var st = s.streak || { n: 0, last: null };
    if (st.last !== T) {
      st.n = st.last === shiftKey(T, -1) ? (st.n || 0) + 1 : 1;
      st.last = T;
    }
    s.streak = st;
    save(s);
    renderResults();
  }

  function shareText() {
    var depth = countCorrect();
    var name = depth > 0 ? LAYERS[depth - 1].name.toUpperCase() : 'SURFACE';
    var bar = '█'.repeat(depth) + '░'.repeat(7 - depth);
    var rare = rarestHit();
    var s = load();
    var streak = (s.streak && s.streak.last === T && s.streak.n) || 0;
    var lines = [
      'DEEPPING ' + dayLabel(T),
      bar + ' ' + name + ' · L' + depth,
      depth + '/7' + (rare ? ' · RAREST ' + RARITY[rare].label.toUpperCase() : '')
    ];
    if (streak > 1) lines.push(streak + '-day streak');
    lines.push(URL_TEXT);
    return lines.join('\n');
  }

  function renderResults() {
    var depth = countCorrect();
    var layer = depth > 0 ? LAYERS[depth - 1] : LAYERS[0];
    var rare = rarestHit();
    $('scr-r').style.setProperty('--rc', layer.c);
    $('scr-r').style.setProperty('--rcg', rgba(layer.c, .3));
    $('rTitle').textContent = depth > 0 ? layer.name.toUpperCase() : 'SURFACE';
    $('rLine').textContent = depth + ' of 7 correct · ' + depth + (depth === 1 ? ' layer down' : ' layers down');

    var tiles = $('rTiles');
    tiles.innerHTML = '';
    for (var i = 0; i < 7; i++) {
      var d = document.createElement('div');
      d.style.setProperty('--i', String(i));
      if (play.correct[i]) {
        var r = RARITY[SET.questions[i].rarity] || RARITY.surface;
        d.className = 'tile hit';
        d.style.setProperty('--tc', rgba(r.c, .55));
        d.style.setProperty('--tcg', rgba(r.c, .2));
        d.title = r.label + ' · L' + (i + 1) + ' ' + LAYERS[i].name;
        d.innerHTML = '<img src="' + r.medal + '.webp" alt="' + r.label + '" width="40" height="40">';
      } else {
        d.className = 'tile miss';
        d.title = 'Missed · L' + (i + 1) + ' ' + LAYERS[i].name;
        d.textContent = '×';
      }
      tiles.appendChild(d);
    }

    var meta = $('rMeta');
    meta.innerHTML = '';
    var chip1 = document.createElement('span');
    chip1.className = 'chip';
    chip1.innerHTML = rare ? 'Rarest pull <b>' + RARITY[rare].label.toUpperCase() + '</b>' : 'No pulls today';
    meta.appendChild(chip1);
    var s = load();
    if (s.streak && s.streak.last === T && s.streak.n > 1) {
      var chip2 = document.createElement('span');
      chip2.className = 'chip';
      chip2.innerHTML = 'Streak <b>' + s.streak.n + ' days</b>';
      meta.appendChild(chip2);
    }

    $('rShare').textContent = shareText();
    $('rMascot').src = depth >= 4 ? 'mascot-hype.webp' : 'mascot-base.webp';
    $('rNext').textContent = 'Next set tomorrow · 7 new questions';
    show('r');
  }

  /* ---------- actions ---------- */
  function startOrResume() {
    if (busy) return;
    if (play && play.done) return renderResults();
    if (!play) {
      play = { picks: [], correct: [], done: false };
      var s = load();
      s.plays = s.plays || {};
      s.plays[T] = play;
      save(s);
    }
    idx = play.picks.length;
    if (idx >= 7) return finish();
    renderQuestion();
  }

  async function copyResult() {
    var text = shareText();
    var ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
    } catch (e) {}
    if (!ok) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
        ok = document.execCommand('copy'); ta.remove();
      } catch (e) { ok = false; }
    }
    var b = $('btnCopy');
    if (ok) {
      b.textContent = 'Copied';
      toast('Result copied');
      setTimeout(function () { b.textContent = 'Copy result'; }, 1800);
    } else {
      toast('Copy failed · select the text');
    }
  }

  /* ---------- keyboard ---------- */
  var root = document.documentElement;
  function kbMode(on) { root.classList.toggle('kb', !!on); }
  document.addEventListener('pointerdown', function () { kbMode(false); }, true);
  document.addEventListener('mousedown', function () { kbMode(false); }, true);

  function isSpace(e) { return e.key === ' ' || e.key === 'Spacebar' || e.code === 'Space'; }
  function isEnter(e) { return e.key === 'Enter'; }

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    kbMode(true);

    if (cur === 'q') {
      var k = e.key;
      if (k >= '1' && k <= '4') { e.preventDefault(); select(Number(k) - 1, true); return; }
      var letter = (k || '').toLowerCase();
      if (letter.length === 1 && 'abcd'.indexOf(letter) >= 0) { e.preventDefault(); select('abcd'.indexOf(letter), true); return; }
      if (k === 'ArrowDown' || k === 'ArrowRight') { e.preventDefault(); moveSel(1); return; }
      if (k === 'ArrowUp' || k === 'ArrowLeft') { e.preventDefault(); moveSel(-1); return; }
      if (isEnter(e) || isSpace(e)) {
        e.preventDefault();
        var ae = document.activeElement;
        var plate = ae && ae.closest ? ae.closest('.plate') : null;
        if (plate) {
          var pi = Number(plate.dataset.i);
          if (sel === pi) lock(); else select(pi, true);
        } else if (sel >= 0) {
          lock();
        } else {
          select(0, true);
        }
        return;
      }
    } else {
      if (isEnter(e) || isSpace(e)) {
        var a2 = document.activeElement;
        if (a2 && (a2.tagName === 'BUTTON' || a2.tagName === 'A')) return;  // native activation
        e.preventDefault();
        var id = PRIMARY[cur], el = id ? $(id) : null;
        if (el && !el.disabled) el.click();
        return;
      }
    }

    if (e.key === 'Escape') {
      if (cur === 'q' || cur === 'r' || cur === 'hit' || cur === 'miss') { e.preventDefault(); renderHome(); }
      return;
    }
    if (cur === 'r' && (e.key === 'c' || e.key === 'C')) { e.preventDefault(); copyResult(); }
  }

  /* ---------- wiring ---------- */
  function boot() {
    T = keyOf(new Date());
    SET = setFor(T);
    play = playFor(T);
    buildRail();
    if (!SET || !SET.questions || SET.questions.length !== 7) {
      $('setLine').textContent = 'SET UNAVAILABLE';
      $('homeMicro').textContent = 'No question data loaded';
      $('btnPlay').disabled = true;
      show('home');
      return;
    }
    renderHome();

    $('btnPlay').addEventListener('click', startOrResume);
    $('btnLock').addEventListener('click', lock);
    $('btnHitNext').addEventListener('click', advance);
    $('btnMissNext').addEventListener('click', advance);
    $('btnCopy').addEventListener('click', copyResult);
    $('btnHome').addEventListener('click', renderHome);

    document.addEventListener('keydown', onKey);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
