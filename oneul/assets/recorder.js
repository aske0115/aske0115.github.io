/* ONEUL — Record & compare.
   Records the learner saying today's line in the browser, keeps it in memory
   only (a Blob URL, never uploaded), and puts it next to the native recording
   so the two can be heard back to back. No server, no storage, no permission
   taken for granted: every failure says what happened and what still works. */

(function () {
  'use strict';

  var btn = document.getElementById('recBtn');
  var panel = document.getElementById('recPanel');
  if (!btn || !panel) return;

  var els = {
    line: document.getElementById('recLine'),
    toggle: document.getElementById('recToggle'),
    timer: document.getElementById('recTimer'),
    native: document.getElementById('recNative'),
    mine: document.getElementById('recMine'),
    ab: document.getElementById('recAB'),
    clear: document.getElementById('recClear'),
    status: document.getElementById('recStatus'),
    close: document.getElementById('recClose')
  };

  var MAX_MS = 15000;
  var hasRecorder = !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  var secure = window.isSecureContext !== false;
  var canRecord = hasRecorder && secure;

  var recorder = null;
  var stream = null;
  var chunks = [];
  var url = null;
  var mineAudio = null;
  var startedAt = 0;
  var tick = null;
  var seconds = 0;
  var abTimer = null;
  var mime = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function setStatus(text, tone) {
    if (!els.status) return;
    els.status.textContent = text || '';
    els.status.setAttribute('data-tone', tone || '');
  }

  function currentLine() {
    var h = document.getElementById('headline') || document.getElementById('step1Text');
    return h ? (h.textContent || '').trim() : '';
  }

  function refreshLine() {
    if (!els.line) return;
    var text = currentLine();
    els.line.textContent = text;
    els.line.hidden = !text;
  }

  function pickMime() {
    if (!window.MediaRecorder || typeof window.MediaRecorder.isTypeSupported !== 'function') return '';
    var candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < candidates.length; i++) {
      try { if (window.MediaRecorder.isTypeSupported(candidates[i])) return candidates[i]; } catch (e) { /* ignore */ }
    }
    return '';
  }

  function setButtons() {
    var has = !!url;
    var rec = !!recorder && recorder.state === 'recording';
    if (els.mine) els.mine.disabled = !has;
    if (els.ab) els.ab.disabled = !has;
    if (els.clear) els.clear.disabled = !has && !rec;
    if (els.toggle) {
      els.toggle.disabled = !canRecord;
      els.toggle.classList.toggle('is-recording', rec);
      els.toggle.innerHTML = rec
        ? '<span class="rec-dot" aria-hidden="true"></span> Stop'
        : (has ? '<span class="rec-dot" aria-hidden="true"></span> Record again'
               : '<span class="rec-dot" aria-hidden="true"></span> Record');
    }
    panel.classList.toggle('is-recording', rec);
    panel.classList.toggle('has-clip', has);
    if (els.timer) {
      els.timer.hidden = !rec && !has;
    }
  }

  function stopTracks() {
    if (stream) {
      stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* ignore */ } });
      stream = null;
    }
    if (tick) { clearInterval(tick); tick = null; }
  }

  function discardClip() {
    if (url) { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } url = null; }
    if (mineAudio) { try { mineAudio.pause(); } catch (e) { /* ignore */ } mineAudio = null; }
    seconds = 0;
    if (els.timer) { els.timer.textContent = '0.0s'; }
  }

  function startRecording() {
    if (!canRecord) {
      setStatus(hasRecorder
        ? 'Recording needs a secure page (https). This one is not, so the microphone stays closed — Listen still works.'
        : 'This browser cannot record. Chrome, Edge, Firefox and Safari 14.3 or newer can; Listen still works here.', 'warn');
      return;
    }
    discardClip();
    refreshLine();
    setStatus('Asking for the microphone…');
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then(function (s) {
        stream = s;
        mime = pickMime();
        try {
          recorder = mime ? new window.MediaRecorder(stream, { mimeType: mime }) : new window.MediaRecorder(stream);
        } catch (e) {
          recorder = new window.MediaRecorder(stream);
        }
        chunks = [];
        recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        recorder.onstop = function () {
          stopTracks();
          var type = mime || (chunks[0] && chunks[0].type) || 'audio/webm';
          if (!chunks.length) {
            setStatus('Nothing was recorded. Press record and say the line — one breath is enough.', 'warn');
            recorder = null;
            setButtons();
            return;
          }
          var blob = new window.Blob(chunks, { type: type });
          url = URL.createObjectURL(blob);
          recorder = null;
          setButtons();
          if (els.timer) els.timer.textContent = seconds.toFixed(1) + 's';
          setStatus('Kept in this tab only · ' + seconds.toFixed(1) + 's. Play ▶ Native, then ▶ Mine, and listen for the vowel that is still off.');
          playMine();
        };
        recorder.onerror = function (e) {
          stopTracks();
          recorder = null;
          setButtons();
          setStatus('The recording stopped unexpectedly (' + ((e && e.error && e.error.name) || 'unknown') + '). Press record and try once more.', 'warn');
        };
        recorder.start(120);
        startedAt = Date.now();
        seconds = 0;
        setButtons();
        setStatus('Recording — say it once, at your own speed. It stops on its own at 15 seconds.');
        if (els.timer) { els.timer.hidden = false; els.timer.textContent = '0.0s'; }
        if (tick) clearInterval(tick);
        tick = setInterval(function () {
          seconds = Math.min(MAX_MS, Date.now() - startedAt) / 1000;
          if (els.timer) els.timer.textContent = seconds.toFixed(1) + 's';
          if (Date.now() - startedAt >= MAX_MS) stopRecording();
        }, 100);
      })
      .catch(function (err) {
        stopTracks();
        recorder = null;
        setButtons();
        var name = (err && err.name) || '';
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          setStatus('The microphone is blocked. Allow it from the icon in the address bar (or Settings → this browser → Microphone), then press record again. Listen still works without it.', 'warn');
        } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
          setStatus('No microphone found on this device. On a laptop, check the input in your system sound settings.', 'warn');
        } else if (name === 'NotReadableError') {
          setStatus('Another app is using the microphone. Close it and press record again.', 'warn');
        } else {
          setStatus('The microphone did not open (' + (name || 'unknown error') + '). Listen still works without it.', 'warn');
        }
      });
  }

  function stopRecording() {
    if (tick) { clearInterval(tick); tick = null; }
    if (recorder && recorder.state === 'recording') {
      try { recorder.stop(); } catch (e) { /* ignore */ }
    } else {
      stopTracks();
      setButtons();
    }
  }

  function playMine() {
    if (!url) return;
    if (!mineAudio) mineAudio = new window.Audio();
    mineAudio.src = url;
    var p = mineAudio.play();
    if (p && typeof p.then === 'function') {
      p.then(null, function () { setStatus('Press ▶ Mine once more — the browser wanted a second tap.', 'warn'); });
    }
  }

  function nativeThen(cb) {
    var hero = document.getElementById('playHero') || document.getElementById('step1Play');
    if (!hero) { window.setTimeout(cb, 400); return; }
    var wasPlaying = hero.classList.contains('playing');
    if (!wasPlaying) hero.click();
    var started = wasPlaying;
    var tries = 0;
    var iv = window.setInterval(function () {
      tries++;
      var on = hero.classList.contains('playing');
      if (on) started = true;
      if ((started && !on) || tries > 80) {
        window.clearInterval(iv);
        window.setTimeout(cb, 260);
      }
    }, 150);
  }

  function open() {
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    refreshLine();
    if (!canRecord) {
      setButtons();
      setStatus(hasRecorder
        ? 'Recording needs a secure page (https). This one is not, so the microphone stays closed — Listen still works.'
        : 'This browser cannot record. Chrome, Edge, Firefox and Safari 14.3 or newer can; Listen still works here.', 'warn');
      return;
    }
    setButtons();
    if (!url) {
      setStatus('Say the line above in your own voice, then hear it next to the native one. The clip stays in this tab — nothing is uploaded, and it is gone when you close the page.');
    }
  }

  function close() {
    panel.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    stopRecording();
  }

  btn.addEventListener('click', function () {
    if (panel.hidden) open(); else close();
  });
  if (els.close) els.close.addEventListener('click', close);

  if (els.toggle) {
    els.toggle.addEventListener('click', function () {
      if (recorder && recorder.state === 'recording') stopRecording();
      else startRecording();
    });
  }
  if (els.native) {
    els.native.addEventListener('click', function () {
      var hero = document.getElementById('playHero') || document.getElementById('step1Play');
      if (hero) hero.click();
    });
  }
  if (els.mine) els.mine.addEventListener('click', playMine);
  if (els.ab) {
    els.ab.addEventListener('click', function () {
      if (!url) return;
      setStatus('Native line first, then yours.');
      if (abTimer) window.clearTimeout(abTimer);
      nativeThen(function () {
        playMine();
        setStatus('That was you. Do it again when the ending stops feeling strange.');
      });
    });
  }
  if (els.clear) {
    els.clear.addEventListener('click', function () {
      stopRecording();
      discardClip();
      setButtons();
      setStatus('Clip deleted. Press record to try again.');
    });
  }

  // The line to say changes with the level tab; keep the panel in step.
  document.addEventListener('click', function (e) {
    var t = e.target;
    while (t && t !== document) {
      if (t.classList && t.classList.contains('level-tab')) { window.setTimeout(refreshLine, 60); return; }
      t = t.parentNode;
    }
  });

  window.addEventListener('pagehide', function () {
    if (url) { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }
  });

  panel.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
  setButtons();
})();
