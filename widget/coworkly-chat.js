/*! Coworkly.space site chatbot — theme-matched, guest-first, desktop auto-open */
(function () {
  'use strict';
  if (window.__cwSiteChatLoaded) return;
  window.__cwSiteChatLoaded = true;

  var API = 'https://llm.coworkly.space';
  var LEGAL = API + '/legal';
  var KEY = 'cw_site_chat_v2';
  var DESKTOP_MQ = '(min-width: 768px)';
  var GREETING = 'How can I help you?';
  var AGENT_ICON = '/widget/agent-icon.png';
  var BRAND_LOGO = '/assets/brand/logo-wordmark.png';
  var AI_URL = 'https://llm.coworkly.space/';
  var IDLE_NUDGE_MS = 5 * 60 * 1000;
  var IDLE_END_MS = 2 * 60 * 1000;
  var IDLE_RESET_MS = 6000;
  var HEALTH_URL = API + '/tools/rag_health.php';
  var HEALTH_POLL_MS = 30000;
  var OFFLINE_MSG =
    'Coworkly AI is offline right now (maintenance or restart). Questions are paused — try again shortly, or WhatsApp +91 98613 25389.';

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') n.className = attrs[k];
        else if (k === 'text') n.textContent = attrs[k];
        else if (k === 'html') n.innerHTML = attrs[k];
        else n.setAttribute(k, attrs[k]);
      });
    }
    (kids || []).forEach(function (c) {
      if (c == null) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanUrl(u) {
    var url = String(u || '').trim();
    url = url.replace(/^https?:\/(?!\/)/i, 'https://'); // https//x -> https://x
    url = url.replace(/[\]\)\[]+$/g, '');
    url = url.replace(/^[\[\(]+/g, '');
    url = url.replace(/[.,;!?]+$/g, '');
    if (/^www\./i.test(url)) url = 'https://' + url;
    return url;
  }

  function bestUrlFromBlob(blob) {
    var urls = blob.match(/https?:\/\/[^\s\]\)]+/gi) || [];
    if (!urls.length) {
      var www = blob.match(/www\.[^\s\]\)\[]+/gi);
      if (www && www[0]) return cleanUrl(www[0]);
      return null;
    }
    var cleaned = urls.map(cleanUrl).filter(Boolean);
    cleaned.sort(function (a, b) {
      return b.length - a.length;
    });
    return cleaned[0] || null;
  }

  /** Flatten broken/nested markdown links the model sometimes emits. */
  function normalizeAnswerText(text) {
    var s = String(text || '').replace(/\r\n/g, '\n');
    s = s.replace(/https?:\/(?!\/)/gi, 'https://');

    // Collapse nested/broken markdown link blobs:
    // [[www.x](https://x/](https://x](https://x/)) -> https://x/
    s = s.replace(
      /!?\[+[^\n\]]{0,120}?\]?\(+(?:https?:\/\/|www\.)[^\n]+?\)+/gi,
      function (blob) {
        return bestUrlFromBlob(blob) || blob;
      }
    );

    // Proper [label](url) -> url
    var prev = '';
    var guard = 0;
    while (s !== prev && guard < 8) {
      prev = s;
      guard += 1;
      s = s.replace(/!?\[([^\]]*)]\((https?:\/\/[^)\s]+)\)/gi, function (_, label, url) {
        return cleanUrl(url);
      });
      s = s.replace(/\[+(https?:\/\/[^\]\s]+)\]+/gi, function (_, url) {
        return cleanUrl(url);
      });
      s = s.replace(/\[+(www\.[^\]\s]+)\]+/gi, function (_, url) {
        return cleanUrl(url);
      });
    }

    // Leftover bracket runs glued to URLs
    s = s.replace(/[(\[]+(https?:\/\/[^)\]\s]+)[)\]]+/gi, function (_, url) {
      return cleanUrl(url);
    });
    // Deduplicate accidental back-to-back identical URLs
    s = s.replace(/(https?:\/\/[^\s]+)(\s*\1)+/gi, '$1');
    return s;
  }

  function makeLink(href, label) {
    var h = cleanUrl(href);
    var lab = label || h;
    if (!/^https?:\/\//i.test(h) && !/^tel:/i.test(h)) return escapeHtml(lab);
    return (
      '<a class="cw-link" href="' +
      escapeHtml(h) +
      '" target="_blank" rel="noopener noreferrer">' +
      escapeHtml(lab) +
      '</a>'
    );
  }

  function linkifyEscaped(s) {
    // s is HTML-escaped plain text (may include <strong> etc. already)
    // Protect existing tags
    var parts = [];
    var out = s.replace(/(<[^>]+>)/g, function (tag) {
      parts.push(tag);
      return '\u0000' + (parts.length - 1) + '\u0000';
    });
    out = out.replace(
      /(https?:\/\/[^\s<]+)|(www\.[^\s<]+)|(\+91[\s\-]?[0-9]{5}[\s\-]?[0-9]{5})/gi,
      function (m) {
        if (/^\+91/.test(m)) {
          var tel = 'tel:' + m.replace(/[\s\-]/g, '');
          return makeLink(tel, m);
        }
        var href = cleanUrl(m);
        var label = href.replace(/^https?:\/\//i, '');
        return makeLink(href, label);
      }
    );
    out = out.replace(/\u0000(\d+)\u0000/g, function (_, i) {
      return parts[Number(i)] || '';
    });
    return out;
  }

  function formatInline(rawLine) {
    // Work on unescaped text: pull markdown links first into placeholders
    var s = String(rawLine || '');
    var held = [];
    s = s.replace(/!?\[([^\]]*)]\((https?:\/\/[^)\s]+)\)/gi, function (_, label, url) {
      held.push(makeLink(url, label && label.trim() ? label.trim() : cleanUrl(url)));
      return '\u0001' + (held.length - 1) + '\u0001';
    });
    s = escapeHtml(s);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*(?!\s)(.+?)(?!\s)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = linkifyEscaped(s);
    s = s.replace(/\u0001(\d+)\u0001/g, function (_, i) {
      return held[Number(i)] || '';
    });
    return s;
  }

  /** Safe rich text for chat answers: links, bold/italic, lists, paragraphs. */
  function formatMessageHtml(text) {
    var raw = normalizeAnswerText(text).trim();
    if (!raw) return '';
    var lines = raw.split('\n');
    var html = [];
    var listItems = [];

    function flushList() {
      if (!listItems.length) return;
      html.push('<ul class="cw-list">' + listItems.join('') + '</ul>');
      listItems = [];
    }

    lines.forEach(function (line) {
      var trimmed = line.trim();
      if (!trimmed) {
        flushList();
        html.push('<div class="cw-gap"></div>');
        return;
      }
      var bullet = trimmed.match(/^([-•*]|\d+\.)\s+(.+)$/);
      if (bullet) {
        listItems.push('<li>' + formatInline(bullet[2]) + '</li>');
        return;
      }
      flushList();
      var labeled = trimmed.match(/^([A-Za-z][A-Za-z0-9 /&+]{1,40}):\s+(.+)$/);
      if (labeled) {
        html.push(
          '<p class="cw-p"><span class="cw-label">' +
            escapeHtml(labeled[1]) +
            ':</span> ' +
            formatInline(labeled[2]) +
            '</p>'
        );
        return;
      }
      html.push('<p class="cw-p">' + formatInline(trimmed) + '</p>');
    });
    flushList();
    return html.join('');
  }

  function loadState() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch (e) {
      return null;
    }
  }
  function saveState(s) {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch (e) {}
  }
  function idle(fn, timeout) {
    if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: timeout || 1500 });
    else setTimeout(fn, 1);
  }
  function isDesktop() {
    try {
      return window.matchMedia(DESKTOP_MQ).matches;
    } catch (e) {
      return window.innerWidth >= 768;
    }
  }
  function warmApi() {
    if (window.__cwApiWarmed) return;
    window.__cwApiWarmed = true;
    try {
      fetch(HEALTH_URL, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        keepalive: true,
      }).catch(function () {});
    } catch (e) {}
  }

  function start() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', start, { once: true });
      return;
    }

    var state = loadState() || { open: false, session_id: null, name: '', pending: null };
    var pendingQuestion = state.pending || null;
    var idleNudgeTimer = null;
    var idleEndTimer = null;
    var idleResetTimer = null;
    var idleNudged = false;
    var chatEnded = false;
    var agentOnline = true;
    var healthTimer = null;
    var offlineBannerShown = false;

    var root = document.getElementById('cw-chat-root');
    var launcher = document.getElementById('cw-chat-boot-btn');
    if (!root) {
      root = el('div', { id: 'cw-chat-root', className: 'cw-chat-root' });
      document.body.appendChild(root);
    } else {
      root.className = 'cw-chat-root';
    }
    // Keep chat above site chrome / custom cursor stacking
    document.body.appendChild(root);

    if (!launcher) {
      launcher = el('button', {
        type: 'button',
        id: 'cw-chat-boot-btn',
        className: 'cw-chat-launcher',
        'aria-label': 'Open Coworkly chat',
        text: 'Chat with us',
      });
      root.appendChild(launcher);
    } else {
      launcher.className = 'cw-chat-launcher';
      launcher.setAttribute('aria-label', 'Open Coworkly chat');
      if (!launcher.textContent) launcher.textContent = 'Chat with us';
      if (launcher.parentNode !== root) root.appendChild(launcher);
    }

    var panel = el('div', { className: 'cw-chat-panel', role: 'dialog', 'aria-label': 'Coworkly chat' });
    panel.hidden = true;

    var header = el('div', { className: 'cw-chat-header' });
    var brandLogo = el('img', {
      className: 'cw-chat-brand-logo',
      src: BRAND_LOGO,
      alt: 'Coworkly',
      decoding: 'async',
    });
    var headerActions = el('div', { className: 'cw-chat-header-actions' });
    var switchBtn = el('button', {
      type: 'button',
      className: 'cw-chat-switch',
      text: 'Logout',
      title: 'Log out of this chat session',
    });
    switchBtn.hidden = true;
    var closeBtn = el('button', { type: 'button', className: 'cw-chat-close', 'aria-label': 'Close', text: '×' });
    headerActions.appendChild(switchBtn);
    headerActions.appendChild(closeBtn);
    var headerTop = el('div', { className: 'cw-chat-header-top' }, [brandLogo, headerActions]);

    var agentAvatar = el('img', {
      className: 'cw-chat-agent-icon',
      src: AGENT_ICON,
      alt: '',
      width: '22',
      height: '22',
      decoding: 'async',
    });
    var aiLink = el('a', {
      className: 'cw-chat-ai-link',
      href: AI_URL,
      target: '_blank',
      rel: 'noopener noreferrer',
      title: 'Open Coworkly AI',
      text: 'Coworkly AI',
    });
    var liveLabel = el('span', { className: 'cw-chat-live', text: 'Checking…' });
    var headerMeta = el('div', { className: 'cw-chat-header-meta' });
    headerMeta.appendChild(agentAvatar);
    headerMeta.appendChild(liveLabel);
    headerMeta.appendChild(el('span', { className: 'cw-chat-meta-sep', text: '·', 'aria-hidden': 'true' }));
    headerMeta.appendChild(document.createTextNode('powered by '));
    headerMeta.appendChild(aiLink);

    header.appendChild(headerTop);
    header.appendChild(headerMeta);

    var body = el('div', { className: 'cw-chat-body' });
    var offlineBanner = el('div', {
      className: 'cw-offline-banner',
      text: OFFLINE_MSG,
      role: 'status',
    });
    offlineBanner.hidden = true;
    var gate = el('form', { className: 'cw-chat-gate cw-gate-card' });
    gate.hidden = true;
    var resume = el('div', { className: 'cw-chat-resume' });
    resume.hidden = true;
    var thread = el('div', { className: 'cw-chat-thread' });
    var composer = el('form', { className: 'cw-chat-composer' });
    var err = el('p', { className: 'cw-chat-err' });
    err.hidden = true;

    var nameIn = el('input', { type: 'text', name: 'name', required: 'required', maxlength: '80', placeholder: 'Your name', autocomplete: 'name' });
    var phoneIn = el('input', { type: 'tel', name: 'phone', required: 'required', maxlength: '20', placeholder: 'Mobile number', autocomplete: 'tel' });
    var emailIn = el('input', { type: 'email', name: 'email', required: 'required', maxlength: '120', placeholder: 'Email', autocomplete: 'email' });
    var agreeCb = el('input', { type: 'checkbox', id: 'cw-agree', required: 'required' });

    gate.appendChild(el('p', { className: 'cw-chat-lead', text: 'Before I answer, share your details so we can follow up if needed.' }));
    gate.appendChild(nameIn);
    gate.appendChild(phoneIn);
    gate.appendChild(emailIn);
    var agreeLabel = el('label', { className: 'cw-chat-check' });
    agreeLabel.appendChild(agreeCb);
    agreeLabel.appendChild(document.createTextNode(' I agree to the '));
    agreeLabel.appendChild(el('a', { href: LEGAL + '/terms.html', target: '_blank', rel: 'noopener', text: 'Terms & Conditions' }));
    agreeLabel.appendChild(document.createTextNode(', '));
    agreeLabel.appendChild(el('a', { href: LEGAL + '/privacy.html', target: '_blank', rel: 'noopener', text: 'Privacy Policy' }));
    agreeLabel.appendChild(document.createTextNode(' and '));
    agreeLabel.appendChild(el('a', { href: LEGAL + '/notice.html', target: '_blank', rel: 'noopener', text: 'DPDP Consent Notice' }));
    agreeLabel.appendChild(document.createTextNode('.'));
    gate.appendChild(agreeLabel);
    var startBtn = el('button', { type: 'submit', className: 'cw-chat-primary', text: 'Continue' });
    gate.appendChild(startBtn);

    var resumeMsg = el('p', { className: 'cw-chat-lead', text: '' });
    var continueBtn = el('button', { type: 'button', className: 'cw-chat-primary', text: 'Continue chat' });
    var reLoginBtn = el('button', { type: 'button', className: 'cw-chat-secondary', text: 'Login again' });
    resume.appendChild(resumeMsg);
    resume.appendChild(continueBtn);
    resume.appendChild(reLoginBtn);

    var msgIn = el('input', { type: 'text', name: 'q', maxlength: '1200', placeholder: 'Ask about Coworkly…', autocomplete: 'off' });
    var sendBtn = el('button', { type: 'submit', className: 'cw-chat-send', text: 'Send' });
    composer.appendChild(msgIn);
    composer.appendChild(sendBtn);

    body.appendChild(offlineBanner);
    body.appendChild(resume);
    body.appendChild(thread);
    body.appendChild(gate);
    body.appendChild(composer);
    body.appendChild(err);
    panel.appendChild(header);
    panel.appendChild(body);
    root.insertBefore(panel, launcher);

    function showErr(t) {
      if (!t) {
        err.hidden = true;
        err.textContent = '';
        return;
      }
      err.hidden = false;
      err.textContent = t;
    }

    function clearThread() {
      while (thread.firstChild) thread.removeChild(thread.firstChild);
    }

    function applyOnlineUi() {
      root.classList.toggle('cw-offline', !agentOnline);
      liveLabel.className = agentOnline ? 'cw-chat-live' : 'cw-chat-live cw-is-offline';
      liveLabel.textContent = agentOnline ? 'Agent is live' : 'Agent offline';
      if (launcher) {
        launcher.textContent = agentOnline ? 'Chat with us' : 'Chat offline';
        launcher.classList.toggle('cw-launcher-offline', !agentOnline);
      }
      offlineBanner.hidden = agentOnline;
      msgIn.disabled = !agentOnline || chatEnded;
      sendBtn.disabled = !agentOnline || chatEnded;
      nameIn.disabled = !agentOnline;
      phoneIn.disabled = !agentOnline;
      emailIn.disabled = !agentOnline;
      agreeCb.disabled = !agentOnline;
      startBtn.disabled = !agentOnline;
      if (!agentOnline) {
        msgIn.placeholder = 'Agent offline — questions paused';
        clearIdleTimers();
      } else {
        msgIn.placeholder = 'Ask about Coworkly…';
        if (!chatEnded) touchActivity();
      }
    }

    function setAgentOnline(online) {
      var next = !!online;
      var changed = next !== agentOnline;
      agentOnline = next;
      applyOnlineUi();
      if (!agentOnline && changed && !offlineBannerShown && !thread.hidden) {
        offlineBannerShown = true;
        addBubble('assistant', OFFLINE_MSG, 'cw-nudge');
      }
      if (agentOnline) offlineBannerShown = false;
    }

    function checkHealth() {
      return fetch(HEALTH_URL, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
      })
        .then(function (r) {
          return r
            .json()
            .then(function (d) {
              var ok = !!(r.ok && d && d.ok && d.status === 'live');
              setAgentOnline(ok);
              return ok;
            })
            .catch(function () {
              setAgentOnline(false);
              return false;
            });
        })
        .catch(function () {
          setAgentOnline(false);
          return false;
        });
    }

    function startHealthPolling() {
      if (healthTimer) clearInterval(healthTimer);
      checkHealth();
      healthTimer = setInterval(checkHealth, HEALTH_POLL_MS);
    }

    function playNotifySound() {
      try {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        var ctx = new Ctx();
        var now = ctx.currentTime;
        function tone(freq, start, dur) {
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'sine';
          o.frequency.value = freq;
          g.gain.setValueAtTime(0.0001, now + start);
          g.gain.exponentialRampToValueAtTime(0.1, now + start + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(now + start);
          o.stop(now + start + dur + 0.02);
        }
        tone(880, 0, 0.16);
        tone(1174.7, 0.18, 0.22);
        setTimeout(function () {
          try { ctx.close(); } catch (e) {}
        }, 600);
      } catch (e) {}
    }

    function clearIdleTimers() {
      if (idleNudgeTimer) clearTimeout(idleNudgeTimer);
      if (idleEndTimer) clearTimeout(idleEndTimer);
      if (idleResetTimer) clearTimeout(idleResetTimer);
      idleNudgeTimer = null;
      idleEndTimer = null;
      idleResetTimer = null;
    }

    function touchActivity() {
      if (chatEnded) return;
      idleNudged = false;
      clearIdleTimers();
      idleNudgeTimer = setTimeout(onIdleNudge, IDLE_NUDGE_MS);
    }

    function onIdleNudge() {
      if (chatEnded || thread.hidden) return;
      idleNudged = true;
      if (panel.hidden) setOpen(true);
      addBubble(
        'assistant',
        'Still there? Anything else you’d like to ask about Coworkly?',
        'cw-nudge'
      );
      playNotifySound();
      idleEndTimer = setTimeout(onIdleEnd, IDLE_END_MS);
    }

    function onIdleEnd() {
      if (chatEnded) return;
      chatEnded = true;
      clearIdleTimers();
      if (panel.hidden) setOpen(true);
      addBubble(
        'assistant',
        'Thank you for chatting with Coworkly. Have a great day — start a new chat anytime.',
        'cw-nudge'
      );
      playNotifySound();
      state.session_id = null;
      state.name = '';
      state.pending = null;
      pendingQuestion = null;
      saveState(state);
      composer.hidden = true;
      composer.classList.add('cw-hidden');
      gate.hidden = true;
      gate.classList.add('cw-hidden');
      switchBtn.hidden = true;
      idleResetTimer = setTimeout(function () {
        chatEnded = false;
        enterGuestChat();
        touchActivity();
      }, IDLE_RESET_MS);
    }

    function addBubble(role, text, extraClass) {
      if (role === 'assistant') {
        var row = el('div', { className: 'cw-msg cw-msg-assistant' });
        row.appendChild(
          el('img', {
            className: 'cw-msg-avatar',
            src: AGENT_ICON,
            alt: '',
            width: '22',
            height: '22',
            decoding: 'async',
          })
        );
        var cls = 'cw-bubble cw-assistant cw-rich' + (extraClass ? ' ' + extraClass : '');
        row.appendChild(el('div', { className: cls, html: formatMessageHtml(text) }));
        thread.appendChild(row);
        thread.scrollTop = thread.scrollHeight;
        return row;
      }
      // User bubbles: keep plain text but still linkify URLs/phones
      var userHtml = formatInline(escapeHtml(String(text || '')));
      var b = el('div', {
        className: 'cw-bubble cw-' + role + ' cw-rich' + (extraClass ? ' ' + extraClass : ''),
        html: userHtml,
      });
      thread.appendChild(b);
      thread.scrollTop = thread.scrollHeight;
      return b;
    }

    function setOpen(v) {
      state.open = !!v;
      panel.hidden = !v;
      launcher.hidden = !!v;
      // Ensure widget is last in body so it wins hit-testing vs site chrome
      if (v && root.parentNode === document.body) document.body.appendChild(root);
      saveState(state);
      if (v) {
        warmApi();
        checkHealth();
        // Restore native cursor inside chat (site uses cursor:none + custom ring)
        document.body.classList.add('cw-chat-open');
        if (!chatEnded && agentOnline) touchActivity();
        setTimeout(function () {
          try {
            if (agentOnline) msgIn.focus();
          } catch (e) {}
        }, 40);
      } else {
        document.body.classList.remove('cw-chat-open');
      }
    }

    function showResume(name) {
      resume.hidden = false;
      resume.classList.remove('cw-hidden');
      thread.hidden = true;
      thread.classList.add('cw-hidden');
      gate.hidden = true;
      gate.classList.add('cw-hidden');
      composer.hidden = true;
      composer.classList.add('cw-hidden');
      switchBtn.hidden = true;
      resumeMsg.textContent =
        'Welcome back' + (name ? ', ' + name : '') + '. Continue your previous chat, or login again with new details.';
    }

    function enterGuestChat() {
      resume.hidden = true;
      resume.classList.add('cw-hidden');
      thread.hidden = false;
      thread.classList.remove('cw-hidden');
      gate.hidden = true;
      gate.classList.add('cw-hidden');
      composer.hidden = false;
      composer.classList.remove('cw-hidden');
      switchBtn.hidden = true;
      clearThread();
      addBubble('assistant', GREETING, 'cw-greeting');
      pendingQuestion = null;
      state.pending = null;
      saveState(state);
    }

    function enterLoggedInChat(messages, welcome) {
      resume.hidden = true;
      resume.classList.add('cw-hidden');
      thread.hidden = false;
      thread.classList.remove('cw-hidden');
      gate.hidden = true;
      gate.classList.add('cw-hidden');
      composer.hidden = false;
      composer.classList.remove('cw-hidden');
      switchBtn.hidden = false;
      clearThread();
      if (messages && messages.length) {
        messages.forEach(function (m) {
          addBubble(m.role, m.content);
        });
      } else if (welcome) {
        addBubble('assistant', welcome, 'cw-greeting');
      } else {
        addBubble('assistant', GREETING, 'cw-greeting');
      }
    }

    function showLeadGate() {
      gate.hidden = false;
      gate.classList.remove('cw-hidden');
      composer.hidden = true;
      composer.classList.add('cw-hidden');
      switchBtn.hidden = true;
      agreeCb.checked = false;
      showErr('');
      try { nameIn.focus(); } catch (e) {}
    }

    function resetToGuest() {
      chatEnded = false;
      clearIdleTimers();
      state.session_id = null;
      state.name = '';
      state.pending = null;
      pendingQuestion = null;
      saveState(state);
      showErr('');
      enterGuestChat();
      touchActivity();
    }

    function validateSession(sid) {
      return fetch(API + '/tools/rag_session.php?session_id=' + encodeURIComponent(sid), {
        method: 'GET',
        headers: { Accept: 'application/json' },
      }).then(function (r) {
        return r.json().then(function (d) {
          return { ok: r.ok, d: d };
        });
      });
    }

    var STATUS_STEPS = [
      { label: 'Thinking', after: 0 },
      { label: 'Searching Coworkly notes', after: 700 },
      { label: 'Analysing', after: 1800 },
      { label: 'Drafting reply', after: 3200 },
      { label: 'Almost ready', after: 5500 },
    ];

    function startStatusSteps() {
      var row = el('div', { className: 'cw-msg cw-msg-assistant' });
      row.appendChild(
        el('img', {
          className: 'cw-msg-avatar',
          src: AGENT_ICON,
          alt: '',
          width: '22',
          height: '22',
          decoding: 'async',
        })
      );
      var box = el('div', { className: 'cw-bubble cw-assistant cw-status', 'aria-live': 'polite' });
      var label = el('span', { className: 'cw-status-label', text: STATUS_STEPS[0].label });
      var dots = el('span', { className: 'cw-status-dots', 'aria-hidden': 'true' });
      box.appendChild(label);
      box.appendChild(dots);
      row.appendChild(box);
      thread.appendChild(row);
      thread.scrollTop = thread.scrollHeight;
      var timers = [];
      function setStep(i) {
        label.style.animation = 'none';
        void label.offsetWidth;
        label.textContent = STATUS_STEPS[i].label;
        label.style.animation = '';
        thread.scrollTop = thread.scrollHeight;
      }
      for (var i = 1; i < STATUS_STEPS.length; i++) {
        (function (idx) {
          timers.push(setTimeout(function () { setStep(idx); }, STATUS_STEPS[idx].after));
        })(i);
      }
      return {
        remove: function () {
          timers.forEach(clearTimeout);
          if (row.parentNode) row.parentNode.removeChild(row);
        },
      };
    }

    function askCoworkly(question) {
      if (!agentOnline) {
        showErr('Coworkly AI is offline. Please try again shortly.');
        return Promise.resolve();
      }
      sendBtn.disabled = true;
      msgIn.disabled = true;
      var status = startStatusSteps();
      return fetch(API + '/tools/rag_chat.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: state.session_id, message: question }),
      })
        .then(function (r) {
          return r.json().then(function (d) {
            return { ok: r.ok, d: d };
          });
        })
        .then(function (x) {
          status.remove();
          sendBtn.disabled = false;
          msgIn.disabled = false;
          if (agentOnline) {
            try { msgIn.focus(); } catch (e) {}
          }
          if (!x.ok || !x.d.ok) {
            var msg = (x.d && x.d.error) || 'Could not get an answer.';
            if (
              (x.d && x.d.status === 'maintenance') ||
              /maintenance|unavailable|busy|offline/i.test(msg)
            ) {
              setAgentOnline(false);
              showErr(msg);
              return;
            }
            if (/session/i.test(msg)) {
              showErr(msg);
              resetToGuest();
              return;
            }
            showErr(msg);
            return;
          }
          addBubble('assistant', x.d.answer);
          touchActivity();
        })
        .catch(function () {
          status.remove();
          sendBtn.disabled = false;
          msgIn.disabled = false;
          setAgentOnline(false);
          showErr('Coworkly AI is unreachable right now. Questions are paused.');
        });
    }

    var sessionRestored = false;

    /** After refresh: if lead session exists, open chat logged-in and ready to ask. */
    function restoreLoggedInSession() {
      if (!state.session_id) {
        enterGuestChat();
        if (isDesktop() || state.open) setOpen(true);
        return Promise.resolve(false);
      }

      setOpen(true);
      resume.hidden = true;
      resume.classList.add('cw-hidden');
      thread.hidden = false;
      thread.classList.remove('cw-hidden');
      gate.hidden = true;
      gate.classList.add('cw-hidden');
      composer.hidden = true;
      composer.classList.add('cw-hidden');
      switchBtn.hidden = true;
      clearThread();
      addBubble(
        'assistant',
        'Welcome back' + (state.name ? ', ' + state.name : '') + ' — loading your chat…',
        'cw-nudge'
      );

      return validateSession(state.session_id)
        .then(function (x) {
          if (!x.ok || !x.d.ok || !x.d.valid) {
            resetToGuest();
            return false;
          }
          state.session_id = x.d.session_id || state.session_id;
          state.name = x.d.name || state.name || '';
          state.open = true;
          saveState(state);
          enterLoggedInChat(
            x.d.messages && x.d.messages.length ? x.d.messages : null,
            'Welcome back' + (state.name ? ', ' + state.name : '') + '. ' + GREETING
          );
          sessionRestored = true;
          touchActivity();
          try {
            if (agentOnline) msgIn.focus();
          } catch (e) {}
          return true;
        })
        .catch(function () {
          // Keep local session; still open composer so they can retry
          enterLoggedInChat(null, 'Welcome back' + (state.name ? ', ' + state.name : '') + '. ' + GREETING);
          sessionRestored = true;
          return false;
        });
    }

    launcher.addEventListener('pointerenter', warmApi, { once: true });
    launcher.addEventListener('focus', warmApi, { once: true });
    launcher.addEventListener('click', function () {
      if (state.session_id && !sessionRestored) {
        restoreLoggedInSession();
        return;
      }
      if (!state.session_id && thread.childNodes.length === 0) enterGuestChat();
      setOpen(true);
    });
    closeBtn.addEventListener('click', function () {
      setOpen(false);
    });
    switchBtn.addEventListener('click', function () {
      if (window.confirm('Log out of Coworkly chat?')) {
        sessionRestored = false;
        resetToGuest();
        if (isDesktop()) setOpen(true);
        else setOpen(false);
      }
    });

    continueBtn.addEventListener('click', function () {
      restoreLoggedInSession();
    });
    reLoginBtn.addEventListener('click', function () {
      sessionRestored = false;
      resetToGuest();
    });

    msgIn.addEventListener('input', function () {
      touchActivity();
    });
    composer.addEventListener('submit', function (e) {
      e.preventDefault();
      if (chatEnded) return;
      if (!agentOnline) {
        showErr('Coworkly AI is offline. Questions are paused.');
        return;
      }
      showErr('');
      var q = msgIn.value.trim();
      if (!q) return;
      msgIn.value = '';
      addBubble('user', q);
      touchActivity();

      if (!state.session_id) {
        pendingQuestion = q;
        state.pending = q;
        saveState(state);
        addBubble('assistant', 'Happy to help — please share your name, mobile and email so I can answer.');
        showLeadGate();
        return;
      }
      askCoworkly(q);
    });

    gate.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!agentOnline) {
        showErr('Coworkly AI is offline. Please try again shortly.');
        return;
      }
      showErr('');
      if (!agreeCb.checked) {
        showErr('Please agree to the Terms & Conditions to continue.');
        return;
      }
      var q = pendingQuestion || state.pending;
      if (!q) {
        showErr('Please type your question first.');
        enterGuestChat();
        return;
      }
      startBtn.disabled = true;
      startBtn.textContent = 'Signing in…';
      warmApi();
      fetch(API + '/tools/rag_lead.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameIn.value.trim(),
          phone: phoneIn.value.trim(),
          email: emailIn.value.trim(),
          terms_agreed: true,
          dpdp_agreed: true,
        }),
      })
        .then(function (r) {
          return r.json().then(function (d) {
            return { ok: r.ok, d: d };
          });
        })
        .then(function (x) {
          startBtn.disabled = false;
          startBtn.textContent = 'Continue';
          if (!x.ok || !x.d.ok || !x.d.session_id) {
            showErr((x.d && x.d.error) || 'Could not start chat.');
            return;
          }
          state.session_id = x.d.session_id;
          state.name = nameIn.value.trim();
          state.pending = null;
          pendingQuestion = null;
          saveState(state);
          gate.hidden = true;
          gate.classList.add('cw-hidden');
          composer.hidden = false;
          composer.classList.remove('cw-hidden');
          switchBtn.hidden = false;
          askCoworkly(q);
        })
        .catch(function () {
          startBtn.disabled = false;
          startBtn.textContent = 'Continue';
          showErr('Network error. Please try again.');
        });
    });

    // Boot: logged-in users reopen ready to chat; guests follow desktop/mobile open rules
    restoreLoggedInSession().finally(function () {
      startHealthPolling();
    });
  }

  start();
})();
