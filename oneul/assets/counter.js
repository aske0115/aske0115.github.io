/* ONEUL — Seoul Counter, the café roleplay.
   Three turns at a counter. Every line the barista says is a pre-recorded file,
   so the branch is real dialogue and nothing is generated at runtime.
   The script lives in content/counter.json; the clips in audio/counter-*.mp3. */

(function () {
  'use strict';

  var card = document.getElementById('counterCard');
  if (!card) return;

  var src = card.getAttribute('data-counter-src') || '../content/counter.json';
  var audioBase = card.getAttribute('data-audio-base') || '../audio/';

  var els = {
    progress: document.getElementById('counterProgress'),
    dots: document.getElementById('counterDots'),
    stage: document.getElementById('counterStage'),
    who: document.getElementById('counterWho'),
    play: document.getElementById('counterPlay'),
    ko: document.getElementById('counterKo'),
    rom: document.getElementById('counterRom'),
    en: document.getElementById('counterEn'),
    note: document.getElementById('counterNote'),
    status: document.getElementById('counterStatus'),
    choices: document.getElementById('counterChoices'),
    log: document.getElementById('counterLog'),
    reset: document.getElementById('counterReset'),
    after: document.getElementById('counterAfter')
  };

  var data = null;
  var state = { node: null, log: [], done: false, busy: false };
  var audio = null;
  var token = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function stopAudio() {
    token++;
    if (!audio) return;
    try { audio.pause(); } catch (e) { /* ignore */ }
    try { audio.removeAttribute('src'); audio.load(); } catch (e) { /* ignore */ }
  }

  function markPlaying(on) {
    if (els.play) els.play.classList.toggle('playing', !!on);
    card.classList.toggle('is-speaking', !!on);
  }

  function playLine(line, opts) {
    opts = opts || {};
    if (!line || !line.audio) return;
    var t = ++token;
    if (!audio) audio = new window.Audio();
    var a = audio;

    function fail() {
      if (t !== token) return;
      markPlaying(false);
      setStatus("That clip did not load. Check your connection — the text above is what he says.");
    }

    a.onplaying = function () { if (t === token) markPlaying(true); };
    a.onended = function () {
      if (t !== token) return;
      markPlaying(false);
      if (opts.onend) opts.onend();
    };
    a.onerror = fail;
    a.loop = false;
    if ('preservesPitch' in a) a.preservesPitch = true;
    a.src = audioBase + line.audio;
    try { a.defaultPlaybackRate = opts.rate || 1; a.playbackRate = opts.rate || 1; } catch (e) { /* ignore */ }
    var p = a.play();
    if (p && typeof p.then === 'function') {
      p.then(null, function () {
        if (t !== token) return;
        markPlaying(false);
        setStatus('Press ▶ beside his line to hear it.');
      });
    }
  }

  function setStatus(text) {
    if (els.status) els.status.textContent = text || '';
  }

  function renderProgress(node) {
    if (!data) return;
    var total = data.turns || 3;
    var step = node && node.end ? total : (node ? node.step : 1);
    if (els.progress) {
      els.progress.textContent = node && node.end
        ? 'That is the whole order · ' + total + ' turns'
        : 'Turn ' + step + ' of ' + total + (node && node.stepKo ? ' · ' + node.stepKo : '');
    }
    if (els.dots) {
      var html = '';
      for (var i = 1; i <= total; i++) {
        html += '<span class="counter-dot' + (i < step ? ' done' : '') + (i === step ? ' now' : '') + '"></span>';
      }
      els.dots.innerHTML = html;
    }
  }

  function renderLog() {
    if (!els.log) return;
    if (!state.log.length) {
      els.log.hidden = true;
      els.log.innerHTML = '';
      return;
    }
    els.log.hidden = false;
    els.log.innerHTML = state.log.map(function (e) {
      return '<div class="log-turn ' + (e.who === 'you' ? 'you' : 'him') + '">' +
        '<span class="log-who">' + (e.who === 'you' ? 'You' : 'Across the counter') + '</span>' +
        '<span class="log-ko" lang="ko">' + esc(e.ko) + '</span>' +
        (e.en ? '<span class="log-en">' + esc(e.en) + '</span>' : '') +
        '</div>';
    }).join('');
    els.log.scrollTop = els.log.scrollHeight;
  }

  function renderAfter() {
    if (!els.after || !data || !data.after) return;
    var a = data.after;
    var links = (a.links || []).map(function (l) {
      return '<li><a href="' + esc(l.href) + '">' + esc(l.label) + '</a></li>';
    }).join('');
    els.after.innerHTML =
      '<div class="section-label">' + esc(a.title || 'What you just practised') + '</div>' +
      (a.lines || []).map(function (p) { return '<p class="rule-body">' + esc(p) + '</p>'; }).join('') +
      (links ? '<ul class="ex-list counter-linklist">' + links + '</ul>' : '') +
      '<p class="counter-again"><button class="btn btn-primary" id="counterAgain">↺ Play it again</button>' +
      ' <a class="btn btn-ghost" href="../index.html?date=2026-12-23">Practise Day 1 →</a></p>';
    var again = document.getElementById('counterAgain');
    if (again) again.addEventListener('click', reset);
    els.after.hidden = false;
  }

  function renderNode(id, opts) {
    opts = opts || {};
    var node = data.nodes[id];
    if (!node) { setStatus('That part of the conversation is missing.'); return; }
    state.node = id;
    state.done = !!node.end;

    var b = node.barista || {};
    if (els.ko) els.ko.textContent = b.ko || '';
    if (els.rom) els.rom.textContent = b.rom || '';
    if (els.en) els.en.textContent = b.en || '';
    if (els.note) {
      els.note.textContent = b.note || '';
      els.note.hidden = !b.note;
    }
    if (els.who) els.who.textContent = node.end ? 'Last line' : 'Across the counter';
    renderProgress(node);
    renderLog();
    if (els.after) els.after.hidden = true;

    if (els.choices) {
      els.choices.innerHTML = '';
      els.choices.hidden = !!node.end;
      (node.choices || []).forEach(function (c, i) {
        var btn = document.createElement('button');
        btn.className = 'counter-choice';
        btn.type = 'button';
        btn.innerHTML = '<span class="choice-ko" lang="ko">' + esc(c.ko) + '</span>' +
          '<span class="choice-en">' + esc(c.en) + '</span>';
        btn.addEventListener('click', function () { choose(i); });
        els.choices.appendChild(btn);
      });
    }

    if (node.end) {
      setStatus('That is the whole conversation. Say it once out loud in your own voice, then take the branch you did not choose.');
      renderAfter();
    } else {
      setStatus(opts.status || 'Say your answer out loud first, then tap it.');
    }

    if (!opts.silent) playLine(b, { onend: null });
  }

  function choose(i) {
    var node = data.nodes[state.node];
    if (!node || !node.choices || !node.choices[i] || state.busy) return;
    var c = node.choices[i];
    var b = node.barista || {};
    state.busy = true;

    state.log.push({ who: 'you', ko: c.ko, en: c.en });

    if (c.repeat) {
      // The learner asked him to say it again: he does, a little slower,
      // and the same three choices stay on the table.
      state.log.push({ who: 'him', ko: b.ko, en: b.en });
      renderLog();
      stopAudio();
      playLine(b, { rate: 0.82 });
      setStatus(c.note || 'He says it again, a little slower. Take your time.');
      state.busy = false;
      return;
    }

    state.log.push({ who: 'him', ko: b.ko, en: b.en });
    state.busy = false;
    renderLog();
    renderNode(c.go, { status: c.note || '' });
  }

  function reset() {
    if (!data) return;
    state.log = [];
    state.busy = false;
    stopAudio();
    renderNode(data.start || 't1');
  }

  if (els.play) {
    els.play.addEventListener('click', function () {
      var node = data && data.nodes[state.node];
      if (!node) return;
      playLine(node.barista || {});
    });
  }
  if (els.reset) els.reset.addEventListener('click', reset);

  fetch(src, { cache: 'no-cache' })
    .then(function (r) {
      if (!r.ok) throw new Error('counter ' + r.status);
      return r.json();
    })
    .then(function (json) {
      data = json;
      card.classList.remove('is-loading');
      renderNode(data.start || 't1', { silent: true });
      // A line cannot autoplay before the visitor touches the page, so the
      // first turn waits for the ▶ button; every later turn plays on its own.
      setStatus('Press ▶ to hear him, then say your answer out loud.');
    })
    .catch(function (e) {
      card.classList.remove('is-loading');
      setStatus('The conversation could not load (' + e.message + '). Reload the page — the text of the café week is still below.');
    });
})();
