/* ONEUL — app.js
   One Korean line a day. No build step, no dependencies, no tracking.
   Everything the learner writes stays in this browser's localStorage. */

(function () {
  'use strict';

  /* ---------- diagnostics (used by the build check, harmless otherwise) ---------- */
  window.__oneulErrors = window.__oneulErrors || [];
  window.addEventListener('error', function (e) {
    window.__oneulErrors.push('error: ' + (e && e.message ? e.message : e));
  });
  window.addEventListener('unhandledrejection', function (e) {
    window.__oneulErrors.push('promise: ' + (e && e.reason ? e.reason : e));
  });

  var KST = 'Asia/Seoul';
  var STORE_KEY = 'oneul.v1';
  var TOTAL_PAGES = 365;
  var LEVEL_ORDER = ['elementary', 'beginner', 'intermediate'];

  /* ---------- small helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- dates, always in Seoul ---------- */
  var dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: KST, year: 'numeric', month: '2-digit', day: '2-digit' });
  var clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: KST, hour: '2-digit', minute: '2-digit', hour12: false });

  function kstToday() { return dayFmt.format(new Date()); }
  function kstClock() { return clockFmt.format(new Date()); }
  function toUTC(dateStr) {
    var p = String(dateStr).split('-');
    return new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
  }
  function addDays(dateStr, n) {
    var t = toUTC(dateStr);
    t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
  }
  function diffDays(a, b) { return Math.round((toUTC(b) - toUTC(a)) / 86400000); }
  function longDate(dateStr) {
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(toUTC(dateStr));
  }
  function shortDate(dateStr) {
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(toUTC(dateStr));
  }

  /* ---------- storage ---------- */
  function blankStore() { return { v: 1, entries: {}, prefs: { level: 'elementary' } }; }

  function loadStore() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return blankStore();
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return blankStore();
      s.entries = s.entries && typeof s.entries === 'object' ? s.entries : {};
      s.prefs = s.prefs && typeof s.prefs === 'object' ? s.prefs : { level: 'elementary' };
      return s;
    } catch (e) {
      window.__oneulErrors.push('storage-read: ' + e.message);
      return blankStore();
    }
  }

  function saveStore(s) {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(s));
      return true;
    } catch (e) {
      window.__oneulErrors.push('storage-write: ' + e.message);
      return false;
    }
  }

  function myPages(s) {
    return Object.keys(s.entries).filter(function (d) {
      var e = s.entries[d];
      return e && typeof e.line === 'string' && e.line.trim().length > 0;
    }).sort();
  }

  function streakCount(s, today) {
    var d = today;
    if (!s.entries[d] || !s.entries[d].done) d = addDays(d, -1);
    var n = 0;
    while (s.entries[d] && s.entries[d].done) { n++; d = addDays(d, -1); }
    return n;
  }

  /* ---------- speech ---------- */
  var speechSupported = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  var voices = [];
  var koreanVoice = null;
  var rate = 0.9;

  function pickVoice() {
    if (!speechSupported) return;
    voices = window.speechSynthesis.getVoices() || [];
    koreanVoice = voices.filter(function (v) { return /^ko([-_]|$)/i.test(v.lang || ''); })[0] || null;
  }

  function speak(text, opts) {
    opts = opts || {};
    if (!speechSupported) { if (opts.onend) opts.onend(); return false; }
    try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    var u = new window.SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR';
    u.rate = opts.rate || rate;
    u.pitch = 1;
    if (koreanVoice) u.voice = koreanVoice;
    u.onstart = function () { if (opts.onstart) opts.onstart(); };
    u.onend = function () { if (opts.onend) opts.onend(); };
    u.onerror = function () { if (opts.onend) opts.onend(); };
    window.speechSynthesis.speak(u);
    return true;
  }

  /* ---------- recordings (mp3), with the device voice kept only as a fallback ----------
     Every day and level has a recorded line: audio/day-<n>-<lvl>.mp3, plus -dict.mp3 for
     Step 2 when the dictation text is shorter than the line on the page. One <audio>
     element is reused, so a new press always replaces the one playing. */
  var LEVEL_ABBR = { elementary: 'elem', beginner: 'beg', intermediate: 'int' };
  var audioBase = (document.body && document.body.getAttribute('data-audio-base')) || 'audio/';
  var clip = null;
  var clipToken = 0;

  // A day carries its own clip prefix: day-3-elem.mp3 for the starter week,
  // cafe-3-elem.mp3 for the café track, plus -other.mp3 for what the other person says.
  function audioPrefixFor(day) {
    return (day && day.audioPrefix) ? day.audioPrefix : ('day-' + (day && day.day));
  }

  // One place that knows what a day belongs to, for pages and for cards.
  function dayTrack(d) {
    return {
      slug: (d && d.trackSlug) || 'daily',
      name: (d && d.track) || 'Daily Essentials',
      emoji: (d && d.trackEmoji) || '•',
      slot: (d && d.slot) || (d && d.day) || 1,
      slotName: (d && d.slotName) || ''
    };
  }

  function lettersOnly(s) {
    return String(s || '').normalize('NFC').replace(/[^0-9A-Za-z\uAC00-\uD7A3]/g, '');
  }

  function clipUrls(prefix, levelKey, wantDict, dictText, koText) {
    var base = audioBase + prefix + '-' + (LEVEL_ABBR[levelKey] || 'line');
    var urls = [];
    if (wantDict && lettersOnly(dictText) && lettersOnly(dictText) !== lettersOnly(koText)) {
      urls.push(base + '-dict.mp3');
    }
    urls.push(base + '.mp3');
    return urls;
  }

  function stopRecording() {
    clipToken++;
    if (!clip) return;
    try { clip.pause(); } catch (e) { /* ignore */ }
    try { clip.removeAttribute('src'); clip.load(); } catch (e) { /* ignore */ }
  }

  function playRecording(urls, opts) {
    opts = opts || {};
    var token = ++clipToken;
    if (!clip) { clip = new window.Audio(); clip.preload = 'auto'; window.__oneulClip = clip; }
    var a = clip;
    var i = 0;

    function detach() { a.onerror = null; a.onplaying = null; a.onended = null; }

    function attempt() {
      if (token !== clipToken) return;
      if (i >= urls.length) {
        detach();
        if (opts.onfail) opts.onfail('unavailable');
        else if (opts.onend) opts.onend();
        return;
      }
      var url = urls[i++];
      var settled = false;
      var r = opts.rate || 1;
      detach();
      a.onerror = function () { if (!settled) { settled = true; attempt(); } };
      a.loop = !!opts.loop;
      if ('preservesPitch' in a) a.preservesPitch = true;
      a.onplaying = function () {
        if (token !== clipToken) return;
        // A new source resets playbackRate to defaultPlaybackRate in some browsers,
        // so the chosen speed is put back the moment the first sound plays.
        if (Math.abs((a.playbackRate || 1) - r) > 0.001) { try { a.playbackRate = r; } catch (e) { /* ignore */ } }
        if (opts.onstart) opts.onstart(url);
      };
      a.onended = function () {
        if (token !== clipToken) return;
        if (opts.onend) opts.onend(url);
      };
      a.src = url;
      try { a.defaultPlaybackRate = r; a.playbackRate = r; } catch (e) { /* ignore */ }
      var p = a.play();
      if (p && typeof p.catch === 'function') {
        // A 404 rejects the play promise before the error event lands; move on once only.
        p.catch(function () { if (!settled) { settled = true; attempt(); } });
      }
    }

    attempt();
  }

  /* ---------- dictation engine ---------- */
  function onlyLetters(s) {
    return String(s || '').normalize('NFC').replace(/[^0-9A-Za-z\uAC00-\uD7A3\u3131-\u318E]/g, '');
  }

  function scoreAnswer(answer, typed) {
    var a = Array.from(onlyLetters(answer));
    var b = Array.from(onlyLetters(typed));
    var marks = [];
    var correct = 0;
    for (var i = 0; i < a.length; i++) {
      if (b[i] === undefined) { marks.push('empty'); }
      else if (b[i] === a[i]) { marks.push('ok'); correct++; }
      else { marks.push('bad'); }
    }
    var extra = b.length > a.length;
    var pct = a.length ? Math.round((correct / a.length) * 100) : 0;
    if (extra) pct = Math.max(0, pct - Math.min(20, (b.length - a.length) * 5));
    return { marks: marks, correct: correct, total: a.length, typed: b.length, extra: extra, pct: pct };
  }

  /* ---------- the second door: romanization ----------
     Most people who watch a Korean short do not have a Korean keyboard on the
     phone, and adding one is three settings deep. So the same dictation accepts
     the sound written in letters: "aiseu amerikano han jan juseyo" counts. The
     typed letters are matched against the best-matching stretch of the line's own
     romanization (a day's dictation text is sometimes only part of the line), and
     a near miss still lands — the point is that they heard it. */
  function romanLetters(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '');
  }

  function editDistance(a, b) {
    var m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(
          prev[j] + 1,
          cur[j - 1] + 1,
          prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)
        );
      }
      prev = cur;
    }
    return prev[n];
  }

  function romanScore(roman, typed, dictText) {
    var R = romanLetters(roman);
    var T = romanLetters(typed);
    if (!R.length || !T.length) return { pct: 0, roman: true };
    // About one and a half latin letters per Korean syllable: typing one word of a
    // six-word line should not read as a perfect answer, so coverage caps the match.
    var expected = Math.max(4, onlyLetters(dictText).length * 1.5);
    var coverage = Math.min(1, T.length / expected);
    var best = 0;
    var lo = Math.max(1, Math.floor(T.length * 0.6));
    var hi = Math.min(R.length, Math.ceil(T.length * 1.4));
    if (hi < lo) {
      best = 1 - editDistance(T, R) / Math.max(T.length, R.length);
    } else {
      for (var len = lo; len <= hi; len++) {
        for (var i = 0; i + len <= R.length; i++) {
          var d = editDistance(T, R.slice(i, i + len));
          var pct = 1 - d / Math.max(T.length, len);
          if (pct > best) best = pct;
        }
      }
    }
    return { pct: Math.max(0, Math.round(best * coverage * 100)), roman: true };
  }

  /* Letters but no Hangul means the learner is typing the sound, not the spelling. */
  function typingRoman(text) {
    var s = String(text || '');
    return /[A-Za-z]/.test(s) && !/[\uAC00-\uD7A3]/.test(s);
  }

  /* =====================================================================
     Shared chrome: streak pill, gauges, nav state
     ===================================================================== */
  function renderChrome() {
    var s = loadStore();
    var today = kstToday();
    var streak = streakCount(s, today);
    var pages = myPages(s).length;

    $$('[data-streak]').forEach(function (node) {
      node.textContent = String(streak);
    });
    var pill = $('#streakPill');
    if (pill) {
      if (streak > 0) {
        pill.hidden = false;
        pill.textContent = '🔥 ' + streak + '-day streak';
      } else {
        pill.hidden = true;
      }
    }
    $$('[data-pages]').forEach(function (node) { node.textContent = String(pages); });
    $$('[data-gauge]').forEach(function (node) {
      node.style.width = (pages === 0 ? 0 : Math.max(3, (pages / TOTAL_PAGES) * 100)) + '%';
    });
    $$('[data-pages-left]').forEach(function (node) {
      node.textContent = String(Math.max(0, TOTAL_PAGES - pages));
    });
    return { store: s, streak: streak, pages: pages, today: today };
  }

  /* =====================================================================
     Page: today
     ===================================================================== */
  function initToday() {
    var host = $('#lesson');
    if (!host) return;

    var state = { day: null, levels: [], level: null, index: [], displayDate: null, mode: 'type', chips: [], built: [] };

    var els = {
      kicker: $('#kicker'),
      clock: $('#seoulClock'),
      headline: $('#headline'),
      roman: $('#romanization'),
      translation: $('#translation'),
      tabs: $('#levelTabs'),
      playHero: $('#playHero'),
      speedHero: $('#speedHero'),
      step1Play: $('#step1Play'),
      step1Text: $('#step1Text'),
      step1Speed: $('#step1Speed'),
      step1Note: $('#step1Note'),
      loop: $('#loopListen'),
      dictPlay: $('#dictPlay'),
      dictGhost: $('#dictGhost'),
      dictInput: $('#dictInput'),
      dictScore: $('#dictScore'),
      dictHintText: $('#dictHintText'),
      dictResult: $('#dictResult'),
      dictCheck: $('#dictCheck'),
      dictHint: $('#dictHint'),
      dictSpacing: $('#dictSpacing'),
      dictAgain: $('#dictAgain'),
      typePad: $('#typePad'),
      chipsPad: $('#chipsPad'),
      chipsPool: $('#chipsPool'),
      chipsBuild: $('#chipsBuild'),
      chipsCheck: $('#chipsCheck'),
      chipsClear: $('#chipsClear'),
      writePrompt: $('#writePrompt'),
      writePromptKo: $('#writePromptKo'),
      writeHint: $('#writeHint'),
      writeExample: $('#writeExample'),
      writeInput: $('#writeInput'),
      writeCount: $('#writeCount'),
      writeSave: $('#writeSave'),
      writeDraft: $('#writeDraft'),
      writeSaved: $('#writeSaved'),
      soundTitle: $('#soundTitle'),
      soundRule: $('#soundRule'),
      soundBody: $('#soundBody'),
      soundExamples: $('#soundExamples'),
      trySaying: $('#trySaying'),
      grammarPoint: $('#grammarPoint'),
      grammarBody: $('#grammarBody'),
      grammarCaution: $('#grammarCaution'),
      grammarExamples: $('#grammarExamples'),
      vocabList: $('#vocabList'),
      cultureTitle: $('#cultureTitle'),
      cultureBody: $('#cultureBody'),
      quizList: $('#quizList'),
      examplesList: $('#examplesList'),
      notice: $('#dayNotice'),
      dateLine: $('#dateLine'),
      trackLine: $('#trackLine'),
      weekDots: $('#weekDots'),
      weekLabel: $('#weekLabel'),
      saidPanel: $('#saidPanel'),
      saidPlay: $('#saidPlay'),
      saidKo: $('#saidKo'),
      saidRom: $('#saidRom'),
      saidEn: $('#saidEn'),
      saidNote: $('#saidNote'),
      saidReply: $('#saidReply'),
      saidReplyEn: $('#saidReplyEn'),
      missionWrap: $('#missionWrap'),
      missionLabel: $('#missionLabel'),
      missionTitle: $('#missionTitle'),
      missionSub: $('#missionSub'),
      missionSteps: $('#missionSteps'),
      missionFallback: $('#missionFallback'),
      trackTabsHome: $('#trackTabsHome'),
      trackCards: $('#trackCards')
    };

    /* --- load content index and today's lesson --- */
    function loadIndex() {
      return fetch('content/index.json', { cache: 'no-cache' })
        .then(function (r) {
          if (!r.ok) throw new Error('index ' + r.status);
          return r.json();
        })
        .catch(function (e) {
          window.__oneulErrors.push('content-index: ' + e.message);
          return [];
        });
    }

    function loadDay(date) {
      return fetch('content/' + date + '.json', { cache: 'no-cache' })
        .then(function (r) {
          if (!r.ok) throw new Error('day ' + r.status);
          return r.json();
        });
    }

    function chooseDate(index) {
      var dates = index.map(function (d) { return d.date; }).sort();
      var today = kstToday();
      if (!dates.length) return { date: null, reason: 'empty', dates: dates };
      var asked = null;
      try { asked = new URLSearchParams(window.location.search).get('date'); } catch (e) { asked = null; }
      if (asked && dates.indexOf(asked) >= 0) {
        return { date: asked, reason: asked > today ? 'manual-future' : 'manual', dates: dates };
      }
      if (dates.indexOf(today) >= 0) return { date: today, reason: 'today', dates: dates };
      if (today < dates[0]) return { date: dates[0], reason: 'preview', dates: dates };
      var past = dates.filter(function (d) { return d <= today; });
      return { date: past[past.length - 1], reason: 'stale', dates: dates };
    }

    /* --- rendering --- */
    function renderTabs() {
      if (!els.tabs) return;
      els.tabs.innerHTML = state.levels.map(function (l) {
        return '<button class="level-tab" role="tab" data-level="' + esc(l.key) + '" aria-selected="' +
          (l.key === state.level ? 'true' : 'false') + '">' + esc(l.label) +
          ' <span class="tag">' + esc(l.tag) + '</span></button>';
      }).join('');
      $$('.level-tab', els.tabs).forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.level = btn.getAttribute('data-level');
          var s = loadStore();
          s.prefs.level = state.level;
          saveStore(s);
          renderLesson();
        });
      });
    }

    function currentLevel() {
      var key = state.level;
      return state.levels.filter(function (l) { return l.key === key; })[0] || state.levels[0];
    }

    function renderLesson() {
      var day = state.day;
      var lvl = currentLevel();
      if (!day || !lvl) return;

      renderTabs();

      if (els.headline) els.headline.textContent = lvl.ko;
      if (els.roman) els.roman.textContent = lvl.romanization || '';
      if (els.translation) els.translation.textContent = lvl.en || '';

      if (els.step1Text) els.step1Text.textContent = lvl.ko;
      if (els.kicker) {
        els.kicker.innerHTML = 'Day ' + esc(day.day) + ' <span class="sep">·</span> ' + esc(longDate(day.date)) +
          ' <span class="kicker-theme"><span class="sep">·</span> ' + esc(day.theme) + '</span>';
      }
      if (els.dateLine) els.dateLine.textContent = longDate(day.date);

      resetDictation();
      resetWriting();

      // study column: constant per day
      renderStudy();
      renderTrackLine();
      renderWeek();
      renderSaid();
      renderMission();
      renderTrackCards();
    }

    /* --- the week this day belongs to --- */
    function trackDays(slug) {
      return state.index.filter(function (d) { return dayTrack(d).slug === slug; })
        .slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    }

    function renderTrackLine() {
      if (!els.trackLine || !state.day) return;
      var t = dayTrack(state.day);
      var total = trackDays(t.slug).length || 7;
      els.trackLine.hidden = false;
      els.trackLine.innerHTML =
        '<span class="track-pill">' + esc(t.emoji + ' ' + t.name) + '</span>' +
        '<span class="track-slot">Day ' + esc(t.slot) + ' of ' + esc(total) +
        (t.slotName ? ' · ' + esc(t.slotName) : '') + '</span>';
    }

    function renderWeek() {
      var t = dayTrack(state.day);
      var s = loadStore();
      var days = trackDays(t.slug);
      if (els.weekDots) {
        els.weekDots.innerHTML = days.map(function (d) {
          var e = s.entries[d.date];
          var cls = 'dot' + (e && e.done ? ' done' : '') + (d.date === state.day.date ? ' now' : '');
          return '<span class="' + cls + '"></span>';
        }).join('');
      }
      if (els.weekLabel) {
        var done = days.filter(function (d) { var e = s.entries[d.date]; return e && e.done; }).length;
        els.weekLabel.textContent = t.emoji + ' ' + t.name + ' — ' + done + ' of ' + days.length + ' days done';
      }
    }

    /* --- what the other person says, and what you say back --- */
    function renderSaid() {
      if (!els.saidPanel) return;
      var other = state.day && state.day.otherPerson;
      if (!other) { els.saidPanel.hidden = true; return; }
      els.saidPanel.hidden = false;
      if (els.saidKo) els.saidKo.textContent = other.ko || '';
      if (els.saidRom) els.saidRom.textContent = other.romanization || '';
      if (els.saidEn) els.saidEn.textContent = other.en || '';
      if (els.saidNote) els.saidNote.textContent = other.note || '';
      if (els.saidReply) els.saidReply.textContent = other.reply || '';
      if (els.saidReplyEn) els.saidReplyEn.textContent = other.replyEn || '';
      if (els.saidPlay) els.saidPlay.hidden = false;
    }

    /* --- day 7: the mission, the same block the lesson page carries --- */
    function renderMission() {
      if (!els.missionWrap) return;
      var m = state.day && state.day.mission;
      if (!m) { els.missionWrap.hidden = true; return; }
      els.missionWrap.hidden = false;
      if (els.missionTitle) els.missionTitle.textContent = m.title || '';
      if (els.missionSub) els.missionSub.textContent = m.en || '';
      if (els.missionSteps) {
        els.missionSteps.innerHTML = (m.steps || []).map(function (s) {
          return '<li>' + esc(s) + '</li>';
        }).join('');
      }
      if (els.missionFallback) els.missionFallback.textContent = m.fallback || '';
    }

    function playFile(url, target, text) {
      if (play.active && play.target === target) { stopPlay(); return; }
      stopPlay();
      play.target = target;
      play.active = true;
      markPlaying(true, target);
      playRecording([url], {
        rate: 1,
        onend: function () { play.active = false; markPlaying(false, target); },
        onfail: function () {
          if (speechSupported) {
            speak(text, {
              rate: 1,
              onstart: function () { markPlaying(true, target); },
              onend: function () { play.active = false; markPlaying(false, target); }
            });
          } else {
            play.active = false;
            markPlaying(false, target);
            audioNote('That clip would not load. Check your connection and press play again.');
          }
        }
      });
    }

    if (els.saidPlay) {
      els.saidPlay.addEventListener('click', function () {
        var other = state.day && state.day.otherPerson;
        if (!other) return;
        playFile(audioBase + audioPrefixFor(state.day) + '-other.mp3', els.saidPlay, other.ko);
      });
    }

    /* --- the situation picker under the lesson --- */
    function renderTrackCards() {
      var tabs = els.trackTabsHome;
      var cards = els.trackCards;
      if (!tabs || !cards) return;

      var order = ['cafe', 'daily', 'convenience', 'restaurant', 'transit', 'shopping'];
      var groups = {};
      state.index.forEach(function (d) {
        var t = dayTrack(d);
        if (!groups[t.slug]) groups[t.slug] = { slug: t.slug, name: t.name, emoji: t.emoji, days: [] };
        groups[t.slug].days.push(d);
      });
      var slugs = order.filter(function (s) { return groups[s]; })
        .concat(Object.keys(groups).filter(function (s) { return order.indexOf(s) < 0; }));
      if (!slugs.length) return;

      var s = loadStore();
      var today = kstToday();

      function paint(slug) {
        tabs.innerHTML = slugs.map(function (k) {
          return '<button class="track-tab" role="tab" data-track-tab="' + esc(k) + '" aria-selected="' +
            (k === slug ? 'true' : 'false') + '">' + esc(groups[k].emoji + ' ' + groups[k].name) + '</button>';
        }).join('');
        $$('.track-tab', tabs).forEach(function (b) {
          b.addEventListener('click', function () { paint(b.getAttribute('data-track-tab')); });
        });

        var days = groups[slug].days.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
        cards.innerHTML = days.map(function (d) {
          var t = dayTrack(d);
          var e = s.entries[d.date];
          return '<a class="day-card" href="index.html?date=' + esc(d.date) + '">' +
            '<div class="d">Day ' + esc(t.slot) + (d.date === today ? ' · today' : '') +
            (e && e.done ? ' · ✓' : '') + '</div>' +
            '<div class="t" lang="ko">' + esc(d.title) + '</div>' +
            '<div class="m">' + esc(shortDate(d.date)) + ' · ' + esc(d.theme) + '</div>' +
            (d.otherKo ? '<div class="said-mini">💬 ' + esc(d.otherKo) + '</div>' : '') +
            '</a>';
        }).join('');
      }

      var current = state.day ? dayTrack(state.day).slug : slugs[0];
      paint(slugs.indexOf(current) >= 0 ? current : slugs[0]);
    }

    function renderStudy() {
      var d = state.day;
      if (!d) return;
      if (els.soundTitle) els.soundTitle.textContent = d.soundRule.title;
      if (els.soundRule) els.soundRule.textContent = d.soundRule.rule;
      if (els.soundBody) els.soundBody.textContent = d.soundRule.body;
      if (els.soundExamples) {
        els.soundExamples.innerHTML = d.soundRule.examples.map(function (x) {
          return '<li><span class="ko">' + esc(x.ko) + '</span><span class="say">' + esc(x.say) +
            '</span><span class="en">' + esc(x.en) + '</span></li>';
        }).join('');
      }
      if (els.trySaying) els.trySaying.textContent = '🎧 ' + d.soundRule.trySaying;

      if (els.grammarPoint) els.grammarPoint.textContent = d.grammar.point;
      if (els.grammarBody) els.grammarBody.textContent = d.grammar.body;
      if (els.grammarCaution) {
        els.grammarCaution.textContent = 'Caution — ' + d.grammar.caution;
        els.grammarCaution.hidden = !d.grammar.caution;
      }
      if (els.grammarExamples) {
        els.grammarExamples.innerHTML = d.grammar.examples.map(function (x) {
          return '<li><span class="ko">' + esc(x.ko) + '</span><span class="en">' + esc(x.en) + '</span></li>';
        }).join('');
      }
      if (els.vocabList) {
        els.vocabList.innerHTML = d.vocab.map(function (v) {
          return '<div><span class="ko">' + esc(v.ko) + '</span><span class="rom">' + esc(v.romanization) +
            '</span><div class="en">' + esc(v.en) + '</div>' +
            (v.note ? '<div class="note">' + esc(v.note) + '</div>' : '') + '</div>';
        }).join('');
      }
      if (els.cultureTitle) els.cultureTitle.textContent = d.culture.title;
      if (els.cultureBody) els.cultureBody.textContent = d.culture.body;
      if (els.examplesList) {
        els.examplesList.innerHTML = d.examples.map(function (x) {
          return '<li><span class="ko">' + esc(x.ko) + '</span><span class="en">' + esc(x.en) + '</span></li>';
        }).join('');
      }
      renderQuiz();
    }

    function renderQuiz() {
      if (!els.quizList) return;
      els.quizList.innerHTML = state.day.quiz.map(function (q, qi) {
        return '<div class="quiz-item" data-q="' + qi + '">' +
          '<div class="quiz-q">' + (qi + 1) + '. ' + esc(q.q) + '</div>' +
          '<div class="quiz-opts">' + q.options.map(function (o, oi) {
            return '<button class="quiz-opt" data-opt="' + oi + '">' + esc(o) + '</button>';
          }).join('') + '</div>' +
          '<div class="quiz-explain">' + esc(q.explain) + '</div>' +
          '</div>';
      }).join('');

      $$('.quiz-item', els.quizList).forEach(function (item) {
        var qi = Number(item.getAttribute('data-q'));
        var q = state.day.quiz[qi];
        $$('.quiz-opt', item).forEach(function (btn) {
          btn.addEventListener('click', function () {
            $$('.quiz-opt', item).forEach(function (b) {
              b.classList.remove('correct', 'wrong');
            });
            var oi = Number(btn.getAttribute('data-opt'));
            var ex = $('.quiz-explain', item);
            if (oi === q.answer) {
              btn.classList.add('correct');
              if (ex) { ex.textContent = q.explain; ex.classList.add('show'); }
            } else {
              btn.classList.add('wrong');
              if (ex) { ex.classList.remove('show'); }
            }
          });
        });
      });
    }

    /* --- step 1: listen --- */
    function bindSpeedGroup(group, onPick) {
      if (!group) return;
      $$('button', group).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var r = Number(btn.getAttribute('data-rate'));
          rate = r;
          $$('button', group).forEach(function (b) {
            if (b.parentNode === group) b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
          });
          $$('.speed').forEach(function (g) {
            if (g === group) return;
            $$('button', g).forEach(function (b) {
              b.setAttribute('aria-pressed', Number(b.getAttribute('data-rate')) === r ? 'true' : 'false');
            });
          });
          if (clip && !clip.paused) { try { clip.playbackRate = r; } catch (e) { /* ignore */ } }
          if (onPick) onPick(r);
        });
      });
    }

    var play = { target: null, variant: '', active: false, loop: false };

    function markPlaying(on, target) {
      [els.playHero, els.step1Play, target].forEach(function (b) {
        if (!b) return;
        b.classList.toggle('playing', !!on);
      });
    }

    function audioNote(text) {
      if (!els.step1Note) return;
      if (text) { els.step1Note.hidden = false; els.step1Note.textContent = text; }
      else els.step1Note.hidden = true;
    }

    function stopPlay() {
      var t = play.target;
      stopRecording();
      if (speechSupported) { try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
      play.active = false;
      play.target = null;
      markPlaying(false, t);
    }

    function playCurrent(opts) {
      opts = opts || {};
      var lvl = currentLevel();
      if (!lvl || !state.day) return;
      var target = opts.target || els.playHero;
      var variant = opts.variant || 'listen';

      // A second press on the button that is playing stops it — this is how
      // "Loop until I stop it" ends.
      if (play.active && play.target === target && play.variant === variant) { stopPlay(); return; }
      stopPlay();

      var loop = !!(els.loop && els.loop.checked && opts.loop);
      var text = variant === 'dict' ? (lvl.dict || lvl.ko) : lvl.ko;
      var urls = clipUrls(audioPrefixFor(state.day), lvl.key, variant === 'dict', lvl.dict, lvl.ko);

      play.target = target;
      play.variant = variant;
      play.loop = loop;
      audioNote(null);

      function deviceVoice() {
        if (!speechSupported) {
          play.active = false;
          markPlaying(false, target);
          audioNote('The recording would not load and this browser cannot read Korean aloud. Try Chrome, Edge, or Safari — or check your connection and press play again.');
          return;
        }
        audioNote('The recording did not load, so your device\'s Korean voice is reading it. Press play again when you are back online for the real recording.');
        speak(text, {
          rate: opts.rate || rate,
          onstart: function () { markPlaying(true, target); },
          onend: function () {
            play.active = false;
            markPlaying(false, target);
            if (loop && play.target === target) {
              setTimeout(function () { if (play.target === target) playCurrent({ target: target, loop: true, variant: variant }); }, 600);
            }
          }
        });
      }

      playRecording(urls, {
        rate: opts.rate || rate,
        loop: loop,
        onstart: function () {
          play.active = true;
          markPlaying(true, target);
        },
        onend: function () {
          play.active = false;
          markPlaying(false, target);
        },
        onfail: deviceVoice
      });
    }

    if (els.playHero) els.playHero.addEventListener('click', function () { playCurrent({ target: els.playHero }); });
    if (els.step1Play) els.step1Play.addEventListener('click', function () { playCurrent({ target: els.step1Play, loop: true }); });
    if (els.dictPlay) els.dictPlay.addEventListener('click', function () { playCurrent({ target: els.dictPlay, variant: 'dict' }); });

    if (els.loop) {
      els.loop.addEventListener('change', function () {
        var on = !!els.loop.checked;
        // The box applies to whatever is playing right now; unchecking lets the
        // pass that is already running end instead of cutting it off.
        play.loop = on && (play.active || play.loop);
        if (clip) { try { clip.loop = !!play.loop; } catch (e) { /* ignore */ } }
      });
    }

    bindSpeedGroup(els.speedHero);
    bindSpeedGroup(els.step1Speed);

    /* --- step 2: dictation --- */
    function dictAnswer() {
      var lvl = currentLevel();
      return lvl ? (lvl.dict || lvl.ko) : '';
    }

    function dictRoman() {
      var lvl = currentLevel();
      return lvl ? (lvl.romanization || '') : '';
    }

    function buildGhost() {
      if (!els.dictGhost) return;
      var answer = dictAnswer();
      var html = '';
      var idx = 0;
      Array.from(answer).forEach(function (ch) {
        if (ch === ' ') { html += '<span class="slot space">&nbsp;</span>'; return; }
        html += '<span class="slot" data-i="' + idx + '"></span>';
        idx++;
      });
      els.dictGhost.innerHTML = html;
    }

    function paintGhost() {
      if (!els.dictGhost || !els.dictInput) return;
      var answer = dictAnswer();
      var raw = els.dictInput ? els.dictInput.value : '';
      var roman = typingRoman(raw);
      var res = roman ? romanScore(dictRoman(), raw, answer) : scoreAnswer(answer, raw);
      var typed = roman ? [] : Array.from(onlyLetters(raw));
      var i = 0;
      $$('.slot', els.dictGhost).forEach(function (slot) {
        if (slot.classList.contains('space')) return;
        var ch = typed[i];
        slot.className = 'slot';
        if (!ch) { slot.textContent = ''; }
        else {
          slot.textContent = ch;
          slot.classList.add(res.marks[i] === 'ok' ? 'ok' : (res.marks[i] === 'bad' ? 'bad' : 'bad'));
        }
        i++;
      });
      if (els.dictScore) {
        if (!String(raw).trim()) {
          els.dictScore.innerHTML = '<span class="muted">Type what you hear — Korean, or the sound in letters (aiseu amerikano).</span>';
        } else if (roman) {
          els.dictScore.innerHTML = '<strong>' + res.pct + '%</strong> romanization match · the same line, spelled in letters';
        } else {
          els.dictScore.innerHTML = '<strong>' + res.pct + '%</strong> syllable match · ' + res.correct + '/' + res.total;
        }
      }
      return res;
    }

    function resetDictation() {
      if (!els.dictInput) return;
      els.dictInput.value = '';
      if (els.dictResult) { els.dictResult.hidden = true; els.dictResult.textContent = ''; }
      if (els.dictHintText) els.dictHintText.textContent = '';
      buildGhost();
      paintGhost();
      buildChips();
      setMode('type');
    }

    function setMode(mode) {
      state.mode = mode;
      $$('[data-mode]').forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-mode') === mode ? 'true' : 'false');
      });
      if (els.typePad) els.typePad.hidden = mode !== 'type';
      if (els.chipsPad) els.chipsPad.hidden = mode !== 'chips';
    }

    $$('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });

    if (els.dictInput) {
      els.dictInput.addEventListener('input', paintGhost);
      els.dictInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          checkDictation();
        }
      });
    }

    if (els.dictHint) {
      els.dictHint.addEventListener('click', function () {
        var answer = dictAnswer();
        var typed = onlyLetters(els.dictInput ? els.dictInput.value : '');
        var reveal = answer.slice(0, typed.length + 3);
        if (els.dictHintText) els.dictHintText.textContent = 'Hint: ' + reveal + '…';
      });
    }

    if (els.dictSpacing) {
      els.dictSpacing.addEventListener('click', function () {
        var words = dictAnswer().split(/\s+/).filter(Boolean);
        if (els.dictHintText) els.dictHintText.textContent = 'Word by word: ' + words.join(' · ') + ' (' + words.length + ' words)';
      });
    }

    if (els.dictAgain) {
      els.dictAgain.addEventListener('click', function () {
        resetDictation();
        if (els.dictInput) els.dictInput.focus();
      });
    }

    function checkDictation() {
      var answer = dictAnswer();
      var typed = els.dictInput ? els.dictInput.value : '';
      var roman = typingRoman(typed);
      var res = roman ? romanScore(dictRoman(), typed, answer) : scoreAnswer(answer, typed);
      paintGhost();
      if (!els.dictResult) return;
      els.dictResult.hidden = false;
      // Letters are held to a slightly kinder mark than Hangul: spelling a sound
      // has more than one honest way to do it.
      var pass = roman ? 85 : 90;
      if (res.pct >= pass) {
        if (res.pct === 100) {
          els.dictResult.textContent = '완벽해요! Perfect — ' + answer + '.';
        } else {
          els.dictResult.textContent = (roman ? '좋아요! ' + res.pct + '% on the sound — ' : '좋아요! ' + res.pct + '% right. The line is: ') +
            answer + '.';
        }
        markDayDone({ dict: res.pct });
      } else if (roman) {
        els.dictResult.textContent = res.pct + '% — close. Play it again, then try once more. It starts with "' +
          dictRoman().slice(0, 5) + '…"';
      } else {
        els.dictResult.textContent = res.pct + '% — not yet. Play it again, then try once more. The line starts with "' + answer.slice(0, 2) + '".';
      }
    }

    if (els.dictCheck) els.dictCheck.addEventListener('click', checkDictation);

    /* --- chips mode --- */
    function buildChips() {
      if (!els.chipsPool) return;
      var words = dictAnswer().split(/\s+/).filter(Boolean);
      state.chips = words.map(function (w, i) { return { w: w, i: i }; });
      state.built = [];
      // deterministic-ish shuffle so two equal words stay distinguishable
      var shuffled = words.map(function (w, i) { return { w: w, i: i }; });
      for (var i = shuffled.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = t;
      }
      els.chipsPool.innerHTML = shuffled.map(function (c) {
        return '<button class="chip" data-w="' + esc(c.w) + '" data-i="' + c.i + '">' + esc(c.w) + '</button>';
      }).join('');
      $$('.chip', els.chipsPool).forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (btn.classList.contains('used')) return;
          btn.classList.add('used');
          state.built.push(btn.getAttribute('data-w'));
          renderBuild();
        });
      });
      renderBuild();
    }

    function renderBuild() {
      if (!els.chipsBuild) return;
      els.chipsBuild.innerHTML = state.built.length ? state.built.map(function (w, i) {
        return '<button class="chip" data-b="' + i + '">' + esc(w) + '</button>';
      }).join('') : '<span class="muted">Tap the words in order…</span>';
      $$('.chip', els.chipsBuild).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var i = Number(btn.getAttribute('data-b'));
          state.built.splice(i, 1);
          syncPool();
          renderBuild();
        });
      });
    }

    function syncPool() {
      if (!els.chipsPool) return;
      var counts = {};
      state.built.forEach(function (w) { counts[w] = (counts[w] || 0) + 1; });
      var used = {};
      $$('.chip', els.chipsPool).forEach(function (c) {
        var w = c.getAttribute('data-w');
        var allowed = counts[w] || 0;
        var seen = used[w] || 0;
        if (seen < allowed) { c.classList.remove('used'); used[w] = seen + 1; }
        else c.classList.add('used');
      });
    }

    if (els.chipsCheck) {
      els.chipsCheck.addEventListener('click', function () {
        var answer = state.built.join(' ');
        var res = scoreAnswer(dictAnswer(), answer);
        if (els.dictResult) {
          els.dictResult.hidden = false;
          if (res.pct >= 90) {
            els.dictResult.textContent = '맞아요! ' + dictAnswer() + ' — now say it out loud once.';
            markDayDone({ dict: res.pct });
          } else {
            els.dictResult.textContent = res.pct + '% — close. Listen once more and tap again.';
          }
        }
      });
    }

    if (els.chipsClear) {
      els.chipsClear.addEventListener('click', function () {
        state.built = [];
        syncPool();
        renderBuild();
        if (els.dictResult) els.dictResult.hidden = true;
      });
    }

    /* --- step 3: write --- */
    function resetWriting() {
      var day = state.day;
      if (!day || !els.writeInput) return;
      if (els.writePrompt) els.writePrompt.textContent = day.writing.prompt;
      if (els.writePromptKo) els.writePromptKo.textContent = day.writing.promptKo;
      if (els.writeHint) els.writeHint.textContent = day.writing.hint;
      if (els.writeExample) els.writeExample.textContent = 'e.g. ' + day.writing.example;

      var s = loadStore();
      var entry = s.entries[day.date];
      els.writeInput.value = entry && entry.line ? entry.line : '';
      if (els.writeSaved) {
        els.writeSaved.hidden = !(entry && entry.line);
        if (entry && entry.line) {
          var idx = myPages(s).indexOf(day.date);
          els.writeSaved.textContent = '✓ Saved to your book — page ' + (idx + 1) + '. You can edit it any time before the book is printed.';
        }
      }
      updateCount();
    }

    function updateCount() {
      if (!els.writeCount || !els.writeInput) return;
      var n = els.writeInput.value.trim().length;
      els.writeCount.textContent = n + (n === 1 ? ' character' : ' characters');
    }

    if (els.writeInput) {
      els.writeInput.addEventListener('input', updateCount);
      els.writeInput.addEventListener('keydown', function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          saveWriting();
        }
      });
    }

    function markDayDone(extra) {
      var day = state.day;
      if (!day) return;
      var s = loadStore();
      var e = s.entries[day.date] || {};
      e.date = day.date;
      e.done = true;
      e.level = state.level;
      if (extra && extra.dict) e.dict = extra.dict;
      s.entries[day.date] = e;
      saveStore(s);
      renderChrome();
    }

    function saveWriting() {
      var day = state.day;
      if (!day || !els.writeInput) return;
      var text = els.writeInput.value.trim();
      if (!text) {
        els.writeInput.focus();
        return;
      }
      var s = loadStore();
      var e = s.entries[day.date] || {};
      e.date = day.date;
      e.line = text;
      e.level = state.level;
      e.headline = currentLevel().ko;
      e.prompt = day.writing.prompt;
      e.savedAt = new Date().toISOString();
      e.done = true;
      s.entries[day.date] = e;
      saveStore(s);
      var chrome = renderChrome();
      var idx = myPages(s).indexOf(day.date);
      if (els.writeSaved) {
        els.writeSaved.hidden = false;
        if (diffDays(kstToday(), day.date) > 0) {
          els.writeSaved.textContent = '✓ Saved — page ' + (idx + 1) + ' of ' + TOTAL_PAGES +
            '. Day ' + day.day + ' has not opened yet, so your streak starts at midnight, Seoul time.';
        } else {
          els.writeSaved.textContent = '✓ Saved — page ' + (idx + 1) + ' of ' + TOTAL_PAGES +
            ' in your book. Streak: ' + chrome.streak + (chrome.streak === 1 ? ' day' : ' days') + '.';
        }
      }
      renderWeek();
      renderTrackCards();
    }

    if (els.writeSave) els.writeSave.addEventListener('click', saveWriting);

    if (els.writeDraft) {
      els.writeDraft.addEventListener('click', function () {
        var day = state.day;
        if (!day || !els.writeInput) return;
        var text = els.writeInput.value.trim();
        if (!text) { els.writeInput.focus(); return; }
        var s = loadStore();
        var e = s.entries[day.date] || {};
        e.date = day.date;
        e.line = text;
        e.level = state.level;
        e.headline = currentLevel().ko;
        e.prompt = day.writing.prompt;
        e.savedAt = new Date().toISOString();
        if (!e.done) e.draft = true;
        s.entries[day.date] = e;
        saveStore(s);
        renderChrome();
        if (els.writeSaved) {
          els.writeSaved.hidden = false;
          els.writeSaved.textContent = e.done
            ? '✓ Draft updated. It is already counted in your book.'
            : 'Draft saved on this browser — it counts as page ' + (myPages(s).indexOf(day.date) + 1) +
              ' already. Press “Save this page” to finish the day.';
        }
      });
    }

    /* --- notice about which day is showing --- */
    function renderNotice(reason, date, dates) {
      if (!els.notice) return;
      els.notice.hidden = true;
      els.notice.className = 'notice';
      if (reason === 'preview') {
        // Seoul midnight of that day = 15:00 UTC the day before
        var openMs = toUTC(date).getTime() - 9 * 3600 * 1000;
        var mins = Math.round((openMs - Date.now()) / 60000);
        var when = mins <= 0 ? 'any minute now'
          : (mins < 90 ? 'in ' + mins + ' minutes' : 'in about ' + Math.round(mins / 60) + ' hours');
        els.notice.hidden = false;
        els.notice.className = 'notice warn';
        els.notice.innerHTML = '<strong>Day 1 opens at midnight in Seoul</strong> — ' + when +
          ' (now ' + kstClock() + ' KST). You are early, so this is a preview: read it, try the dictation, and keep your first line. Anything you write now is saved to your Day 1 page, and your streak starts at midnight.';
      } else if (reason === 'manual-future') {
        // A day picked from a track card before its date. It is a real lesson,
        // not a placeholder: the page, the audio and the writing all work.
        els.notice.hidden = false;
        els.notice.className = 'notice';
        els.notice.innerHTML = 'You picked <strong>' + esc(shortDate(date)) + '</strong>, which opens on its own day. Practise it now — anything you write is kept on that page, and your streak still starts from today.';
      } else if (reason === 'stale') {        els.notice.hidden = false;
        els.notice.className = 'notice';
        els.notice.innerHTML = 'Today\'s line is being written. Showing <strong>Day ' + esc(state.day.day) + ' (' + esc(shortDate(date)) + ')</strong>' +
          ' — the next one arrives at midnight, Seoul time (now ' + kstClock() + ' KST).';
      }
    }

    /* --- book preview modal --- */
    function initBookModal() {
      var modal = $('#bookModal');
      var open = $('#openBook');
      if (!modal || !open) return;
      var close = $('#bookClose');
      var body = $('#bookBody');

      function paint() {
        var s = loadStore();
        var pages = myPages(s);
        if (!pages.length) {
          body.innerHTML = '<div class="book-empty"><p>Your book is empty — and that is page one.</p>' +
            '<p class="muted">Write a line in Step 3 and it appears here, dated, for 365 days.</p></div>';
          return;
        }
        var recent = pages.slice().reverse().slice(0, 8).reverse();
        body.innerHTML = recent.map(function (date) {
          var e = s.entries[date];
          return '<div class="book-page"><div class="p-date"><span>' + esc(shortDate(date)) + ', ' + esc(date.slice(0, 4)) +
            '</span><span>' + esc(e.level || '') + '</span></div>' +
            '<div class="p-line">' + esc(e.headline || '') + '</div>' +
            '<div class="p-mine">' + esc(e.line) + '</div></div>';
        }).join('') + '<div class="book-page blank"><div class="p-line">Page ' + (pages.length + 1) + ' — waiting for tomorrow</div></div>';
      }

      open.addEventListener('click', function () {
        paint();
        modal.classList.add('open');
        modal.setAttribute('aria-hidden', 'false');
        if (close) close.focus();
      });
      function hide() {
        modal.classList.remove('open');
        modal.setAttribute('aria-hidden', 'true');
      }
      if (close) close.addEventListener('click', hide);
      var backdrop = $('.modal-backdrop', modal);
      if (backdrop) backdrop.addEventListener('click', hide);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modal.classList.contains('open')) hide();
      });
    }

    /* --- boot --- */
    loadIndex().then(function (index) {
      state.index = Array.isArray(index) ? index : [];
      var pick = chooseDate(state.index);
      if (!pick.date) {
        if (els.notice) {
          els.notice.hidden = false;
          els.notice.textContent = 'Lessons are not published yet. Come back at midnight, Seoul time.';
        }
        return;
      }
      state.displayDate = pick.date;
      return loadDay(pick.date).then(function (day) {
        state.day = day;
        state.levels = day.levels;
        var s = loadStore();
        var saved = s.entries[pick.date] && s.entries[pick.date].level;
        state.level = saved || s.prefs.level || 'elementary';
        if (!state.levels.some(function (l) { return l.key === state.level; })) state.level = 'elementary';
        // the day may carry a dictation target for the featured (beginner) line
        renderLesson();
        renderNotice(pick.reason, pick.date, pick.dates);
        initBookModal();
        if (!speechSupported && els.step1Note) {
          els.step1Note.hidden = false;
          els.step1Note.textContent = 'This browser cannot read Korean aloud. Open the page in Chrome, Edge, or Safari to hear the line.';
        } else if (els.step1Note && !koreanVoice) {
          // voice list can arrive late; check once more after a moment
          setTimeout(function () {
            pickVoice();
            if (!koreanVoice && els.step1Note) {
              els.step1Note.hidden = false;
              els.step1Note.textContent = 'No Korean voice is installed in this browser, so the line may read with an accent. Chrome and Edge usually have one.';
            }
          }, 1200);
        }
      });
    }).catch(function (e) {
      window.__oneulErrors.push('boot: ' + e.message);
      if (els.notice) {
        els.notice.hidden = false;
        els.notice.textContent = 'Today\'s lesson could not load (' + e.message + '). Refresh, or open the archive.';
      }
    });

    // live Seoul clock in the header
    var clock = $('#seoulClock');
    if (clock) {
      clock.textContent = kstClock() + ' KST';
      setInterval(function () { clock.textContent = kstClock() + ' KST'; }, 30000);
    }

    pickVoice();
    if (speechSupported && window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener('voiceschanged', pickVoice);
    }
  }

  /* =====================================================================
     Page: archive index — situation tabs
     ===================================================================== */
  function initTrackTabs() {
    var tabs = $$('[data-track-tab]');
    if (!tabs.length) return;
    var blocks = $$('[data-track-block]');
    if (!blocks.length) return;

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var slug = tab.getAttribute('data-track-tab');
        tabs.forEach(function (t) {
          t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        });
        blocks.forEach(function (b) {
          b.hidden = b.getAttribute('data-track-block') !== slug;
        });
      });
    });
  }
  /* Listen buttons on the archive lesson pages (generated with data-play-* attributes). */
  function initLinePlayers() {
    var buttons = $$('[data-play-file], [data-play-day]');
    if (!buttons.length) return;
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var file = btn.getAttribute('data-play-file');
        var text = btn.getAttribute('data-play-text') || '';
        var urls;
        if (file) {
          urls = [audioBase + file];
        } else {
          var day = btn.getAttribute('data-play-day');
          var level = btn.getAttribute('data-play-level');
          var dict = btn.getAttribute('data-play-dict') || '';
          var variant = btn.getAttribute('data-play-variant') === 'dict' ? 'dict' : 'listen';
          urls = clipUrls('day-' + day, level, variant === 'dict', dict, text);
        }

        if (btn.classList.contains('playing')) { btn.classList.remove('playing'); stopRecording(); return; }
        $$('[data-play-file].playing, [data-play-day].playing').forEach(function (b) { b.classList.remove('playing'); });
        btn.classList.add('playing');
        playRecording(urls, {
          rate: 1,
          onend: function () { btn.classList.remove('playing'); },
          onfail: function () {
            btn.classList.remove('playing');
            if (speechSupported) speak(text);
          }
        });
      });
    });
  }

  function initArchiveMarks() {
    var s = loadStore();
    $$('[data-day-card]').forEach(function (card) {
      var date = card.getAttribute('data-day-card');
      if (s.entries[date] && s.entries[date].done) {
        var mark = document.createElement('span');
        mark.className = 'mark';
        mark.textContent = '✓ studied';
        card.appendChild(mark);
      }
    });
  }

  /* =====================================================================
     Page: my lines (write.html)
     ===================================================================== */
  function initWritePage() {
    var host = $('#myLines');
    if (!host) return;

    function paint() {
      var s = loadStore();
      var pages = myPages(s);
      if (!pages.length) {
        host.innerHTML = '<div class="book-empty"><p>No lines yet.</p>' +
          '<p class="muted">Today\'s line takes about a minute. <a href="index.html">Start with today</a>.</p></div>';
        return;
      }
      host.innerHTML = pages.slice().reverse().map(function (date, i) {
        var e = s.entries[date];
        return '<article class="book-page"><div class="p-date"><span>' + esc(longDate(date)) + ', ' + esc(date.slice(0, 4)) +
          '</span><span>page ' + (pages.length - i) + '</span></div>' +
          '<div class="p-line">' + esc(e.headline || '') + '</div>' +
          '<div class="p-mine">' + esc(e.line) + '</div>' +
          (e.prompt ? '<div class="card-note">Prompt: ' + esc(e.prompt) + '</div>' : '') +
          '</article>';
      }).join('');
    }

    paint();
    renderChrome();

    var exportBtn = $('#exportBook');
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        var s = loadStore();
        var pages = myPages(s);
        var out = ['# ONEUL — my Korean lines', '', pages.length + (pages.length === 1 ? ' page' : ' pages') + ' of ' + TOTAL_PAGES, ''];
        pages.forEach(function (date, i) {
          var e = s.entries[date];
          out.push('## ' + date + ' (page ' + (i + 1) + ')');
          if (e.headline) out.push('**Today\'s line:** ' + e.headline);
          out.push('**My line:** ' + e.line);
          out.push('');
        });
        var blob = new Blob([out.join('\n')], { type: 'text/markdown;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'oneul-my-lines-' + kstToday() + '.md';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      });
    }
  }

  /* =====================================================================
     Page: my book (book.html)
     ===================================================================== */
  function initBookPage() {
    var host = $('#bookPages');
    if (!host) return;
    var chrome = renderChrome();
    var s = chrome.store;
    var pages = myPages(s);

    var cover = $('#bookCover');
    if (cover) {
      if (pages.length >= 100) {
        cover.classList.remove('locked');
        $('#coverNote').textContent = 'Cover unlocked — ' + pages.length + ' pages in.';
      } else {
        cover.classList.add('locked');
        $('#coverNote').textContent = 'The cover unlocks at page 100. ' + Math.max(0, 100 - pages.length) + ' pages to go.';
      }
    }

    if (!pages.length) {
      host.innerHTML = '<div class="book-empty"><p>Your book has no pages yet.</p>' +
        '<p class="muted"><a href="index.html">Write today\'s line</a> and this page fills up, one day at a time.</p></div>';
      return;
    }

    host.innerHTML = pages.map(function (date, i) {
      var e = s.entries[date];
      return '<article class="book-page"><div class="p-date"><span>Day ' + (i + 1) + ' · ' + esc(longDate(date)) +
        '</span><span>page ' + (i + 1) + '</span></div>' +
        '<div class="p-line">' + esc(e.headline || '') + '</div>' +
        '<div class="p-mine">' + esc(e.line) + '</div></article>';
    }).join('') + '<div class="book-page blank"><div class="p-line">Page ' + (pages.length + 1) + ' — tomorrow</div></div>';
  }

  /* =====================================================================
     Page: support (support.html)
     ===================================================================== */
  function initSupport() {
    var cfg = window.ONEUL_CONFIG || {};
    var donation = cfg.donation || {};
    var coffee = $('#coffeeBtn');
    // When a real tip jar exists, config.js points this button at it. Until then
    // the button is a working mailto written into the page — never a dead button.
    if (coffee && donation.coffeeUrl) {
      coffee.setAttribute('href', donation.coffeeUrl);
      coffee.textContent = '☕ Buy ONEUL a coffee';
      coffee.removeAttribute('target');
    }

    var copy = $('#copyLink');
    var status = $('#copyStatus');
    if (!copy) return;
    copy.addEventListener('click', function () {
      var url = 'https://aske0115.github.io/oneul/tracks/cafe.html';
      function done(ok) {
        if (status) status.textContent = ok ? 'Copied — ' + url : 'Copy it from here: ' + url;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
      } else {
        done(false);
      }
    });
  }

  /* =====================================================================
     boot
     ===================================================================== */
  function boot() {
    renderChrome();
    initLinePlayers();
    initTrackTabs();
    var page = document.body.getAttribute('data-page');
    if (page === 'today') initToday();
    if (page === 'archive') initArchiveMarks();
    if (page === 'write') initWritePage();
    if (page === 'book') initBookPage();
    if (page === 'support') initSupport();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
