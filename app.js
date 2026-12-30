(function () {
  "use strict";

  const KEY = "resume_cv_builder_state_v2";
  const LEGACY_KEY = "resume_cv_builder_state_v1";
  const DB_NAME = "ResumeCVPhotoDB";
  const STORE = "photos";
  const PHOTO_KEY = "profile_photo";
  const TEMPLATES = ["classic", "modern", "executive", "minimalist"];
  const FONTS = ["sans", "serif", "editorial", "mono"];

  const DEMO = {
    template: "classic", fontStyle: "sans", accentColor: "#2563eb", photoAlign: "left", photoDataUrl: "favicon.svg",
    personal: {
      fullName: "Kanai", jobTitle: "Senior Product Designer & Front-End Engineer",
      email: "kanai@example.com", phone: "+1 (555) 482-7391", location: "1847 Cedar Lane, Springfield, IL 62704",
      website: "https://kanai.example.com",
      summary: "Product-focused designer and engineer with 7+ years building accessible web applications, design systems, and clear user workflows."
    },
    experience: [
      { role: "Senior Product Designer", org: "Northstar Cloud", period: "2023 – Present", details: "Led design system adoption across 6 product squads, cutting UI implementation time by 30%." },
      { role: "Product Designer", org: "Clearwater Analytics", period: "2020 – 2023", details: "Designed reporting workflows and self-serve onboarding used by over 45,000 weekly active users." }
    ],
    education: [{ degree: "B.S. in Human-Computer Interaction", institution: "University of Texas at Austin", period: "2016 – 2020", details: "Focus on interface systems, typography, and usability research." }],
    extras: [{ title: "Open-Source Accessible UI Primitives", meta: "Project • 2024", details: "Maintained keyboard-navigable components with automated WCAG contrast checks." }],
    skills: "Design Systems, Accessibility (WCAG), HTML / CSS / JavaScript, User Research, Prototyping"
  };

  const BLANK = {
    template: "classic", fontStyle: "sans", accentColor: "#2563eb", photoAlign: "left", photoDataUrl: "favicon.svg",
    personal: { fullName: "", jobTitle: "", email: "", phone: "", location: "", website: "", summary: "" },
    experience: [], education: [], extras: [], skills: ""
  };

  let state = {};
  let memoryPhoto = "";
  let suppressPreviewClickUntil = 0;

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function validHex(value) { return /^#[0-9a-fA-F]{6}$/.test(String(value || "").trim()); }
  function safeGet(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function safeSet(key, value) { try { localStorage.setItem(key, value); return true; } catch (_) { return false; } }
  function safeRemove(key) { try { localStorage.removeItem(key); } catch (_) {} }

  function notice(message, isError = false) {
    const el = document.getElementById("notice");
    el.textContent = message;
    el.hidden = false;
    el.style.background = isError ? "#991b1b" : "#0f172a";
    clearTimeout(notice.timer);
    notice.timer = setTimeout(() => { el.hidden = true; }, 4500);
  }

  function setStatus(message) {
    const el = document.getElementById("saveStatus");
    el.textContent = message;
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("IndexedDB unavailable"));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function savePhoto(dataUrl) {
    memoryPhoto = dataUrl || "";
    try {
      const db = await openDB();
      const tx = db.transaction(STORE, "readwrite");
      dataUrl ? tx.objectStore(STORE).put(dataUrl, PHOTO_KEY) : tx.objectStore(STORE).delete(PHOTO_KEY);
      await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    } catch (_) {
      notice("Photo storage is unavailable. The photo remains in memory for this session.", true);
    }
  }

  async function loadPhoto() {
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        const request = db.transaction(STORE, "readonly").objectStore(STORE).get(PHOTO_KEY);
        request.onsuccess = () => resolve(request.result || memoryPhoto || "");
        request.onerror = () => resolve(memoryPhoto || "");
      });
    } catch (_) { return memoryPhoto || ""; }
  }

  function normalize(parsed, base) {
    return {
      template: TEMPLATES.includes(parsed.template) ? parsed.template : base.template,
      fontStyle: FONTS.includes(parsed.fontStyle) ? parsed.fontStyle : base.fontStyle,
      accentColor: validHex(parsed.accentColor) ? parsed.accentColor : base.accentColor,
      photoAlign: parsed.photoAlign === "right" ? "right" : "left",
      photoDataUrl: typeof parsed.photoDataUrl === "string" ? parsed.photoDataUrl : "",
      personal: { ...base.personal, ...(parsed.personal && typeof parsed.personal === "object" ? parsed.personal : {}) },
      experience: Array.isArray(parsed.experience) ? parsed.experience : base.experience,
      education: Array.isArray(parsed.education) ? parsed.education : base.education,
      extras: Array.isArray(parsed.extras) ? parsed.extras : base.extras,
      skills: typeof parsed.skills === "string" ? parsed.skills : base.skills
    };
  }

  function loadState() {
    const raw = safeGet(KEY);
    const legacy = safeGet(LEGACY_KEY);
    if (raw) {
      try { return normalize(JSON.parse(raw), clone(BLANK)); } catch (_) { notice("Saved resume data was invalid; demo data loaded.", true); }
    }
    if (legacy) {
      try {
        const migrated = normalize(JSON.parse(legacy), clone(BLANK));
        safeSet(KEY, JSON.stringify(migrated));
        safeRemove(LEGACY_KEY);
        notice("Your v1 resume was upgraded to the current format.");
        return migrated;
      } catch (_) { notice("Legacy resume data could not be migrated.", true); }
    }
    return clone(DEMO);
  }

  function persist() {
    const photo = state.photoDataUrl || "";
    savePhoto(photo);
    const compact = { ...state };
    if (photo.length > 350000) compact.photoDataUrl = "";
    if (!safeSet(KEY, JSON.stringify(compact))) {
      compact.photoDataUrl = "";
      if (!safeSet(KEY, JSON.stringify(compact))) {
        notice("Browser storage is full or unavailable. Export a JSON backup now.", true);
        setStatus("Storage error");
        return;
      }
      notice("Resume saved, but the photo was too large for browser storage.", true);
    }
    setStatus("Saved locally");
  }

  function applyState(next) {
    state = normalize(next, clone(BLANK));
    syncInputs();
    renderPreview();
    persist();
  }

  function syncInputs() {
    document.getElementById("fontSelect").value = state.fontStyle;
    document.getElementById("customColorPicker").value = state.accentColor;
    document.getElementById("accentHexLabel").textContent = state.accentColor;
    document.getElementById("alignLeftBtn").setAttribute("aria-pressed", String(state.photoAlign === "left"));
    document.getElementById("alignRightBtn").setAttribute("aria-pressed", String(state.photoAlign === "right"));
    document.getElementById("alignLeftBtn").classList.toggle("active", state.photoAlign === "left");
    document.getElementById("alignRightBtn").classList.toggle("active", state.photoAlign === "right");
    document.querySelectorAll(".swatch-btn").forEach((button) => {
      const active = button.dataset.color.toLowerCase() === state.accentColor.toLowerCase();
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    ["fullName", "jobTitle", "email", "phone", "location", "website", "summary"].forEach((id) => {
      document.getElementById(id).value = state.personal[id] || "";
    });
    document.getElementById("skillsInput").value = state.skills || "";
    document.getElementById("profilePhotoExample").src = state.photoDataUrl || "favicon.svg";
    renderRepeaters();
    updateProgress();
  }

  function field(id, label, value, collection, index, fieldName, textarea = false) {
    const inputId = `${collection}-${index}-${fieldName}`;
    const control = textarea
      ? `<textarea id="${inputId}" rows="2" data-field="${fieldName}" data-col="${collection}" data-idx="${index}">${esc(value)}</textarea>`
      : `<input id="${inputId}" type="text" data-field="${fieldName}" data-col="${collection}" data-idx="${index}" value="${esc(value)}" />`;
    return `<div class="field-group"><label for="${inputId}">${label}</label>${control}</div>`;
  }

  function renderRepeaters() {
    const configs = [
      ["experience", "experienceList", "Role", ["role", "Job Title / Role"], ["org", "Organization"], ["period", "Period"], ["details", "Highlights"]],
      ["education", "educationList", "Education", ["degree", "Degree / Program"], ["institution", "Institution"], ["period", "Period / Year"], ["details", "Notes"]],
      ["extras", "extraList", "Item", ["title", "Title"], ["meta", "Type / Year"], ["details", "Description"]]
    ];
    configs.forEach(([collection, containerId, label, a, b, c, d]) => {
      document.getElementById(containerId).innerHTML = state[collection].map((item, index) => `
        <div class="repeater-item" draggable="true" data-col="${collection}" data-idx="${index}">
          <div class="repeater-top"><span>${label} #${index + 1}</span><button type="button" class="btn btn-ghost btn-sm remove-btn" aria-label="Remove ${label} ${index + 1}">Remove</button></div>
          <div class="grid-2">${field(a[0], a[1], item[a[0]], collection, index, a[0])}${field(b[0], b[1], item[b[0]], collection, index, b[0])}</div>
          ${field(c[0], c[1], item[c[0]], collection, index, c[0], collection === "extras")}
          ${d ? `${field(d[0], d[1], item[d[0]], collection, index, d[0], true)}<button type="button" class="writing-tip btn btn-ghost btn-sm" data-tip="Use an action verb, describe the task, and add a measurable result when truthful.">Writing tip</button>` : ""}
        </div>`).join("");
    });
  }

  function contactLink(value) {
    const text = esc(value);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `<a class="contact-link" href="mailto:${encodeURIComponent(value)}">${text}</a>`;
    if (/^[+()\d\s.-]{6,}$/.test(value)) return `<a class="contact-link" href="tel:${encodeURIComponent(value)}">${text}</a>`;
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
      if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      return `<a class="contact-link" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    } catch (_) { return text; }
  }

  function renderPreview() {
    const sheet = document.getElementById("a4Sheet");
    sheet.className = `a4-sheet template-${state.template} font-${state.fontStyle} align-${state.photoAlign}`;
    document.documentElement.style.setProperty("--cv-accent", state.accentColor);
    const p = state.personal;
    const photoSource = state.photoDataUrl || "favicon.svg";
    const photo = `<img src="${esc(photoSource)}" alt="Profile photo example for ${esc(p.fullName || "resume owner")}" class="cv-photo" />`;
    const identity = `<div class="cv-identity"><h1 class="cv-name">${esc(p.fullName || "Your Name")}</h1>${p.jobTitle ? `<div class="cv-role">${esc(p.jobTitle)}</div>` : ""}<div class="cv-contact">${[p.email, p.phone, p.location, p.website].filter(Boolean).map(contactLink).join("")}</div></div>`;
    const header = state.photoAlign === "right" ? `<header class="cv-header cv-header--photo-right">${identity}${photo}</header>` : `<header class="cv-header cv-header--photo-left">${photo}${identity}</header>`;
    const section = (title, body) => body ? `<section class="cv-section"><h2 class="cv-section-title">${title}</h2>${body}</section>` : "";
    const summary = section("Summary", p.summary ? `<p class="cv-entry-desc">${esc(p.summary)}</p>` : "");
    const experience = section("Experience", state.experience.map((x) => `<div class="cv-entry"><div class="cv-entry-head"><span>${esc(x.role)}</span><span>${esc(x.period)}</span></div><div class="cv-entry-sub">${esc(x.org)}</div>${x.details ? `<p class="cv-entry-desc">${esc(x.details)}</p>` : ""}</div>`).join(""));
    const education = section("Education", state.education.map((x) => `<div class="cv-entry"><div class="cv-entry-head"><span>${esc(x.degree)}</span><span>${esc(x.period)}</span></div><div class="cv-entry-sub">${esc(x.institution)}</div>${x.details ? `<p class="cv-entry-desc">${esc(x.details)}</p>` : ""}</div>`).join(""));
    const extras = section("Projects & Credentials", state.extras.map((x) => `<div class="cv-entry"><div class="cv-entry-head"><span>${esc(x.title)}</span><span>${esc(x.meta)}</span></div>${x.details ? `<p class="cv-entry-desc">${esc(x.details)}</p>` : ""}</div>`).join(""));
    const skills = section("Skills", state.skills.split(",").map((x) => x.trim()).filter(Boolean).map((x) => `<span class="cv-skill-chip">${esc(x)}</span>`).join(""));
    if (state.template === "modern") {
      sheet.innerHTML = `${header}<div class="cv-body-grid"><aside class="cv-sidebar">${summary}${skills}${education}</aside><div class="cv-main">${experience}${extras}</div></div>`;
    } else {
      sheet.innerHTML = `${header}${summary}${experience}${education}${extras}${skills}`;
    }
    updateScale();
  }

  function updateScale() {
    const panel = document.querySelector(".preview-panel");
    const box = document.getElementById("a4ScaleBox");
    const sheet = document.getElementById("a4Sheet");
    if (!panel || !box || !sheet) return;
    const available = Math.max(160, panel.clientWidth - 20);
    const scale = available < sheet.offsetWidth ? available / sheet.offsetWidth : 1;
    const mobile = window.innerWidth <= 640;
    box.style.transform = `scale(${scale})`;
    box.style.transformOrigin = mobile ? "top left" : "top center";
    box.style.marginLeft = mobile ? `${Math.max(0, (panel.clientWidth - sheet.offsetWidth * scale) / 2)}px` : "0";
    box.style.width = `${sheet.offsetWidth}px`;
    box.style.height = `${Math.round(sheet.offsetHeight * scale)}px`;
    box.style.flexBasis = `${sheet.offsetWidth}px`;
  }

  function setMobileMode(preview) {
    document.body.classList.toggle("mobile-preview", preview);
    const previewButton = document.getElementById("mobilePreviewBtn");
    const editButton = document.getElementById("mobileEditBtn");
    const editor = document.querySelector(".editor-panel");
    const previewPanel = document.querySelector(".preview-panel");
    previewButton.textContent = preview ? "Edit" : "Preview";
    editButton.style.display = preview && window.innerWidth <= 640 ? "inline-flex" : "none";
    editor.style.display = preview ? "none" : "";
    previewPanel.style.display = preview ? "flex" : "";
    if (!preview) filterEditorSection("all");
    requestAnimationFrame(() => {
      updateScale();
      window.scrollTo({ top: 0, behavior: "auto" });
    });
  }

  function updateProgress() {
    const checks = [
      state.personal.fullName, state.personal.email || state.personal.phone,
      state.personal.summary, state.experience.length, state.education.length,
      state.skills, state.experience.some((x) => x.details)
    ];
    const value = Math.round(checks.filter(Boolean).length / checks.length * 100);
    const bar = document.getElementById("progress");
    bar.setAttribute("aria-valuenow", value);
    bar.firstElementChild.style.width = `${value}%`;
  }

  function filterEditorSection(sectionId) {
    const editor = document.querySelector(".editor-panel");
    const filters = document.querySelectorAll(".section-filter");
    filters.forEach((button) => button.classList.toggle("active", button.dataset.section === sectionId));
    if (sectionId === "all") {
      editor.classList.remove("section-filtered");
      editor.querySelectorAll(".card").forEach((card) => card.classList.remove("section-visible"));
    } else {
      editor.classList.add("section-filtered");
      editor.querySelectorAll(".card").forEach((card) => {
        card.classList.toggle("section-visible", card.id === sectionId);
      });
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function validate() {
    const email = document.getElementById("email");
    const website = document.getElementById("website");
    const errors = [];
    if (email.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) errors.push("Email is not valid.");
    if (website.value) {
      try { const url = new URL(/^https?:\/\//i.test(website.value) ? website.value : `https://${website.value}`); if (!["http:", "https:"].includes(url.protocol)) throw new Error(); } catch (_) { errors.push("Website URL is not valid."); }
    }
    email.setCustomValidity(errors[0] || "");
    website.setCustomValidity(errors[1] || "");
    if (errors.length) notice(errors.join(" "), true);
    return !errors.length;
  }

  function resizePhoto(file) {
    return new Promise((resolve, reject) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return reject(new Error("Use JPG, PNG, or WebP."));
      if (file.size > 10 * 1024 * 1024) return reject(new Error("Photo exceeds 10 MB."));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Photo could not be read."));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error("Photo could not be decoded."));
        image.onload = () => {
          const scale = Math.min(1, 1100 / Math.max(image.width, image.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", .82));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify({ version: 2, ...state }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `resume-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click(); URL.revokeObjectURL(url);
    notice("JSON backup downloaded.");
  }

  async function importBackup(file) {
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed.personal || !Array.isArray(parsed.experience) || !Array.isArray(parsed.education) || !Array.isArray(parsed.extras)) throw new Error();
      applyState(parsed);
      notice("Backup restored.");
    } catch (_) { notice("That file is not a compatible resume backup.", true); }
  }

  function bindDrag() {
    let drag = null;
    document.querySelectorAll(".repeater-list").forEach((list) => list.addEventListener("dragstart", (e) => {
      drag = e.target.closest(".repeater-item");
    }));
    document.querySelectorAll(".repeater-list").forEach((list) => list.addEventListener("dragover", (e) => {
      e.preventDefault();
      const target = e.target.closest(".repeater-item");
      if (drag && target && drag !== target) target.before(drag);
    }));
    document.querySelectorAll(".repeater-list").forEach((list) => list.addEventListener("drop", (e) => {
      e.preventDefault();
      const collection = drag?.dataset.col;
      if (!collection) return;
      const ordered = [...list.querySelectorAll(".repeater-item")].map((x) => Number(x.dataset.idx));
      state[collection] = ordered.map((idx) => state[collection][idx]);
      persist(); renderRepeaters(); renderPreview();
    }));
  }

  function bind() {
    document.addEventListener("input", (e) => {
      const target = e.target;
      if (target.matches("[data-field]")) {
        const collection = target.dataset.col;
        const index = Number(target.dataset.idx);
        state[collection][index][target.dataset.field] = target.value;
        persist(); renderPreview();
      } else if (target.id in state.personal) {
        state.personal[target.id] = target.value;
        validate(); persist(); renderPreview(); updateProgress();
      } else if (target.id === "skillsInput") {
        state.skills = target.value; persist(); renderPreview(); updateProgress();
      }
    });
    document.addEventListener("click", (e) => {
      const remove = e.target.closest(".remove-btn");
      if (remove) {
        const item = remove.closest(".repeater-item");
        state[item.dataset.col].splice(Number(item.dataset.idx), 1);
        persist(); renderRepeaters(); renderPreview(); return;
      }
      const swatch = e.target.closest(".swatch-btn");
      if (swatch) { state.accentColor = swatch.dataset.color; syncInputs(); persist(); renderPreview(); }
      const tip = e.target.closest(".writing-tip");
      if (tip) notice(tip.dataset.tip);
    });
    document.getElementById("fontSelect").addEventListener("change", (e) => { state.fontStyle = e.target.value; persist(); renderPreview(); });
    document.getElementById("customColorPicker").addEventListener("input", (e) => { if (validHex(e.target.value)) { state.accentColor = e.target.value; persist(); renderPreview(); } });
    ["Left", "Right"].forEach((side) => document.getElementById(`align${side}Btn`).addEventListener("click", () => {
      state.photoAlign = side.toLowerCase(); syncInputs(); persist(); renderPreview();
    }));
    document.getElementById("photoInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        state.photoDataUrl = await resizePhoto(file);
        document.getElementById("profilePhotoExample").src = state.photoDataUrl;
        persist(); renderPreview(); notice("Photo uploaded and resized.");
      }
      catch (error) { notice(error.message, true); }
    });
    document.getElementById("removePhotoBtn").addEventListener("click", () => {
      state.photoDataUrl = "";
      document.getElementById("profilePhotoExample").src = "favicon.svg";
      persist(); renderPreview(); notice("Photo removed.");
    });
    [["addExperienceBtn", "experience", { role: "", org: "", period: "", details: "" }], ["addEducationBtn", "education", { degree: "", institution: "", period: "", details: "" }], ["addExtraBtn", "extras", { title: "", meta: "", details: "" }]].forEach(([id, collection, item]) => {
      document.getElementById(id).addEventListener("click", () => { state[collection].push(clone(item)); persist(); renderRepeaters(); renderPreview(); });
    });
    document.getElementById("startFreshBtn").addEventListener("click", () => { applyState(BLANK); notice("Blank resume started."); });
    document.getElementById("demoBtn").addEventListener("click", () => { applyState(DEMO); notice("Demo resume loaded."); });
    document.getElementById("importBtn").addEventListener("click", () => document.getElementById("importInput").click());
    document.getElementById("importInput").addEventListener("change", (e) => importBackup(e.target.files[0]));
    document.getElementById("resetDataBtn").addEventListener("click", () => document.getElementById("resetDialog").showModal());
    document.getElementById("resetCancelBtn").addEventListener("click", () => document.getElementById("resetDialog").close());
    document.getElementById("resetConfirmBtn").addEventListener("click", () => {
      safeRemove(KEY); savePhoto(""); state = clone(BLANK); syncInputs(); renderPreview(); document.getElementById("resetDialog").close(); notice("Resume reset.");
    });
    document.getElementById("downloadPdfBtn").addEventListener("click", () => document.getElementById("pdfDialog").showModal());
    document.getElementById("pdfCancelBtn").addEventListener("click", () => document.getElementById("pdfDialog").close());
    document.getElementById("pdfContinueBtn").addEventListener("click", () => { document.getElementById("pdfDialog").close(); window.print(); });
    document.getElementById("mobilePreviewBtn").addEventListener("click", () => {
      if (Date.now() < suppressPreviewClickUntil) return;
      setMobileMode(!document.body.classList.contains("mobile-preview"));
    });
    document.querySelectorAll(".section-filter").forEach((button) => {
      button.addEventListener("click", () => filterEditorSection(button.dataset.section));
    });
    const editButton = document.getElementById("mobileEditBtn");
    editButton.addEventListener("click", () => setMobileMode(false));
    editButton.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch") {
        event.preventDefault();
        suppressPreviewClickUntil = Date.now() + 700;
        setMobileMode(false);
      }
    });
    document.getElementById("summaryTipBtn").addEventListener("click", () => notice("Use 2–3 sentences: your role, strongest domain strengths, and one measurable result."));
    document.getElementById("chooseStyleBtn").addEventListener("click", () => document.getElementById("onboardingDialog").showModal());
    document.getElementById("styleDialogCloseBtn").addEventListener("click", () => document.getElementById("onboardingDialog").close());
    document.querySelectorAll(".style-card").forEach((card) => card.addEventListener("click", () => {
      state.template = card.dataset.template;
      syncInputs();
      persist();
      renderPreview();
      document.getElementById("onboardingDialog").close();
      notice(`${card.querySelector(".style-card-title").textContent} selected.`);
    }));
    document.getElementById("styleDemoBtn").addEventListener("click", () => {
      applyState(DEMO);
      document.getElementById("onboardingDialog").close();
      notice("Demo resume loaded.");
    });
    document.getElementById("styleRestoreBtn").addEventListener("click", () => {
      document.getElementById("onboardingDialog").close();
      document.getElementById("importInput").click();
    });
    window.addEventListener("resize", updateScale);
    bindDrag();
  }

  document.addEventListener("DOMContentLoaded", async () => {
    state = loadState();
    bind();
    syncInputs();
    renderPreview();
    if (!state.photoDataUrl) {
      const photo = await loadPhoto();
      if (photo) { state.photoDataUrl = photo; renderPreview(); }
    }
    const hasSaved = Boolean(safeGet(KEY) || safeGet(LEGACY_KEY));
    if (!hasSaved) {
      state = clone(BLANK);
      syncInputs();
      renderPreview();
      document.getElementById("onboardingDialog").showModal();
    }
  });
})();
