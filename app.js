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

  /* ---------- chrome ---------- */
  var BG = {
    home: ['bg-surface.webp', 'tint--top'],
    q: ['bg-deep.webp', 'tint--deep'],
    hit: ['bg-deep.webp', 'tint--deep'],
    hitGold: ['bg-core.webp', 'tint--gold'],
    miss: ['bg-deep.webp', 'tint--deep'],
    r: ['bg-core.webp', 'tint--deep']
  };
  function paint(kind) {
    var b = BG[kind] || BG.home;
    $('bg').style.backgroundImage = 'url("' + b[0] + '")';
    $('tint').className = 'tint ' + b[1];
  }
  var SCREENS = { home: 'scr-home', q: 'scr-q', hit: 'scr-hit', miss: 'scr-miss', r: 'scr-r' };
  function show(name, kind) {
    Object.keys(SCREENS).forEach(function (k) { $(SCREENS[k]).classList.remove('on'); });
    var el = $(SCREENS[name]);
    void el.offsetWidth;            // restart the entry animation
    el.classList.add('on');
    paint(kind || name);
    if (name === 'q' || name === 'r') el.querySelector('.inner').scrollTop = 0;
  }
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, 1700);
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
  }
  function renderQuestion() {
    var q = SET.questions[idx];
    var layer = LAYERS[idx];
    $('qLayer').textContent = 'L' + (idx + 1) + ' · ' + layer.name.toUpperCase();
    $('qLayer').style.setProperty('--lc', layer.c);
    $('qCat').textContent = q.cat;
    var r = RARITY[q.rarity] || RARITY.surface;
    $('qRarity').textContent = r.label;
    $('qRarity').style.color = r.c;
    $('qText').textContent = q.q;

    var plates = $('plates');
    plates.innerHTML = '';
    q.a.forEach(function (text, i) {
      var b = document.createElement('button');
      b.className = 'plate';
      b.type = 'button';
      b.innerHTML = '<span class="k">' + 'ABCD'[i] + '</span><span class="t"></span>';
      b.querySelector('.t').textContent = text;
      b.addEventListener('click', function () { select(i); });
      plates.appendChild(b);
    });
    sel = -1;
    $('btnLock').disabled = true;
    paintRail();
    show('q');
  }
  function select(i) {
    sel = i;
    var plates = $('plates').children;
    for (var k = 0; k < plates.length; k++) plates[k].classList.toggle('plate--on', k === i);
    $('btnLock').disabled = false;
  }

  /* ---------- answers ---------- */
  function lock() {
    if (sel < 0 || idx >= 7) return;
    var q = SET.questions[idx];
    var right = sel === q.correct;
    play.picks[idx] = sel;
    play.correct[idx] = right;
    var st = load();
    st.plays = st.plays || {};
    st.plays[T] = play;
    save(st);
    if (right) showHit(q); else showMiss(q);
  }

  function showHit(q) {
    var r = RARITY[q.rarity] || RARITY.surface;
    var gold = q.rarity === 'zeroday';
    $('hitMedal').src = r.medal + '.webp';
    $('hitKicker').textContent = gold ? 'Rarest pull' : 'Answer accepted';
    $('hitTitle').textContent = r.label.toUpperCase();
    $('hitTitle').style.setProperty('--rc', r.c);
    $('hitTitle').style.setProperty('--hi', r.hi);
    $('hitTitle').style.setProperty('--lo', r.lo);
    $('hitSub').textContent = r.sub;
    $('hitSub').style.color = gold ? '#D9C9A2' : '#BFD2EA';

    var ladder = $('hitLadder');
    ladder.innerHTML = '';
    RARITY_ORDER.forEach(function (key, i) {
      if (i) {
        var s = document.createElement('span'); s.className = 'sep'; s.textContent = '›'; ladder.appendChild(s);
      }
      var el = document.createElement(i === RARITY_ORDER.indexOf(q.rarity) ? 'b' : 'span');
      el.textContent = RARITY[key].label;
      if (el.tagName === 'B') el.style.setProperty('--rc', r.c);
      ladder.appendChild(el);
    });

    var last = idx === 6;
    $('btnHitNext').textContent = last ? 'See result' : 'Continue';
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
  }

  function advance() {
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
    $('rTitle').textContent = depth > 0 ? layer.name.toUpperCase() : 'SURFACE';
    $('rTitle').style.setProperty('--rc', layer.c);
    $('rLine').textContent = depth + ' of 7 correct · ' + depth + (depth === 1 ? ' layer down' : ' layers down');

    var tiles = $('rTiles');
    tiles.innerHTML = '';
    for (var i = 0; i < 7; i++) {
      var d = document.createElement('div');
      if (play.correct[i]) {
        var r = RARITY[SET.questions[i].rarity] || RARITY.surface;
        d.className = 'tile';
        d.innerHTML = '<img src="' + r.medal + '.webp" alt="' + r.label + '" width="44" height="44">';
      } else {
        d.className = 'tile miss';
        d.textContent = '×';
      }
      tiles.appendChild(d);
    }
    $('rShare').textContent = shareText();
    $('rMascot').src = depth >= 4 ? 'mascot-hype.webp' : 'mascot-base.webp';
    $('rNext').textContent = 'Next set tomorrow · 7 new questions';
    show('r');
  }

  /* ---------- actions ---------- */
  function startOrResume() {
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
      b.classList.add('copied');
      toast('Result copied');
      setTimeout(function () { b.textContent = 'Copy result'; b.classList.remove('copied'); }, 1800);
    } else {
      toast('Copy failed · select the text');
    }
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

    document.addEventListener('keydown', function (e) {
      if (!$('scr-q').classList.contains('on')) {
        if ((e.key === 'Enter' || e.key === ' ') && $('scr-hit').classList.contains('on')) { e.preventDefault(); advance(); }
        if ((e.key === 'Enter' || e.key === ' ') && $('scr-miss').classList.contains('on')) { e.preventDefault(); advance(); }
        return;
      }
      if (e.key >= '1' && e.key <= '4') { select(Number(e.key) - 1); }
      else if (e.key === 'Enter' && sel >= 0) { lock(); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
