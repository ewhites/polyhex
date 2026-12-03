/* The two Polyhex forms (apply.html, volunteer.html).
   They post to the site-api backend (a Cloudflare Worker), which emails each submission to Ethan.
   Copied from ewhites.github.io/assets/backend.js. Field names must match the FORMS list in site-api,
   which ignores fields it doesn't know.
   For the forms to work on a new web address, that address must be allowed in two places:
   the Turnstile widget's hostname list (Cloudflare dashboard) and site-api's allowed origins. */
(function () {
  "use strict";

  var EMAIL = "ethanwhiiite@gmail.com";
  var IS_LOCAL = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  var CONFIG = IS_LOCAL
    ? { // Local testing: `npm run dev` in site-api, plus Cloudflare's always-pass Turnstile test key.
        api: "http://127.0.0.1:8787",
        turnstileSiteKey: "1x00000000000000000000AA"
      }
    : { // The live backend (site-api) and the Turnstile site key (public; the secret half lives on Cloudflare).
        api: "https://site-api.thunderethan1.workers.dev",
        turnstileSiteKey: "0x4AAAAAAF9MuSkX-Q_2RVEO"
      };
  var CONFIGURED = CONFIG.api.indexOf("REPLACE-ME") === -1 && CONFIG.turnstileSiteKey.indexOf("REPLACE-ME") === -1;

  // ---------- Turnstile (spam check), loaded once and shared by every form on the page ----------
  var turnstilePromise = null;
  function loadTurnstile() {
    if (!turnstilePromise) {
      turnstilePromise = new Promise(function (resolve, reject) {
        window.__onTurnstileLoad = function () { resolve(window.turnstile); };
        var s = document.createElement("script");
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__onTurnstileLoad";
        s.async = true;
        s.onerror = function () { turnstilePromise = null; reject(new Error("Turnstile failed to load")); };
        document.head.appendChild(s);
      });
    }
    return turnstilePromise;
  }

  // Wires a form up to the backend. getBody() returns the JSON to send, or a string error message.
  function connectForm(form, path, getBody, onSuccess) {
    var status = form.querySelector(".form-status");
    var button = form.querySelector('button[type="submit"]');
    var widgetBox = form.querySelector(".turnstile-box");
    var widgetId = null;

    function say(text, kind) {
      status.textContent = text;
      status.className = "form-status" + (kind ? " " + kind : "");
    }

    loadTurnstile().then(function (ts) {
      widgetId = ts.render(widgetBox, {
        sitekey: CONFIG.turnstileSiteKey, theme: "light", size: "flexible",
        // Fires when the spam check can't run, e.g. this web address isn't on the widget's hostname list yet.
        "error-callback": function () {
          say("The spam check isn't working right now. Please email " + EMAIL + " instead.", "error");
        }
      });
    }).catch(function () {
      say("The spam check couldn't load. If you use an ad blocker, try allowing challenges.cloudflare.com, or email " + EMAIL + ".", "error");
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var body = getBody();
      if (typeof body === "string") { say(body, "error"); return; }
      var token = widgetId !== null && window.turnstile ? window.turnstile.getResponse(widgetId) : "";
      if (!token) { say("Please wait for the spam check to finish, then try again. If it doesn't finish, email " + EMAIL + ".", "error"); return; }
      body.token = token;
      body.website = form.elements.website ? form.elements.website.value : ""; // honeypot

      button.disabled = true;
      say("Sending…");
      fetch(CONFIG.api + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, data: data }; });
        })
        .then(function (r) {
          if (!r.ok) throw new Error(r.data.error || "Something went wrong. Please try again.");
          form.reset();
          onSuccess(say);
        })
        .catch(function (err) {
          say(err && err.message && err.message !== "Failed to fetch" ? err.message
            : "Couldn't reach the server. Try again in a minute, or email " + EMAIL + ".", "error");
        })
        .then(function () {
          button.disabled = false;
          if (widgetId !== null && window.turnstile) window.turnstile.reset(widgetId); // each token works once
        });
    });
  }


  // ---------- Forms (apply.html, volunteer.html) ----------
  // <form data-apply="project|volunteer">. Every named field is sent as an answer; the backend keeps
  // only the fields it knows for that kind. Checkbox groups (same name) are joined with ", ".
  function labelFor(form, el) {
    var group = el.closest("fieldset");
    if (group && el.type === "checkbox") return group.querySelector("legend").textContent.replace(/\s*\*$/, "");
    var label = form.querySelector('label[for="' + el.id + '"]');
    return label ? label.textContent.replace(/\s*\*$/, "") : el.name;
  }

  // Optional resume upload: read into base64 as soon as it's picked, so the submit handler stays synchronous.
  var RESUME_MAX = 2 * 1024 * 1024;
  var RESUME_EXT = /\.(pdf|docx?)$/i;
  function setUpResume(form, input) {
    var hint = input.parentNode.querySelector(".hint");
    var hintText = hint ? hint.textContent : "";
    form._resume = null;
    function note(text, bad) { if (hint) { hint.textContent = text; hint.className = "hint" + (bad ? " bad" : ""); } }
    input.addEventListener("change", function () {
      form._resume = null;
      var file = input.files && input.files[0];
      if (!file) { note(hintText); return; }
      if (!RESUME_EXT.test(file.name)) { input.value = ""; note("That file type isn't supported. Please attach a PDF or Word document.", true); return; }
      if (file.size > RESUME_MAX) { input.value = ""; note("That file is over 2 MB. Please attach a smaller one.", true); return; }
      form._resume = "reading";
      note("Attaching " + file.name + "…");
      var reader = new FileReader();
      reader.onload = function () {
        form._resume = { name: file.name, data: String(reader.result).split(",")[1] || "" };
        note("Attached: " + file.name);
      };
      reader.onerror = function () { input.value = ""; form._resume = null; note("Couldn't read that file. Please try again.", true); };
      reader.readAsDataURL(file);
    });
    form._resetResume = function () { form._resume = null; note(hintText); };
  }

  function setUpApplication(form) {
    var kind = form.getAttribute("data-apply");
    if (!CONFIGURED) {
      form.hidden = true;
      var fallback = document.querySelector("[data-apply-fallback]");
      if (fallback) fallback.hidden = false;
      return;
    }
    var resumeInput = form.querySelector('input[type="file"][name="resume"]');
    if (resumeInput) setUpResume(form, resumeInput);
    connectForm(form, "/apply", function () {
      if (form._resume === "reading") return "Your resume is still attaching. Try again in a second.";
      var answers = {}, missing = [];
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name || el.name === "website" || el.type === "submit" || el.type === "file" || el.closest(".hp")) return;
        if (el.type === "checkbox") {
          if (el.checked) answers[el.name] = answers[el.name] ? answers[el.name] + ", " + el.value : el.value;
          else if (!(el.name in answers)) answers[el.name] = "";
          return;
        }
        if (el.type === "radio") { if (el.checked) answers[el.name] = el.value; else if (!(el.name in answers)) answers[el.name] = ""; return; }
        answers[el.name] = (el.value || "").trim();
        if (el.required && !answers[el.name]) missing.push(labelFor(form, el));
      });
      form.querySelectorAll("fieldset[data-required]").forEach(function (fs) {
        var name = fs.querySelector("input").name;
        if (!answers[name]) missing.push(labelFor(form, fs.querySelector("input")));
      });
      if (missing.length) return "Please fill in: " + missing.join("; ").replace(/[^?]$/, "$&.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answers.email)) return "Please enter a valid email so I can reply.";
      var name = answers.name, email = answers.email;
      delete answers.name; delete answers.email;
      var body = { kind: kind, name: name, email: email, answers: answers };
      if (form._resume) body.resume = form._resume;
      return body;
    }, function (say) {
      if (form._resetResume) form._resetResume();
      say(kind === "volunteer"
        ? "Thanks for applying! I read every application and will email you soon."
        : "Thanks! I got your request and will email you within a week to set up a call.", "ok");
      form.querySelector(".form-status").scrollIntoView({ block: "center" });
    });
  }

  var applyForm = document.querySelector("form[data-apply]");
  if (applyForm) setUpApplication(applyForm);
})();
