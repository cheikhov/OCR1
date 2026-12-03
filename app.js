(function () {
  "use strict";

  const dropzone = document.getElementById("dropzone");
  const chooseBtn = document.getElementById("chooseBtn");
  const fileInput = document.getElementById("fileInput");
  const qualitySelect = document.getElementById("qualitySelect");
  const ocrSelect = document.getElementById("ocrSelect");
  const langSelect = document.getElementById("langSelect");
  const jobsList = document.getElementById("jobsList");
  const emptyState = document.getElementById("emptyState");
  const clearDoneBtn = document.getElementById("clearDoneBtn");

  const cards = [];
  const queue = [];
  let running = false;

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return mb.toFixed(2) + " MB";
    const kb = bytes / 1024;
    if (kb >= 1) return kb.toFixed(1) + " KB";
    return bytes + " B";
  }

  function isTerminal(state) {
    return state === "done" || state === "error" || state === "cancelled";
  }

  function updateClearButton() {
    const anyDone = cards.some((c) => isTerminal(c.state));
    clearDoneBtn.classList.toggle("hidden", !anyDone);
    emptyState.classList.toggle("hidden", cards.length > 0);
  }

  window.addEventListener("beforeunload", function (e) {
    if (cards.some((c) => !isTerminal(c.state))) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  function createCard(file, options) {
    const el = document.createElement("div");
    el.className = "job-card";

    const top = document.createElement("div");
    top.className = "job-top";

    const info = document.createElement("div");
    const title = document.createElement("div");
    title.className = "job-title";
    title.textContent = file.name;
    const meta = document.createElement("div");
    meta.className = "job-meta";
    meta.textContent = `${formatBytes(file.size)} · ${options.dpi} DPI · OCR: ${options.ocr} (${options.lang})`;
    info.appendChild(title);
    info.appendChild(meta);

    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = "Queued";

    top.appendChild(info);
    top.appendChild(badge);

    const track = document.createElement("div");
    track.className = "progress-track";
    const fill = document.createElement("div");
    fill.className = "progress-fill";
    track.appendChild(fill);

    const bottom = document.createElement("div");
    bottom.className = "job-bottom";
    const statusText = document.createElement("div");
    statusText.className = "job-status-text";
    statusText.textContent = "Waiting in queue...";

    const actions = document.createElement("div");
    actions.className = "job-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn btn-danger-outline";
    cancelBtn.textContent = "Cancel";

    const downloadBtn = document.createElement("a");
    downloadBtn.className = "btn btn-success hidden";
    downloadBtn.textContent = "Download DOCX";

    actions.appendChild(cancelBtn);
    actions.appendChild(downloadBtn);
    bottom.appendChild(statusText);
    bottom.appendChild(actions);

    const statsLine = document.createElement("div");
    statsLine.className = "stats-line hidden";

    const errorLine = document.createElement("div");
    errorLine.className = "error-line hidden";

    el.appendChild(top);
    el.appendChild(track);
    el.appendChild(bottom);
    el.appendChild(statsLine);
    el.appendChild(errorLine);

    jobsList.prepend(el);

    const card = {
      file,
      options,
      el,
      badge,
      fill,
      statusText,
      cancelBtn,
      downloadBtn,
      statsLine,
      errorLine,
      state: "queued",
      cancelled: false,
      objectUrl: null,
    };

    cancelBtn.addEventListener("click", () => {
      card.cancelled = true;
      card.cancelBtn.disabled = true;
      if (card.state === "queued") {
        renderState(card, "cancelled", 100, "Cancelled.");
      } else {
        card.statusText.textContent = "Cancelling...";
      }
    });

    cards.push(card);
    updateClearButton();
    return card;
  }

  function renderState(card, state, pct, message, result = null, errorMsg = "") {
    card.state = state;
    const labels = {
      queued: "Queued",
      running: "Converting",
      done: "Done",
      error: "Error",
      cancelled: "Cancelled",
    };
    card.badge.textContent = labels[state] || state;
    card.badge.className = "badge " + state;
    card.fill.className = "progress-fill " + state;
    card.fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    card.statusText.textContent = message;

    if (state === "done" && result) {
      card.cancelBtn.classList.add("hidden");
      if (card.objectUrl) URL.revokeObjectURL(card.objectUrl);
      card.objectUrl = URL.createObjectURL(result.blob);
      const outName = card.file.name.replace(/\.pdf$/i, "") + ".docx";
      card.downloadBtn.href = card.objectUrl;
      card.downloadBtn.download = outName;
      card.downloadBtn.classList.remove("hidden");

      const mb = (result.size_bytes / (1024 * 1024)).toFixed(2);
      const ocrCount = Array.isArray(result.ocr_pages) ? result.ocr_pages.length : 0;
      card.statsLine.textContent =
        `${result.pages} pages · ${result.pictures} images · ${result.shapes} shapes · ${result.textboxes} text boxes · OCR pages: ${ocrCount} · ${mb} MB`;
      card.statsLine.classList.remove("hidden");
    } else if (state === "error") {
      card.cancelBtn.classList.add("hidden");
      card.errorLine.textContent = errorMsg || message;
      card.errorLine.classList.remove("hidden");
    } else if (state === "cancelled") {
      card.cancelBtn.classList.add("hidden");
    }
    updateClearButton();
  }

  async function processCard(card) {
    if (card.cancelled) {
      renderState(card, "cancelled", 100, "Cancelled.");
      return;
    }
    renderState(card, "running", 2, "Reading PDF...");
    try {
      const arrayBuffer = await card.file.arrayBuffer();
      const title = card.file.name.replace(/\.pdf$/i, "");
      const res = await window.PdfDecompose.convertPdfArrayBuffer(arrayBuffer, {
        dpi: card.options.dpi,
        ocrMode: card.options.ocr,
        ocrLang: card.options.lang,
        title,
        shouldCancel: () => card.cancelled,
        onProgress: (cur, tot, msg) => {
          const pct = Math.max(5, Math.min(98, ((cur - 1) / Math.max(1, tot)) * 90 + 5));
          renderState(card, "running", pct, msg);
        },
      });
      if (card.cancelled) {
        renderState(card, "cancelled", 100, "Cancelled.");
        return;
      }
      renderState(card, "done", 100, "Conversion complete.", res);
    } catch (err) {
      if (card.cancelled || (err && String(err.message).includes("cancelled"))) {
        renderState(card, "cancelled", 100, "Cancelled.");
      } else {
        renderState(card, "error", 100, "Conversion failed.", null, (err && err.message) || "Conversion failed");
      }
    }
  }

  async function drainQueue() {
    if (running) return;
    running = true;
    try {
      while (queue.length > 0) {
        const card = queue.shift();
        await processCard(card);
      }
    } finally {
      running = false;
    }
  }

  function enqueueFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const options = {
      dpi: parseInt(qualitySelect.value, 10) || 300,
      ocr: ocrSelect.value || "auto",
      lang: langSelect.value || "auto",
    };
    for (const f of files) {
      const card = createCard(f, options);
      if (!f.name.toLowerCase().endsWith(".pdf")) {
        renderState(card, "error", 100, "Invalid file.", null, "Only .pdf files are supported.");
        continue;
      }
      if (f.size < 1) {
        renderState(card, "error", 100, "Invalid file.", null, "PDF file is empty.");
        continue;
      }
      queue.push(card);
    }
    drainQueue();
  }

  chooseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener("change", () => {
    enqueueFiles(fileInput.files);
    fileInput.value = "";
  });

  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragover");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    enqueueFiles(e.dataTransfer.files);
  });

  clearDoneBtn.addEventListener("click", () => {
    for (let i = cards.length - 1; i >= 0; i--) {
      if (isTerminal(cards[i].state)) {
        if (cards[i].objectUrl) URL.revokeObjectURL(cards[i].objectUrl);
        cards[i].el.remove();
        cards.splice(i, 1);
      }
    }
    updateClearButton();
  });
})();
