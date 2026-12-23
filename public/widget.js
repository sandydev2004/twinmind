/**
 * TwinMind AI Embeddable Chat Widget
 * Usage:
 *   <script src="https://YOUR_DOMAIN/widget.js" data-bot-id="YOUR_PUBLIC_BOT_ID" async></script>
 *
 * Uses Shadow DOM for complete CSS isolation on any host website.
 */
(function () {
  "use strict";

  var scriptEl = document.currentScript;
  if (!scriptEl) {
    var scripts = document.querySelectorAll("script[data-bot-id]");
    scriptEl = scripts[scripts.length - 1];
  }
  if (!scriptEl) return;

  var botId = scriptEl.getAttribute("data-bot-id");
  if (!botId) return;

  var baseUrl;
  try {
    baseUrl = new URL(scriptEl.src, window.location.href).origin;
  } catch (e) {
    baseUrl = window.location.origin;
  }

  var existingHost = document.getElementById("twinmind-widget-root-" + botId);
  if (existingHost) return;

  var storageKey = "twinmind_session_" + botId;
  var sessionId;
  try {
    sessionId = localStorage.getItem(storageKey);
    if (!sessionId) {
      sessionId =
        "tm_" +
        (window.crypto && window.crypto.randomUUID
          ? window.crypto.randomUUID()
          : Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem(storageKey, sessionId);
    }
  } catch (e) {
    sessionId = "tm_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  var host = document.createElement("div");
  host.id = "twinmind-widget-root-" + botId;
  document.body.appendChild(host);
  var shadow = host.attachShadow({ mode: "open" });

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    try {
      var parsed = new URL(url);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
      return "";
    } catch (e) {
      return "";
    }
  }

  fetch(baseUrl + "/api/widget/" + encodeURIComponent(botId) + "/config", {
    method: "GET",
    mode: "cors",
  })
    .then(function (res) {
      if (!res.ok) throw new Error("Widget config unavailable");
      return res.json();
    })
    .then(function (config) {
      if (!config || config.active === false) return;
      mountWidget(config);
    })
    .catch(function (err) {
      if (window.console && console.warn) {
        console.warn("[TwinMind AI] Could not load chatbot widget:", err.message);
      }
    });

  function mountWidget(cfg) {
    var color = /^#[0-9a-fA-F]{6}$/.test(cfg.primary_color) ? cfg.primary_color : "#2563eb";
    var isLeft = cfg.position === "bottom-left";
    var sideCss = isLeft ? "left: 20px;" : "right: 20px;";
    var isOpen = false;
    var showLeadForm = false;
    var isSending = false;

    var messages = [
      {
        role: "assistant",
        content: cfg.welcome_message || "Hi! Ask me anything about our business.",
        sources: [],
      },
    ];

    var style = document.createElement("style");
    style.textContent =
      ":host{all:initial;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}" +
      ".tm-launcher{position:fixed;bottom:20px;" + sideCss + "z-index:2147483000;width:58px;height:58px;border-radius:999px;border:none;cursor:pointer;background:" + color + ";color:#fff;box-shadow:0 12px 32px rgba(2,6,23,.45);display:flex;align-items:center;justify-content:center;transition:transform .18s ease,box-shadow .18s ease;}" +
      ".tm-launcher:hover{transform:translateY(-2px) scale(1.04);box-shadow:0 16px 38px rgba(2,6,23,.55);}" +
      ".tm-panel{position:fixed;bottom:90px;" + sideCss + "z-index:2147483000;width:380px;max-width:calc(100vw - 24px);height:560px;max-height:calc(100vh - 110px);background:#0b1222;color:#f8fafc;border:1px solid rgba(148,163,184,.2);border-radius:18px;box-shadow:0 24px 64px rgba(2,6,23,.7);display:flex;flex-direction:column;overflow:hidden;opacity:0;transform:translateY(14px) scale(.97);pointer-events:none;transition:opacity .2s ease,transform .2s ease;}" +
      ".tm-panel.open{opacity:1;transform:translateY(0) scale(1);pointer-events:auto;}" +
      ".tm-header{padding:14px 16px;background:linear-gradient(135deg," + color + ",#0f172a);display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid rgba(255,255,255,.1);}" +
      ".tm-title{font-size:15px;font-weight:700;margin:0;color:#fff;}" +
      ".tm-sub{font-size:12px;color:rgba(255,255,255,.8);margin:2px 0 0;}" +
      ".tm-close{background:rgba(255,255,255,.14);border:none;color:#fff;width:30px;height:30px;border-radius:8px;cursor:pointer;font-size:16px;line-height:1;}" +
      ".tm-messages{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:#070d1a;}" +
      ".tm-msg{max-width:86%;padding:10px 13px;border-radius:14px;font-size:13.5px;line-height:1.5;word-wrap:break-word;white-space:pre-wrap;}" +
      ".tm-msg.assistant{align-self:flex-start;background:#131f38;color:#e2e8f0;border:1px solid rgba(148,163,184,.16);border-bottom-left-radius:4px;}" +
      ".tm-msg.user{align-self:flex-end;background:" + color + ";color:#fff;border-bottom-right-radius:4px;}" +
      ".tm-msg.error{align-self:flex-start;background:rgba(127,29,29,.45);color:#fecaca;border:1px solid rgba(248,113,113,.35);}" +
      ".tm-sources{margin-top:8px;padding-top:6px;border-top:1px solid rgba(148,163,184,.15);display:flex;flex-wrap:wrap;gap:6px;}" +
      ".tm-source{font-size:11px;color:#93c5fd;text-decoration:none;background:rgba(37,99,235,.15);padding:3px 7px;border-radius:6px;border:1px solid rgba(59,130,246,.28);}" +
      ".tm-source:hover{text-decoration:underline;}" +
      ".tm-suggestions{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;}" +
      ".tm-chip{background:#111c33;border:1px solid rgba(59,130,246,.32);color:#bfdbfe;border-radius:999px;padding:6px 11px;font-size:12px;cursor:pointer;text-align:left;}" +
      ".tm-chip:hover{background:#1a294a;}" +
      ".tm-lead-box{padding:12px 14px;background:#0f172a;border-top:1px solid rgba(148,163,184,.18);display:flex;flex-direction:column;gap:8px;}" +
      ".tm-input{width:100%;box-sizing:border-box;background:#070d1a;border:1px solid rgba(148,163,184,.28);border-radius:9px;color:#f8fafc;padding:8px 10px;font-size:13px;outline:none;}" +
      ".tm-input:focus{border-color:" + color + ";}" +
      ".tm-consent{display:flex;gap:8px;align-items:flex-start;font-size:11px;color:#cbd5e1;line-height:1.4;}" +
      ".tm-lead-actions{display:flex;gap:8px;}" +
      ".tm-btn{background:" + color + ";color:#fff;border:none;border-radius:9px;padding:8px 12px;font-size:13px;font-weight:600;cursor:pointer;}" +
      ".tm-btn:disabled{opacity:.55;cursor:not-allowed;}" +
      ".tm-btn-ghost{background:transparent;color:#94a3b8;border:1px solid rgba(148,163,184,.25);}" +
      ".tm-footer{padding:10px 12px;background:#0b1222;border-top:1px solid rgba(148,163,184,.16);display:flex;flex-direction:column;gap:7px;}" +
      ".tm-form{display:flex;gap:8px;}" +
      ".tm-meta-row{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:#64748b;}" +
      ".tm-link-btn{background:none;border:none;color:#60a5fa;cursor:pointer;font-size:11px;padding:0;}" +
      ".tm-typing{display:inline-flex;gap:4px;padding:4px 2px;}" +
      ".tm-dot{width:6px;height:6px;border-radius:999px;background:#94a3b8;animation:tmbounce 1.2s infinite ease-in-out;}" +
      ".tm-dot:nth-child(2){animation-delay:.15s;}.tm-dot:nth-child(3){animation-delay:.3s;}" +
      "@keyframes tmbounce{0%,80%,100%{transform:scale(.7);opacity:.4;}40%{transform:scale(1);opacity:1;}}" +
      "@media(max-width:480px){.tm-panel{width:calc(100vw - 16px);right:8px!important;left:8px!important;bottom:84px;height:calc(100vh - 104px);}}";

    var container = document.createElement("div");
    shadow.appendChild(style);
    shadow.appendChild(container);

    function render() {
      var msgsHtml = messages
        .map(function (m) {
          var srcHtml = "";
          if (m.sources && m.sources.length) {
            srcHtml =
              '<div class="tm-sources">' +
              m.sources
                .map(function (s) {
                  var href = safeUrl(s.url);
                  if (!href) return "";
                  return (
                    '<a class="tm-source" href="' +
                    escapeHtml(href) +
                    '" target="_blank" rel="noopener noreferrer">' +
                    escapeHtml(s.title || "Source") +
                    "</a>"
                  );
                })
                .join("") +
              "</div>";
          }
          return (
            '<div class="tm-msg ' +
            escapeHtml(m.role) +
            '">' +
            escapeHtml(m.content) +
            srcHtml +
            "</div>"
          );
        })
        .join("");

      if (isSending) {
        msgsHtml +=
          '<div class="tm-msg assistant"><span class="tm-typing"><span class="tm-dot"></span><span class="tm-dot"></span><span class="tm-dot"></span></span></div>';
      }

      var suggestionsHtml = "";
      if (messages.length === 1 && cfg.suggested_questions && cfg.suggested_questions.length) {
        suggestionsHtml =
          '<div class="tm-suggestions">' +
          cfg.suggested_questions
            .map(function (q) {
              return '<button type="button" class="tm-chip" data-q="' + escapeHtml(q) + '">' + escapeHtml(q) + "</button>";
            })
            .join("") +
          "</div>";
      }

      var leadHtml = "";
      if (showLeadForm && cfg.lead_capture_enabled) {
        leadHtml =
          '<form class="tm-lead-box" id="tm-lead-form">' +
          '<input class="tm-input" name="name" placeholder="Your name *" required />' +
          '<input class="tm-input" name="email" type="email" placeholder="Email address *" required />' +
          '<input class="tm-input" name="phone" placeholder="Phone (optional)" />' +
          '<textarea class="tm-input" name="enquiry" rows="2" placeholder="How can we help? *" required></textarea>' +
          '<label class="tm-consent"><input type="checkbox" name="consent" required /> <span>' +
          escapeHtml(cfg.consent_text || "I consent to share my contact details for follow-up.") +
          "</span></label>" +
          '<div class="tm-lead-actions">' +
          '<button type="submit" class="tm-btn" style="flex:1">Send details</button>' +
          '<button type="button" class="tm-btn tm-btn-ghost" id="tm-lead-cancel">Cancel</button>' +
          "</div></form>";
      }

      container.innerHTML =
        '<div class="tm-panel ' + (isOpen ? "open" : "") + '" role="dialog" aria-label="' + escapeHtml(cfg.name) + '">' +
        '<div class="tm-header"><div><p class="tm-title">' + escapeHtml(cfg.name) + '</p><p class="tm-sub">' + escapeHtml(cfg.business_name) + '</p></div><button type="button" class="tm-close" id="tm-close" aria-label="Close chat">&times;</button></div>' +
        '<div class="tm-messages" id="tm-messages">' + msgsHtml + suggestionsHtml + "</div>" +
        leadHtml +
        '<div class="tm-footer">' +
        '<form class="tm-form" id="tm-chat-form"><input class="tm-input" id="tm-msg-input" placeholder="Type your question..." autocomplete="off" ' + (isSending ? "disabled" : "") + ' /><button type="submit" class="tm-btn" ' + (isSending ? "disabled" : "") + ">Send</button></form>" +
        '<div class="tm-meta-row">' +
        (cfg.lead_capture_enabled
          ? '<button type="button" class="tm-link-btn" id="tm-open-lead">Leave contact details</button>'
          : "<span></span>") +
        '<span>Powered by TwinMind AI</span>' +
        "</div></div></div>" +
        '<button type="button" class="tm-launcher" id="tm-launcher" aria-label="Open chat">' +
        (isOpen
          ? '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
          : '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>') +
        "</button>";

      var list = shadow.getElementById("tm-messages");
      if (list) list.scrollTop = list.scrollHeight;

      var launcher = shadow.getElementById("tm-launcher");
      if (launcher) launcher.onclick = function () { isOpen = !isOpen; render(); };

      var closeBtn = shadow.getElementById("tm-close");
      if (closeBtn) closeBtn.onclick = function () { isOpen = false; render(); };

      var openLead = shadow.getElementById("tm-open-lead");
      if (openLead) openLead.onclick = function () { showLeadForm = !showLeadForm; render(); };

      var cancelLead = shadow.getElementById("tm-lead-cancel");
      if (cancelLead) cancelLead.onclick = function () { showLeadForm = false; render(); };

      shadow.querySelectorAll(".tm-chip").forEach(function (btn) {
        btn.onclick = function () {
          sendMessage(btn.getAttribute("data-q") || "");
        };
      });

      var chatForm = shadow.getElementById("tm-chat-form");
      if (chatForm) {
        chatForm.onsubmit = function (ev) {
          ev.preventDefault();
          var input = shadow.getElementById("tm-msg-input");
          if (input && input.value.trim()) {
            sendMessage(input.value.trim());
          }
        };
      }

      var leadForm = shadow.getElementById("tm-lead-form");
      if (leadForm) {
        leadForm.onsubmit = function (ev) {
          ev.preventDefault();
          var fd = new FormData(leadForm);
          if (!fd.get("consent")) return;
          fetch(baseUrl + "/api/widget/" + encodeURIComponent(botId) + "/lead", {
            method: "POST",
            mode: "cors",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: sessionId,
              name: fd.get("name"),
              email: fd.get("email"),
              phone: fd.get("phone") || "",
              enquiry: fd.get("enquiry"),
              consentGiven: true,
            }),
          })
            .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
            .then(function (res) {
              showLeadForm = false;
              messages.push({
                role: res.ok ? "assistant" : "error",
                content: res.ok
                  ? "Thank you! Your contact details have been shared with our team."
                  : (res.d && res.d.error) || "Could not submit your details. Please try again.",
                sources: [],
              });
              render();
            })
            .catch(function () {
              messages.push({
                role: "error",
                content: "Network error while submitting your contact details.",
                sources: [],
              });
              render();
            });
        };
      }
    }

    function sendMessage(text) {
      if (!text || isSending) return;
      isSending = true;
      messages.push({ role: "user", content: text, sources: [] });
      render();

      fetch(baseUrl + "/api/widget/" + encodeURIComponent(botId) + "/chat", {
        method: "POST",
        mode: "cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sessionId, message: text }),
      })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          isSending = false;
          if (!res.ok) {
            messages.push({
              role: "error",
              content: (res.d && res.d.error) || "Sorry, I could not respond right now.",
              sources: [],
            });
          } else {
            messages.push({
              role: "assistant",
              content: res.d.answer,
              sources: res.d.sources || [],
            });
          }
          render();
        })
        .catch(function () {
          isSending = false;
          messages.push({
            role: "error",
            content: "Connection error. Please check your internet and try again.",
            sources: [],
          });
          render();
        });
    }

    render();
  }
})();
