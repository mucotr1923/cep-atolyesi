/* Pocket Workshop / Cep Atölyesi — all processing runs locally in the browser. */
(function () {
  "use strict";
  var LS = { lang: "pw.lang", theme: "pw.theme", settings: "pw.settings" };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var lang = lsGet(LS.lang) || ((navigator.language || "en").toLowerCase().indexOf("tr") === 0 ? "tr" : "en");
  if (lang !== "tr" && lang !== "en") lang = "en";
  function t(key, params) {
    var dict = (window.PW_I18N && window.PW_I18N[lang]) || {};
    var s = dict[key] || (window.PW_I18N && window.PW_I18N.tr[key]) || key;
    if (params) Object.keys(params).forEach(function (k) { s = s.split("{" + k + "}").join(String(params[k])); });
    return s;
  }

  var $ = function (id) { return document.getElementById(id); };
  var els = {};
  ["fileInput","dropZone","fileList","emptyState","fileCount","clearBtn","formatSelect","qualityRange","qualityVal","qualityHint",
   "resizeEnabled","widthInput","heightInput","lockRatio","cropNoImage","cropEditor","cropImg","cropImgWrap","cropBox","cropRatio",
   "cropApplyBtn","cropResetBtn","cropInfo","processBtn","zipBtn","pdfBtn","progressWrap","progressBar","actionStatus","errorBox",
   "resultsSection","resultsList","toast","themeBtn","installBtn","langTr","langEn"].forEach(function (id) { els[id] = $(id); });

  var files = [];           // {id,file,name,size,type,width,height,source,url,crop,result,status,error,attempted}
  var selectedId = null;
  var cropDraft = null;     // fractions {x,y,w,h} for selected item
  var cropDrag = null;
  var webpFallbackWarned = false;
  var EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };
  var uid = 1;

  /* ---------- theme ---------- */
  function applyTheme(mode) {
    document.documentElement.setAttribute("data-theme", mode);
    els.themeBtn.setAttribute("aria-label", t(mode === "dark" ? "themeToLight" : "themeToDark"));
  }
  var initialTheme = lsGet(LS.theme);
  if (!initialTheme) initialTheme = (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
  els.themeBtn.addEventListener("click", function () {
    var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    lsSet(LS.theme, next); applyTheme(next);
  });

  /* ---------- language ---------- */
  function setLang(next, save) {
    lang = (next === "tr") ? "tr" : "en";
    if (save) lsSet(LS.lang, lang);
    document.documentElement.lang = lang;
    document.title = t("appName") + " · " + (lang === "tr" ? "Pocket Workshop" : "Cep Atölyesi");
    document.querySelectorAll("[data-i18n]").forEach(function (n) { n.textContent = t(n.getAttribute("data-i18n")); });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (n) { n.setAttribute("aria-label", t(n.getAttribute("data-i18n-aria"))); });
    els.langTr.setAttribute("aria-pressed", lang === "tr" ? "true" : "false");
    els.langEn.setAttribute("aria-pressed", lang === "en" ? "true" : "false");
    applyTheme(document.documentElement.getAttribute("data-theme") || "light");
    updateQualityHint();
    renderFiles();
    renderResults();
    updateCropInfo();
    updateFileCount();
  }
  els.langTr.addEventListener("click", function () { setLang("tr", true); });
  els.langEn.addEventListener("click", function () { setLang("en", true); });

  /* ---------- settings ---------- */
  var settings = { format: "original", quality: 80, resizeEnabled: false, width: "", height: "", lockRatio: true };
  try { var saved = JSON.parse(lsGet(LS.settings) || "null"); if (saved) Object.assign(settings, saved); } catch (e) {}
  els.formatSelect.value = settings.format;
  els.qualityRange.value = settings.quality;
  els.qualityVal.textContent = settings.quality;
  els.resizeEnabled.checked = !!settings.resizeEnabled;
  els.widthInput.value = settings.width || "";
  els.heightInput.value = settings.height || "";
  els.lockRatio.checked = settings.lockRatio !== false;

  function readSettings() {
    settings = {
      format: els.formatSelect.value,
      quality: parseInt(els.qualityRange.value, 10) || 80,
      resizeEnabled: els.resizeEnabled.checked,
      width: els.widthInput.value.trim(),
      height: els.heightInput.value.trim(),
      lockRatio: els.lockRatio.checked
    };
    lsSet(LS.settings, JSON.stringify(settings));
    return settings;
  }
  function effectiveType(item) {
    var f = els.formatSelect.value;
    if (f && f !== "original") return f;
    var orig = item.file.type || item.type || "";
    if (EXT[orig]) return orig;
    return "image/jpeg";
  }
  function updateQualityHint() {
    var f = els.formatSelect.value;
    var show = (f === "image/png") || (f === "original" && files.length && files.every(function (i) { return i.type === "image/png"; }));
    els.qualityHint.hidden = !(show && files.length);
  }
  function invalidateResults() {
    files.forEach(function (i) { if (i.result && i.result.url) URL.revokeObjectURL(i.result.url); i.result = null; i.status = "waiting"; i.attempted = false; });
    renderResults();
  }
  ["formatSelect","qualityRange","resizeEnabled","widthInput","heightInput","lockRatio"].forEach(function (id) {
    els[id].addEventListener("input", function () {
      if (id === "qualityRange") els.qualityVal.textContent = els.qualityRange.value;
      readSettings(); updateQualityHint(); invalidateResults();
    });
    els[id].addEventListener("change", function () { readSettings(); updateQualityHint(); });
  });

  function baseRatio() {
    var it = selectedItem() || files[0];
    if (!it || !it.width || !it.height) return null;
    var w = it.width, h = it.height;
    if (it.crop) { w = Math.max(1, Math.round(it.width * it.crop.w)); h = Math.max(1, Math.round(it.height * it.crop.h)); }
    return w / h;
  }
  els.widthInput.addEventListener("input", function () {
    if (!els.lockRatio.checked) return;
    var r = baseRatio(), w = parseInt(els.widthInput.value, 10);
    if (r && w > 0) els.heightInput.value = String(Math.max(1, Math.round(w / r)));
  });
  els.heightInput.addEventListener("input", function () {
    if (!els.lockRatio.checked) return;
    var r = baseRatio(), h = parseInt(els.heightInput.value, 10);
    if (r && h > 0) els.widthInput.value = String(Math.max(1, Math.round(h * r)));
  });
  document.querySelectorAll(".preset-btn").forEach(function (b) {
    b.addEventListener("click", function () {
      els.resizeEnabled.checked = true;
      els.widthInput.value = b.getAttribute("data-width");
      els.widthInput.dispatchEvent(new Event("input", { bubbles: true }));
      readSettings(); invalidateResults();
    });
  });

  /* ---------- helpers ---------- */
  function fmtBytes(n) {
    if (n == null || isNaN(n)) return "—";
    var u = ["B", "KB", "MB", "GB"], i = 0, v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (i === 0 ? String(Math.round(v)) : v.toFixed(v >= 100 ? 0 : 1)) + " " + u[i];
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function sanitizeBase(name) {
    var b = String(name || "photo").replace(/\.[^.]+$/, "").replace(/[^\w\-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    return b || "photo";
  }
  function outName(item, type) {
    var tag = lang === "tr" ? "-islenmis" : "-processed";
    return sanitizeBase(item.name) + tag + (EXT[type] || ".jpg");
  }
  var toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg; els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 3600);
  }
  function showErrors(lines) {
    if (!lines.length) { els.errorBox.hidden = true; els.errorBox.textContent = ""; return; }
    els.errorBox.hidden = false;
    els.errorBox.textContent = lines.join("\n");
  }
  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function selectedItem() { return files.filter(function (f) { return f.id === selectedId; })[0] || null; }
  function updateFileCount() {
    els.fileCount.textContent = files.length ? t("filesSelected", { count: files.length }) : "";
    els.clearBtn.hidden = !files.length;
    els.emptyState.hidden = !!files.length;
    updateQualityHint();
  }

  /* ---------- file list ---------- */
  function renderFiles() {
    els.fileList.innerHTML = files.map(function (it, idx) {
      var sel = it.id === selectedId;
      return '<li class="file-item' + (sel ? " selected" : "") + '" data-id="' + it.id + '">' +
        '<img src="' + it.url + '" alt="">' +
        '<div class="file-meta"><div class="file-name">' + esc(it.name) + '</div>' +
        '<div class="file-sub">' + it.width + "×" + it.height + " · " + fmtBytes(it.size) + (it.crop ? " · ✂" : "") + '</div></div>' +
        '<div class="file-actions">' +
        '<button type="button" class="mini-btn" data-act="up" aria-label="' + esc(t("moveUp")) + '" ' + (idx === 0 ? "disabled" : "") + '>↑</button>' +
        '<button type="button" class="mini-btn" data-act="down" aria-label="' + esc(t("moveDown")) + '" ' + (idx === files.length - 1 ? "disabled" : "") + '>↓</button>' +
        '<button type="button" class="mini-btn" data-act="crop" aria-label="' + esc(t("selectForCrop")) + '">' + (sel ? "✓" : "✂") + '</button>' +
        '<button type="button" class="mini-btn danger" data-act="remove" aria-label="' + esc(t("remove")) + '">✕</button>' +
        '</div></li>';
    }).join("");
    updateFileCount();
  }
  els.fileList.addEventListener("click", function (e) {
    var li = e.target.closest(".file-item"); if (!li) return;
    var id = parseInt(li.getAttribute("data-id"), 10);
    var idx = files.findIndex(function (f) { return f.id === id; });
    if (idx < 0) return;
    var btn = e.target.closest("[data-act]");
    if (!btn) { selectForCrop(id); return; }
    var act = btn.getAttribute("data-act");
    if (act === "up" && idx > 0) { var t1 = files[idx - 1]; files[idx - 1] = files[idx]; files[idx] = t1; }
    else if (act === "down" && idx < files.length - 1) { var t2 = files[idx + 1]; files[idx + 1] = files[idx]; files[idx] = t2; }
    else if (act === "crop") { selectForCrop(id); return; }
    else if (act === "remove") {
      var it = files[idx];
      if (it.url) URL.revokeObjectURL(it.url);
      if (it.result && it.result.url) URL.revokeObjectURL(it.result.url);
      files.splice(idx, 1);
      if (selectedId === id) { selectedId = files.length ? files[0].id : null; loadCropEditor(); }
      toast(t("toastRemoved"));
    }
    renderFiles(); renderResults();
  });
  els.clearBtn.addEventListener("click", function () {
    files.forEach(function (it) { if (it.url) URL.revokeObjectURL(it.url); if (it.result && it.result.url) URL.revokeObjectURL(it.result.url); });
    files = []; selectedId = null; loadCropEditor();
    renderFiles(); renderResults(); showErrors([]);
    toast(t("toastCleared"));
  });

  function decodeImage(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file).then(function (bmp) {
        return { source: bmp, width: bmp.width, height: bmp.height };
      }).catch(function () { return decodeViaImg(file); });
    }
    return decodeViaImg(file);
  }
  function decodeViaImg(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight, _url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode")); };
      img.src = url;
    });
  }
  function addFiles(list) {
    var arr = Array.prototype.slice.call(list || []);
    if (!arr.length) return;
    var errs = [], newcomers = [];
    arr.forEach(function (f) {
      if (!f || (f.type && f.type.indexOf("image/") !== 0)) { errs.push(t("errNotImage", { name: f ? f.name : "?" })); return; }
      newcomers.push(f);
    });
    var pending = newcomers.map(function (f) {
      return decodeImage(f).then(function (d) {
        return { id: uid++, file: f, name: f.name, size: f.size, type: f.type || "", width: d.width, height: d.height,
                 source: d.source, url: URL.createObjectURL(f), crop: null, result: null, status: "waiting", error: null, attempted: false };
      }).catch(function () { errs.push(t("errDecode", { name: f.name })); return null; });
    });
    return Promise.all(pending).then(function (items) {
      var ok = items.filter(Boolean);
      files = files.concat(ok);
      if (ok.length && selectedId == null) selectedId = ok[0].id;
      if (ok.length) { loadCropEditor(); toast(t("toastAdded", { count: ok.length })); }
      renderFiles(); renderResults(); showErrors(errs);
    });
  }
  els.fileInput.addEventListener("change", function () { addFiles(els.fileInput.files); els.fileInput.value = ""; });
  ["dragenter","dragover"].forEach(function (ev) { els.dropZone.addEventListener(ev, function (e) { e.preventDefault(); els.dropZone.classList.add("drag-over"); }); });
  ["dragleave","drop"].forEach(function (ev) { els.dropZone.addEventListener(ev, function (e) { e.preventDefault(); els.dropZone.classList.remove("drag-over"); }); });
  els.dropZone.addEventListener("drop", function (e) { if (e.dataTransfer) addFiles(e.dataTransfer.files); });
  els.dropZone.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target === els.dropZone) { e.preventDefault(); els.fileInput.click(); }
  });

  /* ---------- crop editor ---------- */
  function updateCropInfo() {
    var it = selectedItem();
    els.cropNoImage.hidden = !!it;
    els.cropEditor.hidden = !it;
    if (it) els.cropInfo.textContent = it.name + " · " + it.width + "×" + it.height + (cropDraft && (cropDraft.w < 0.999 || cropDraft.h < 0.999) ? " · " + Math.round(it.width * cropDraft.w) + "×" + Math.round(it.height * cropDraft.h) : "");
  }
  function selectForCrop(id) { selectedId = id; cropDraft = null; loadCropEditor(); renderFiles(); }
  function loadCropEditor() {
    var it = selectedItem();
    els.cropEditor.hidden = !it;
    els.cropNoImage.hidden = !!it;
    if (!it) { cropDraft = null; return; }
    cropDraft = it.crop ? Object.assign({}, it.crop) : { x: 0, y: 0, w: 1, h: 1 };
    if (els.cropImg.getAttribute("src") !== it.url) els.cropImg.src = it.url;
    if (els.cropImg.complete && els.cropImg.naturalWidth) requestAnimationFrame(layoutCropBox);
    els.cropImg.onload = function () { requestAnimationFrame(layoutCropBox); };
    updateCropInfo();
  }
  function wrapRect() { return els.cropImgWrap.getBoundingClientRect(); }
  function layoutCropBox() {
    var it = selectedItem(); if (!it || !cropDraft) return;
    var r = wrapRect(); if (!r.width) return;
    els.cropBox.style.left = (cropDraft.x * r.width) + "px";
    els.cropBox.style.top = (cropDraft.y * r.height) + "px";
    els.cropBox.style.width = (cropDraft.w * r.width) + "px";
    els.cropBox.style.height = (cropDraft.h * r.height) + "px";
    updateCropInfo();
  }
  function clampCrop() {
    if (!cropDraft) return;
    cropDraft.w = Math.max(0.02, Math.min(1, cropDraft.w));
    cropDraft.h = Math.max(0.02, Math.min(1, cropDraft.h));
    cropDraft.x = Math.max(0, Math.min(1 - cropDraft.w, cropDraft.x));
    cropDraft.y = Math.max(0, Math.min(1 - cropDraft.h, cropDraft.y));
  }
  function applyRatio(ratioVal) {
    if (!cropDraft || ratioVal === "free") return;
    var parts = ratioVal.split(":").map(Number); if (parts.length !== 2 || !parts[0] || !parts[1]) return;
    var target = parts[0] / parts[1];
    var it = selectedItem(); if (!it) return;
    var cx = cropDraft.x + cropDraft.w / 2, cy = cropDraft.y + cropDraft.h / 2;
    var cur = (cropDraft.w * it.width) / (cropDraft.h * it.height);
    if (cur > target) cropDraft.w = cropDraft.h * it.height * target / it.width;
    else cropDraft.h = cropDraft.w * it.width / (target * it.height);
    cropDraft.x = cx - cropDraft.w / 2; cropDraft.y = cy - cropDraft.h / 2;
    clampCrop(); layoutCropBox();
  }
  els.cropRatio.addEventListener("change", function () { applyRatio(els.cropRatio.value); });
  els.cropBox.addEventListener("pointerdown", function (e) {
    var handle = e.target.closest(".crop-handle");
    cropDrag = { mode: handle ? handle.getAttribute("data-pos") : "move", sx: e.clientX, sy: e.clientY, start: Object.assign({}, cropDraft) };
    els.cropBox.setPointerCapture && e.pointerId != null && els.cropBox.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  window.addEventListener("pointermove", function (e) {
    if (!cropDrag || !cropDraft) return;
    var r = wrapRect(); if (!r.width) return;
    var dx = (e.clientX - cropDrag.sx) / r.width, dy = (e.clientY - cropDrag.sy) / r.height;
    var s = cropDrag.start, d = Object.assign({}, s);
    if (cropDrag.mode === "move") { d.x = s.x + dx; d.y = s.y + dy; }
    else {
      if (cropDrag.mode.indexOf("l") >= 0) { d.x = s.x + dx; d.w = s.w - dx; }
      if (cropDrag.mode.indexOf("r") >= 0) { d.w = s.w + dx; }
      if (cropDrag.mode.indexOf("t") >= 0) { d.y = s.y + dy; d.h = s.h - dy; }
      if (cropDrag.mode.indexOf("b") >= 0) { d.h = s.h + dy; }
    }
    cropDraft = d; clampCrop();
    var ratio = els.cropRatio.value;
    if (ratio !== "free" && cropDrag.mode !== "move") {
      var parts = ratio.split(":").map(Number), target = parts[0] / parts[1], it = selectedItem();
      if (it) {
        if (cropDrag.mode === "br" || cropDrag.mode === "tl") cropDraft.h = cropDraft.w * it.width / (target * it.height);
        else cropDraft.w = cropDraft.h * it.height * target / it.width;
        clampCrop();
      }
    }
    layoutCropBox();
  });
  window.addEventListener("pointerup", function () { cropDrag = null; });
  els.cropBox.addEventListener("keydown", function (e) {
    var step = e.shiftKey ? 0.05 : 0.01, used = true;
    if (!cropDraft) return;
    if (e.key === "ArrowLeft") cropDraft.x -= step;
    else if (e.key === "ArrowRight") cropDraft.x += step;
    else if (e.key === "ArrowUp") cropDraft.y -= step;
    else if (e.key === "ArrowDown") cropDraft.y += step;
    else used = false;
    if (used) { e.preventDefault(); clampCrop(); layoutCropBox(); }
  });
  els.cropApplyBtn.addEventListener("click", function () {
    var it = selectedItem(); if (!it || !cropDraft) return;
    clampCrop();
    if (cropDraft.w * it.width < 8 || cropDraft.h * it.height < 8) { showErrors([t("errCropMin")]); return; }
    it.crop = (cropDraft.w > 0.999 && cropDraft.h > 0.999 && cropDraft.x < 0.001 && cropDraft.y < 0.001) ? null : Object.assign({}, cropDraft);
    if (it.result && it.result.url) URL.revokeObjectURL(it.result.url);
    it.result = null; it.attempted = false; it.status = "waiting";
    renderFiles(); renderResults();
    toast(t("toastCropApplied", { name: it.name }));
  });
  els.cropResetBtn.addEventListener("click", function () {
    var it = selectedItem(); if (!it) return;
    cropDraft = { x: 0, y: 0, w: 1, h: 1 };
    it.crop = null;
    if (it.result && it.result.url) URL.revokeObjectURL(it.result.url);
    it.result = null; it.attempted = false; it.status = "waiting";
    layoutCropBox(); renderFiles(); renderResults();
    toast(t("toastCropReset"));
  });
  window.addEventListener("resize", layoutCropBox);

  /* ---------- processing ---------- */
  function targetDims(it, cropW, cropH) {
    var s = readSettings();
    if (!s.resizeEnabled) return { w: cropW, h: cropH };
    var w = parseInt(s.width, 10), h = parseInt(s.height, 10);
    if (!w && !h) throw new Error("nosize");
    if (!w) w = Math.max(1, Math.round(h * cropW / cropH));
    if (!h) h = Math.max(1, Math.round(w * cropH / cropW));
    return { w: w, h: h };
  }
  function drawToCanvas(it, type, qualityOverride) {
    var s = readSettings();
    var iw = it.width, ih = it.height, sx = 0, sy = 0, sw = iw, sh = ih;
    if (it.crop) { sx = Math.round(iw * it.crop.x); sy = Math.round(ih * it.crop.y); sw = Math.max(1, Math.round(iw * it.crop.w)); sh = Math.max(1, Math.round(ih * it.crop.h)); }
    var d = targetDims(it, sw, sh);
    var canvas = document.createElement("canvas");
    canvas.width = d.w; canvas.height = d.h;
    var ctx = canvas.getContext("2d");
    if (type === "image/jpeg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, d.w, d.h); }
    ctx.drawImage(it.source, sx, sy, sw, sh, 0, 0, d.w, d.h);
    return { canvas: canvas, w: d.w, h: d.h };
  }
  function canvasToBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      try { canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error("toBlob")); }, type, quality); }
      catch (e) { reject(e); }
    });
  }
  function processItem(it) {
    var type = effectiveType(it);
    var q = type === "image/png" ? undefined : (readSettings().quality / 100);
    var drawn = drawToCanvas(it, type);
    return canvasToBlob(drawn.canvas, type, q).then(function (blob) {
      var finalType = blob.type || type;
      if (type === "image/webp" && finalType !== "image/webp" && !webpFallbackWarned) {
        webpFallbackWarned = true;
        showErrors([t("errWebpFallback")]);
      }
      if (it.result && it.result.url) URL.revokeObjectURL(it.result.url);
      it.result = { blob: blob, url: URL.createObjectURL(blob), name: outName(it, finalType), size: blob.size, type: finalType, w: drawn.w, h: drawn.h };
      it.status = "done"; it.error = null;
    }).catch(function (e) {
      it.status = "error";
      it.error = (e && e.message === "nosize") ? t("errNoSize") : t("errProcessing", { name: it.name });
      throw e;
    });
  }
  function renderResults() {
    var any = files.some(function (f) { return f.attempted; });
    els.resultsSection.hidden = !any;
    if (!any) { els.resultsList.innerHTML = ""; return; }
    els.resultsList.innerHTML = files.filter(function (f) { return f.attempted; }).map(function (it) {
      var badge = it.status === "done" ? "done" : it.status === "error" ? "error" : it.status === "processing" ? "work" : "";
      var st = t(it.status === "done" ? "statusDone" : it.status === "error" ? "statusError" : it.status === "processing" ? "statusProcessing" : "statusWaiting");
      var r = it.result;
      var cmp = r ? '<div class="size-compare">' +
        '<div class="size-box"><span class="muted">' + esc(t("originalSize")) + '</span><b>' + fmtBytes(it.size) + '</b><span class="muted">' + it.width + "×" + it.height + '</span></div>' +
        '<div class="size-box"><span class="muted">' + esc(t("newSize")) + '</span><b>' + fmtBytes(r.size) + '</b><span class="muted">' + r.w + "×" + r.h + '</span></div>' +
        '<div class="size-box"><span class="muted">' + esc(t("savings")) + '</span><b class="' + (r.size < it.size ? "saving" : "") + '">' + (it.size ? Math.round((1 - r.size / it.size) * 100) + "%" : "—") + '</b></div></div>' : "";
      var dl = r ? '<button type="button" class="btn btn-primary" data-dl="' + it.id + '">' + esc(t("download")) + '</button>' : "";
      var err = it.error ? '<p class="hint">' + esc(it.error) + '</p>' : "";
      return '<li class="result-item"><div class="result-head"><span class="result-name">' + esc(it.name) + '</span>' +
        '<span style="display:flex;gap:8px;align-items:center"><span class="badge ' + badge + '">' + esc(st) + '</span>' + dl + '</span></div>' + cmp + err + '</li>';
    }).join("");
  }
  els.resultsList.addEventListener("click", function (e) {
    var b = e.target.closest("[data-dl]"); if (!b) return;
    var it = files.filter(function (f) { return f.id === parseInt(b.getAttribute("data-dl"), 10); })[0];
    if (it && it.result) downloadBlob(it.result.blob, it.result.name);
  });
  function setBusy(busy, label) {
    [els.processBtn, els.zipBtn, els.pdfBtn].forEach(function (b) { b.disabled = busy; });
    els.progressWrap.hidden = !busy;
    if (busy) { els.progressBar.style.width = "0%"; els.actionStatus.textContent = label || ""; }
  }
  function processAll(downloadEach) {
    if (!files.length) { showErrors([t("errNoFiles")]); return Promise.resolve(false); }
    var s = readSettings();
    if (s.resizeEnabled && !s.width && !s.height) { showErrors([t("errNoSize")]); return Promise.resolve(false); }
    showErrors([]); webpFallbackWarned = false;
    setBusy(true, t("processingAll"));
    var done = 0, errors = [];
    var chain = Promise.resolve();
    files.forEach(function (it) {
      it.attempted = true; it.status = "waiting"; it.error = null;
    });
    renderResults();
    files.forEach(function (it) {
      chain = chain.then(function () {
        it.status = "processing"; renderResults();
        els.actionStatus.textContent = t("processingAll") + " " + it.name;
        return processItem(it).then(function () { done++; }).catch(function () { errors.push(it.error || t("errProcessing", { name: it.name })); done++; })
          .then(function () {
            els.progressBar.style.width = Math.round(done / files.length * 100) + "%";
            renderResults();
          });
      });
    });
    return chain.then(function () {
      setBusy(false);
      els.progressWrap.hidden = true;
      var okCount = files.filter(function (f) { return f.status === "done"; }).length;
      if (errors.length) showErrors(errors);
      toast(t("toastProcessed", { done: okCount, total: files.length }));
      renderResults();
      if (downloadEach && okCount) {
        var seq = Promise.resolve();
        files.filter(function (f) { return f.result; }).forEach(function (it) {
          seq = seq.then(function () { downloadBlob(it.result.blob, it.result.name); return new Promise(function (r) { setTimeout(r, 450); }); });
        });
        return seq.then(function () { return true; });
      }
      return okCount > 0;
    });
  }
  function ensureProcessed() {
    var need = files.some(function (f) { return !f.result; });
    if (!need) return Promise.resolve(true);
    return processAll(false);
  }
  els.processBtn.addEventListener("click", function () { processAll(true); });

  /* ---------- ZIP ---------- */
  els.zipBtn.addEventListener("click", function () {
    if (!files.length) { showErrors([t("errNoFiles")]); return; }
    if (typeof JSZip === "undefined") { showErrors([t("errLibs")]); return; }
    setBusy(true, t("makingZip"));
    ensureProcessed().then(function (ok) {
      if (!ok || !files.some(function (f) { return f.result; })) { setBusy(false); els.progressWrap.hidden = true; return null; }
      var zip = new JSZip();
      files.filter(function (f) { return f.result; }).forEach(function (it) { zip.file(it.result.name, it.result.blob); });
      return zip.generateAsync({ type: "blob", compression: "STORE" }, function (meta) {
        els.progressBar.style.width = Math.round(meta.percent) + "%";
        els.actionStatus.textContent = t("makingZip") + " %" + Math.round(meta.percent);
      }).then(function (blob) {
        downloadBlob(blob, lang === "tr" ? "cep-atolyesi.zip" : "pocket-workshop.zip");
        toast(t("toastZipDone"));
      }).catch(function () { showErrors([t("errZip")]); });
    }).then(function () { setBusy(false); els.progressWrap.hidden = true; }).catch(function () { setBusy(false); els.progressWrap.hidden = true; });
  });

  /* ---------- PDF ---------- */
  els.pdfBtn.addEventListener("click", function () {
    if (!files.length) { showErrors([t("errNoFiles")]); return; }
    if (!(window.jspdf && window.jspdf.jsPDF)) { showErrors([t("errLibs")]); return; }
    setBusy(true, t("makingPdf"));
    var s = readSettings();
    if (s.resizeEnabled && !s.width && !s.height) { setBusy(false); els.progressWrap.hidden = true; showErrors([t("errNoSize")]); return; }
    try {
      var JsPDF = window.jspdf.jsPDF;
      var doc = null;
      files.forEach(function (it, idx) {
        var drawn = drawToCanvas(it, "image/jpeg", 0.92);
        var dataUrl = drawn.canvas.toDataURL("image/jpeg", 0.92);
        var landscape = drawn.w > drawn.h;
        if (!doc) doc = new JsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4", compress: true });
        else doc.addPage("a4", landscape ? "landscape" : "portrait");
        var pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight(), m = 12;
        var availW = pw - m * 2, availH = ph - m * 2;
        var scale = Math.min(availW / drawn.w, availH / drawn.h);
        var w = drawn.w * scale, h = drawn.h * scale;
        doc.addImage(dataUrl, "JPEG", m + (availW - w) / 2, m + (availH - h) / 2, w, h);
      });
      els.progressBar.style.width = "100%";
      doc.save(lang === "tr" ? "cep-atolyesi.pdf" : "pocket-workshop.pdf");
      toast(t("toastPdfDone"));
    } catch (e) {
      showErrors([e && e.message === "nosize" ? t("errNoSize") : t("errPdf")]);
    }
    setBusy(false); els.progressWrap.hidden = true;
  });

  /* ---------- install (PWA) ---------- */
  var deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); deferredPrompt = e; els.installBtn.hidden = false;
  });
  els.installBtn.addEventListener("click", function () {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function (choice) {
      if (choice && choice.outcome === "accepted") toast(t("toastInstallDone"));
      deferredPrompt = null; els.installBtn.hidden = true;
    });
  });
  window.addEventListener("appinstalled", function () { deferredPrompt = null; els.installBtn.hidden = true; });

  /* ---------- init ---------- */
  applyTheme(initialTheme);
  setLang(lang, false);
  loadCropEditor();
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
  /* exposed for automated verification */
  window.__PW = { getFiles: function () { return files; }, processAll: processAll, setLang: setLang, t: t };
})();
