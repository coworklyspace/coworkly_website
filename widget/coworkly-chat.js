/*! Coworkly.space site chatbot — UI self-hosted on coworkly.space, API on llm.coworkly.space */
(function () {
  'use strict';
  if (window.__cwSiteChatLoaded) return;
  window.__cwSiteChatLoaded = true;

  var API = 'https://llm.coworkly.space';
  var LEGAL = API + '/legal';
  var KEY = 'cw_site_chat_v1';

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
    if (window.requestIdleCallback) {
      window.requestIdleCallback(fn, { timeout: timeout || 1500 });
    } else {
      setTimeout(fn, 1);
    }
  }

  function warmApi() {
    if (window.__cwApiWarmed) return;
    window.__cwApiWarmed = true;
    try {
      // Touch TLS/DNS early without waiting for a chat turn
      fetch(API + '/tools/rag_session.php?session_id=warmup', {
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

    var state = loadState() || { open: false, session_id: null, name: '' };

    // Reuse instant boot shell from inline head snippet when present
    var root = document.getElementById('cw-chat-root');
    var launcher = document.getElementById('cw-chat-boot-btn');
    if (!root) {
      root = el('div', { id: 'cw-chat-root', className: 'cw-chat-root' });
      document.body.appendChild(root);
    } else {
      root.className = 'cw-chat-root';
    }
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

    // Build panel after launcher is on screen (next frame)
    var panel = el('div', { className: 'cw-chat-panel' });
    panel.hidden = true;

    var header = el('div', { className: 'cw-chat-header' });
    var headerText = el('div', null, [
      el('strong', { text: 'Coworkly' }),
      el('span', { className: 'cw-chat-sub', text: 'Ask about our space · powered by COWORKLY AI' }),
    ]);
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
    header.appendChild(headerText);
    header.appendChild(headerActions);

    var body = el('div', { className: 'cw-chat-body' });
    var gate = el('form', { className: 'cw-chat-gate' });
    var resume = el('div', { className: 'cw-chat-resume' });
    resume.hidden = true;
    var thread = el('div', { className: 'cw-chat-thread' });
    thread.hidden = true;
    var composer = el('form', { className: 'cw-chat-composer' });
    composer.hidden = true;
    var err = el('p', { className: 'cw-chat-err' });
    err.hidden = true;

    var nameIn = el('input', { type: 'text', name: 'name', required: 'required', maxlength: '80', placeholder: 'Your name', autocomplete: 'name' });
    var phoneIn = el('input', { type: 'tel', name: 'phone', required: 'required', maxlength: '20', placeholder: 'Phone number', autocomplete: 'tel' });
    var emailIn = el('input', { type: 'email', name: 'email', required: 'required', maxlength: '120', placeholder: 'Email', autocomplete: 'email' });
    var agreeCb = el('input', { type: 'checkbox', id: 'cw-agree', required: 'required' });

    gate.appendChild(el('p', { className: 'cw-chat-lead', text: 'Tell us a bit about you to start. We’ll use this only to help with your Coworkly questions.' }));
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

    var startBtn = el('button', { type: 'submit', className: 'cw-chat-primary', text: 'Start chat' });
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

    body.appendChild(gate);
    body.appendChild(resume);
    body.appendChild(thread);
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

    function addBubble(role, text) {
      var b = el('div', { className: 'cw-bubble cw-' + role, text: text });
      thread.appendChild(b);
      thread.scrollTop = thread.scrollHeight;
    }

    function setOpen(v) {
      state.open = !!v;
      panel.hidden = !v;
      launcher.hidden = !!v;
      saveState(state);
      if (v) warmApi();
    }

    function showOnlyGate() {
      gate.hidden = false;
      resume.hidden = true;
      thread.hidden = true;
      composer.hidden = true;
      switchBtn.hidden = true;
    }

    function showOnlyResume(name) {
      gate.hidden = true;
      resume.hidden = false;
      thread.hidden = true;
      composer.hidden = true;
      switchBtn.hidden = true;
      resumeMsg.textContent =
        'Welcome back' + (name ? ', ' + name : '') + '. Continue your previous chat, or login again with new details.';
    }

    function enterChatMode() {
      gate.hidden = true;
      resume.hidden = true;
      thread.hidden = false;
      composer.hidden = false;
      switchBtn.hidden = false;
      gate.classList.add('cw-hidden');
      resume.classList.add('cw-hidden');
      thread.classList.remove('cw-hidden');
      composer.classList.remove('cw-hidden');
    }

    function showGateFresh() {
      showOnlyGate();
      gate.classList.remove('cw-hidden');
      resume.classList.add('cw-hidden');
      thread.classList.add('cw-hidden');
      composer.classList.add('cw-hidden');
      agreeCb.checked = false;
    }

    function resetToLogin() {
      state.session_id = null;
      state.name = '';
      clearThread();
      showErr('');
      saveState(state);
      showGateFresh();
    }

    function startChatUI(sessionId, name, welcome, messages) {
      state.session_id = sessionId;
      state.name = name || '';
      saveState(state);
      clearThread();
      enterChatMode();
      if (messages && messages.length) {
        messages.forEach(function (m) {
          addBubble(m.role, m.content);
        });
      } else if (welcome) {
        addBubble('assistant', welcome);
      }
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

    // Local UI first — network session check only when idle / first open
    if (state.session_id) {
      showOnlyResume(state.name || '');
      gate.classList.add('cw-hidden');
      resume.classList.remove('cw-hidden');
      thread.classList.add('cw-hidden');
      composer.classList.add('cw-hidden');
    } else {
      showGateFresh();
    }

    var sessionChecked = false;
    function checkSessionIdle() {
      if (sessionChecked || !state.session_id) return;
      sessionChecked = true;
      validateSession(state.session_id)
        .then(function (x) {
          if (!x.ok || !x.d.ok || !x.d.valid) {
            resetToLogin();
            return;
          }
          state.name = x.d.name || state.name || '';
          saveState(state);
          showOnlyResume(state.name);
          state._messages = x.d.messages || [];
        })
        .catch(function () {});
    }

    launcher.addEventListener('pointerenter', warmApi, { once: true });
    launcher.addEventListener('focus', warmApi, { once: true });
    launcher.addEventListener('click', function () {
      checkSessionIdle();
      setOpen(true);
    });
    closeBtn.addEventListener('click', function () {
      setOpen(false);
    });
    switchBtn.addEventListener('click', function () {
      if (window.confirm('Log out of Coworkly chat?')) resetToLogin();
    });
    continueBtn.addEventListener('click', function () {
      if (!state.session_id) {
        resetToLogin();
        return;
      }
      continueBtn.disabled = true;
      continueBtn.textContent = 'Loading…';
      validateSession(state.session_id)
        .then(function (x) {
          continueBtn.disabled = false;
          continueBtn.textContent = 'Continue chat';
          if (!x.ok || !x.d.ok || !x.d.valid) {
            showErr((x.d && x.d.error) || 'Session expired. Please login again.');
            resetToLogin();
            return;
          }
          startChatUI(
            x.d.session_id,
            x.d.name || state.name,
            'Welcome back' + (x.d.name ? ', ' + x.d.name : '') + '. Ask anything about Coworkly.',
            x.d.messages && x.d.messages.length ? x.d.messages : null
          );
        })
        .catch(function () {
          continueBtn.disabled = false;
          continueBtn.textContent = 'Continue chat';
          showErr('Network error. Please try again.');
        });
    });
    reLoginBtn.addEventListener('click', function () {
      resetToLogin();
    });

    if (state.open) setOpen(true);
    idle(checkSessionIdle, 2000);

    gate.addEventListener('submit', function (e) {
      e.preventDefault();
      showErr('');
      if (!agreeCb.checked) {
        showErr('Please agree to the Terms & Conditions to continue.');
        return;
      }
      startBtn.disabled = true;
      startBtn.textContent = 'Starting…';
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
          startBtn.textContent = 'Start chat';
          if (!x.ok || !x.d.ok || !x.d.session_id) {
            showErr((x.d && x.d.error) || 'Could not start chat.');
            return;
          }
          startChatUI(x.d.session_id, nameIn.value.trim(), x.d.message || 'Ask anything about Coworkly.', null);
        })
        .catch(function () {
          startBtn.disabled = false;
          startBtn.textContent = 'Start chat';
          showErr('Network error. Please try again.');
        });
    });

    var STATUS_STEPS = [
      { label: 'Thinking', after: 0 },
      { label: 'Searching Coworkly notes', after: 700 },
      { label: 'Analysing', after: 1800 },
      { label: 'Drafting reply', after: 3200 },
      { label: 'Almost ready', after: 5500 },
    ];

    function startStatusSteps() {
      var box = el('div', { className: 'cw-bubble cw-assistant cw-status', 'aria-live': 'polite' });
      var label = el('span', { className: 'cw-status-label', text: STATUS_STEPS[0].label });
      var dots = el('span', { className: 'cw-status-dots', 'aria-hidden': 'true' });
      dots.appendChild(el('i'));
      dots.appendChild(el('i'));
      dots.appendChild(el('i'));
      box.appendChild(label);
      box.appendChild(dots);
      thread.appendChild(box);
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
        el: box,
        stop: function () {
          timers.forEach(clearTimeout);
          timers = [];
        },
        remove: function () {
          this.stop();
          if (box.parentNode) box.parentNode.removeChild(box);
        },
      };
    }

    composer.addEventListener('submit', function (e) {
      e.preventDefault();
      showErr('');
      var q = msgIn.value.trim();
      if (!q || !state.session_id) return;
      msgIn.value = '';
      addBubble('user', q);
      sendBtn.disabled = true;
      msgIn.disabled = true;
      var status = startStatusSteps();

      fetch(API + '/tools/rag_chat.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: state.session_id, message: q }),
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
          msgIn.focus();
          if (!x.ok || !x.d.ok) {
            var msg = (x.d && x.d.error) || 'Could not get an answer.';
            if (/session/i.test(msg)) {
              showErr(msg);
              resetToLogin();
              return;
            }
            showErr(msg);
            return;
          }
          addBubble('assistant', x.d.answer);
        })
        .catch(function () {
          status.remove();
          sendBtn.disabled = false;
          msgIn.disabled = false;
          showErr('Network error. Please try again.');
        });
    });
  }

  start();
})();
