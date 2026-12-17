/* =========================================================
   冬日礼物 · 定制工坊
   纯前端：图片在本机压缩，草稿存在 IndexedDB，
   导出 config.js + assets（ZIP 或直接写入网站文件夹）。
   ========================================================= */
(function () {
  "use strict";

  const VERSION = 1;
  const DB_NAME = "winter-gift-studio";
  const DB_STORE = "draft";
  const DRAFT_KEY = "current";

  const MAX_PHOTOS = 12;
  const PHOTO_MAX_SIDE = 1600;
  const PHOTO_QUALITY = 0.86;
  const SCARF_MAX_SIDE = 1200;
  const SCARF_QUALITY = 0.9;
  const MAX_MUSIC_BYTES = 10 * 1024 * 1024;
  const AUDIO_EXTENSIONS = ["mp3", "m4a", "wav", "ogg", "aac"];

  const DEFAULTS = {
    recipientName: "亲爱的你",
    senderName: "一直陪着你的我",
    openingLine: "有一份礼物正在路上…",
    themeTitle: "Happy Birthday & Merry Christmas",
    year: "2026",
    scarfStyle: "camel",
    scarfMonogram: "Forever · 2026",
    scarfQuote: "想把整个冬天的温暖，都绕在你身边",
    scarfTexture: "",
    christmasBgmUrl: "",
    birthdayBgmUrl: "",
    bgmUrl: "",
    photos: [],
    showUploadButton: false,
    letterTitle: "生日快乐，也祝你圣诞快乐",
    letterLines: [
      "写给亲爱的你：",
      "很幸运，你的生日总和冬天的浪漫撞个满怀。",
      "愿新的一岁，夜空里的每一颗星都为你亮着，",
      "吹灭蜡烛时许下的愿望，都能慢慢发芽成真。",
      "冬天或许有点冷，但这条围巾替我先拥抱你——",
      "生日快乐，也祝你圣诞快乐，往后岁岁常欢愉。",
    ],
  };

  const SCARF_PALETTES = {
    camel: {
      label: "暖驼格纹",
      stops: ["#dfc095", "#d5b182", "#caa270"],
      darkCheck: "rgba(174, 128, 74, 0.22)",
      triStripe: "rgba(255, 251, 245, 0.56)",
      fineAccent: "rgba(255, 253, 249, 0.34)",
      fringe: "#efe4d2",
      patchBg: "#eef0f3",
      patchBorder: "rgba(150, 160, 178, 0.65)",
      patchInk: "#1b3270",
    },
    burgundy: {
      label: "圣诞酒红",
      stops: ["#8c222e", "#761823", "#5d1019"],
      darkCheck: "rgba(20, 48, 30, 0.44)",
      triStripe: "rgba(248, 238, 224, 0.44)",
      fineAccent: "rgba(232, 198, 126, 0.52)",
      fringe: "#ead8c4",
      patchBg: "#f2ece2",
      patchBorder: "rgba(168, 134, 82, 0.72)",
      patchInk: "#66141e",
    },
    oatmeal: {
      label: "静奢燕麦",
      stops: ["#efe7da", "#e5dac7", "#d9cbb4"],
      darkCheck: "rgba(156, 132, 102, 0.2)",
      triStripe: "rgba(255, 253, 249, 0.66)",
      fineAccent: "rgba(148, 120, 86, 0.32)",
      fringe: "#f5efe4",
      patchBg: "#ebe4d8",
      patchBorder: "rgba(148, 126, 98, 0.68)",
      patchInk: "#4d3822",
    },
  };

  const state = {
    ready: false,
    config: cloneDefaults(),
    photos: [], // { id, name, blob, url, width, height }
    scarf: null, // { name, blob, url }
    scarfImage: null, // HTMLImageElement used by the fabric canvas
    scarfPreviewUrl: "",
    music: {
      christmas: null, // { name, blob, url, ext }
      birthday: null,
    },
    synthPreviewUrls: {
      christmas: "",
      birthday: "",
    },
  };

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.prototype.slice.call((root || document).querySelectorAll(selector));

  const els = {};
  let saveTimer = null;
  let statusTimer = null;
  let toastTimer = null;
  let currentScene = "opening";

  /* ---------------------------------------------------------
     Boot
     --------------------------------------------------------- */

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    cacheElements();
    syncHeaderHeight();
    syncForm();
    bindEvents();
    drawFabric();
    renderPreview();
    renderSummary();
    renderPhotos();

    loadDraft()
      .catch((error) => {
        console.warn("读取草稿失败", error);
      })
      .then(() => {
        state.ready = true;
        syncForm();
        renderAll();
      });
  }

  function cacheElements() {
    els.saveState = $("#save-state");
    els.steps = $$(".step");
    els.sceneTabs = $$(".scene-tab");
    els.scenes = $$(".scene");
    els.photoInput = $("#photo-input");
    els.photoDrop = $("#photo-drop");
    els.photoGrid = $("#photo-grid");
    els.photoCount = $("#photo-count-label");
    els.photoSize = $("#photo-size-label");
    els.scarfInput = $("#scarf-input");
    els.scarfRemove = $("#scarf-remove");
    els.scarfCanvas = $("#scarf-canvas");
    els.scarfStylePills = $$("[data-scarf-style]");
    els.letterLines = $("#letter-lines");
    els.letterCount = $("#letter-line-count");
    els.musicTracks = {
      christmas: {
        input: $("#music-christmas-input"),
        drop: $("#music-christmas-drop"),
        card: $("#music-christmas-card"),
        name: $("#music-christmas-name"),
        size: $("#music-christmas-size"),
        preview: $("#music-christmas-preview"),
        remove: $("#music-christmas-remove"),
        synthBtn: $("#btn-synth-christmas"),
      },
      birthday: {
        input: $("#music-birthday-input"),
        drop: $("#music-birthday-drop"),
        card: $("#music-birthday-card"),
        name: $("#music-birthday-name"),
        size: $("#music-birthday-size"),
        preview: $("#music-birthday-preview"),
        remove: $("#music-birthday-remove"),
        synthBtn: $("#btn-synth-birthday"),
      },
    };
    els.synthPreview = $("#synth-preview-audio");
    els.showUpload = $("#show-upload-toggle");
    els.summary = $("#summary");
    els.toast = $("#toast");
    els.btnFolder = $("#btn-save-folder");
    els.btnZip = $("#btn-download-zip");
    els.btnConfig = $("#btn-download-config");
    els.btnClear = $("#btn-clear-draft");
    els.btnExportTop = $("#btn-export-top");

    els.pv = {
      badge: $("#pv-badge"),
      to: $("#pv-to"),
      line: $("#pv-line"),
      title: $("#pv-title"),
      photoWall: $("#pv-photo-wall"),
      photoHint: $("#pv-photo-hint"),
      scarf: $("#pv-scarf"),
      quote: $("#pv-quote"),
      meta: $("#pv-meta"),
      year: $("#pv-year"),
      letterTitle: $("#pv-letter-title"),
      letterBody: $("#pv-letter-body"),
      letterSign: $("#pv-letter-sign"),
    };
  }

  function bindEvents() {
    // 文本字段
    $$("[data-field]").forEach((input) => {
      input.addEventListener("input", () => {
        const key = input.dataset.field;
        state.config[key] = input.value;
        if (key === "scarfMonogram") drawFabric();
        renderPreview();
        renderSummary();
        scheduleSave();
      });
      input.addEventListener("blur", () => {
        const key = input.dataset.field;
        const cleaned = cleanLine(input.value);
        if (cleaned !== input.value) {
          input.value = cleaned;
          state.config[key] = cleaned;
          renderPreview();
          scheduleSave();
        }
      });
    });

    // 信件正文
    els.letterLines.addEventListener("input", () => {
      state.config.letterLines = parseLetterLines(els.letterLines.value);
      els.letterCount.textContent = String(state.config.letterLines.length);
      renderPreview();
      renderSummary();
      scheduleSave();
    });

    // 照片
    els.photoInput.addEventListener("change", () => {
      addPhotos(els.photoInput.files);
      els.photoInput.value = "";
    });

    ["dragenter", "dragover"].forEach((type) => {
      els.photoDrop.addEventListener(type, (event) => {
        event.preventDefault();
        event.stopPropagation();
        els.photoDrop.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach((type) => {
      els.photoDrop.addEventListener(type, (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (type === "dragleave" && els.photoDrop.contains(event.relatedTarget)) return;
        els.photoDrop.classList.remove("is-dragover");
      });
    });
    els.photoDrop.addEventListener("drop", (event) => {
      if (event.dataTransfer && event.dataTransfer.files) addPhotos(event.dataTransfer.files);
    });

    // 围巾配色预设与上传
    els.scarfStylePills.forEach((btn) => {
      btn.addEventListener("click", () => {
        const styleKey = btn.dataset.scarfStyle;
        if (!SCARF_PALETTES[styleKey]) return;
        state.config.scarfStyle = styleKey;
        if (state.scarf) {
          URL.revokeObjectURL(state.scarf.url);
          state.scarf = null;
          state.scarfImage = null;
          els.scarfRemove.hidden = true;
        }
        syncScarfStylePills();
        drawFabric();
        renderPreview();
        renderSummary();
        scheduleSave();
      });
    });

    els.scarfInput.addEventListener("change", () => {
      const file = els.scarfInput.files && els.scarfInput.files[0];
      els.scarfInput.value = "";
      if (file) setScarf(file);
    });
    els.scarfRemove.addEventListener("click", clearScarf);

    // 双段音乐上传与试听
    ["christmas", "birthday"].forEach((slot) => {
      const ui = els.musicTracks[slot];
      if (!ui) return;
      ui.input.addEventListener("change", () => {
        const file = ui.input.files && ui.input.files[0];
        ui.input.value = "";
        if (file) setTrackMusic(slot, file);
      });
      ui.remove.addEventListener("click", () => clearTrackMusic(slot));
      ui.drop.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          ui.input.click();
        }
      });
      if (ui.synthBtn) {
        ui.synthBtn.addEventListener("click", () => playBuiltInPreview(slot));
      }
    });

    // 照片开关
    els.showUpload.addEventListener("change", () => {
      state.config.showUploadButton = els.showUpload.checked;
      scheduleSave();
    });

    // 顶部与步骤导航
    els.btnExportTop.addEventListener("click", () => goToStep("export"));

    els.steps.forEach((step) => {
      step.addEventListener("click", () => {
        const name = step.dataset.step;
        goToStep(name);
        const scene = sceneForStep(name);
        if (scene) setScene(scene);
      });
    });

    els.sceneTabs.forEach((tab) => {
      tab.addEventListener("click", () => setScene(tab.dataset.scene));
    });

    // 导出
    els.btnZip.addEventListener("click", () => runExport(els.btnZip, downloadZip));
    els.btnFolder.addEventListener("click", () => runExport(els.btnFolder, saveToFolder));
    els.btnConfig.addEventListener("click", downloadConfigOnly);

    // 草稿
    $$(".js-clear-draft").forEach((button) => {
      button.addEventListener("click", clearDraft);
    });

    // 阻止把文件拖到页面空白处后直接打开
    ["dragover", "drop"].forEach((type) => {
      window.addEventListener(type, (event) => {
        if (event.target.closest && event.target.closest(".dropzone")) return;
        event.preventDefault();
      });
    });

    // 粘贴截图
    document.addEventListener("paste", (event) => {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const items = event.clipboardData && event.clipboardData.items;
      if (!items) return;
      const files = [];
      for (let i = 0; i < items.length; i += 1) {
        if (items[i].type.indexOf("image/") === 0) {
          const file = items[i].getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length) {
        event.preventDefault();
        addPhotos(files);
        toast("已粘贴 " + files.length + " 张图片");
      }
    });

    // 滚动时高亮当前步骤
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const name = entry.target.dataset.panel;
            setActiveStep(name);
            const scene = sceneForStep(name);
            if (scene && scene !== currentScene) setScene(scene);
          });
        },
        { rootMargin: "-25% 0px -60% 0px", threshold: 0 }
      );
      $$("[data-panel]").forEach((panel) => observer.observe(panel));
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden" && state.ready) saveDraft();
    });

    // 让上传区可以用键盘操作
    [[els.photoDrop, els.photoInput]].forEach(([zone, input]) => {
      zone.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          input.click();
        }
      });
    });
    const scarfLabel = document.querySelector('label[for="scarf-input"]');
    if (scarfLabel) {
      scarfLabel.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          els.scarfInput.click();
        }
      });
    }

    // 直接双击打开的 file:// 页面无法加载 3D 模块，引导用户用本地服务器
    $$('a[href="./index.html"]').forEach((link) => {
      link.addEventListener("click", (event) => {
        if (window.location.protocol !== "file:") return;
        event.preventDefault();
        toast("双击打开时浏览器会拦截 3D 资源，请先运行「本地预览.command」再预览", true);
      });
    });

    window.addEventListener("resize", syncHeaderHeight);
    if (window.ResizeObserver) {
      new ResizeObserver(syncHeaderHeight).observe(document.querySelector(".topbar"));
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(syncHeaderHeight);
    }
  }

  function syncHeaderHeight() {
    const topbar = document.querySelector(".topbar");
    if (!topbar) return;
    document.documentElement.style.setProperty("--header-h", topbar.offsetHeight + "px");
  }

  /* ---------------------------------------------------------
     Form / state
     --------------------------------------------------------- */

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULTS));
  }

  function syncForm() {
    $$("[data-field]").forEach((input) => {
      const key = input.dataset.field;
      const value = state.config[key];
      input.value = value == null ? "" : String(value);
    });
    els.letterLines.value = (state.config.letterLines || []).join("\n");
    els.letterCount.textContent = String((state.config.letterLines || []).length);
    els.showUpload.checked = !!state.config.showUploadButton;
    syncScarfStylePills();
  }

  function syncScarfStylePills() {
    const active = SCARF_PALETTES[state.config.scarfStyle] ? state.config.scarfStyle : "camel";
    els.scarfStylePills.forEach((btn) => {
      const isSelected = btn.dataset.scarfStyle === active && !state.scarf;
      btn.classList.toggle("is-active", isSelected);
      btn.setAttribute("aria-checked", isSelected ? "true" : "false");
    });
  }

  function cleanLine(value) {
    return String(value == null ? "" : value)
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseLetterLines(value) {
    return String(value || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8);
  }

  function renderAll() {
    renderPhotos();
    drawFabric();
    renderPreview();
    renderSummary();
  }

  /* ---------------------------------------------------------
     Scene / step navigation
     --------------------------------------------------------- */

  const STEP_SCENE = {
    opening: "opening",
    photos: "photos",
    gift: "gift",
    letter: "letter",
    music: "letter",
    export: "opening",
  };

  function sceneForStep(step) {
    return STEP_SCENE[step] || null;
  }

  function goToStep(name) {
    const panel = document.getElementById("panel-" + name);
    if (!panel) return;
    setActiveStep(name);
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function setActiveStep(name) {
    els.steps.forEach((step) => {
      const active = step.dataset.step === name;
      step.classList.toggle("is-active", active);
      if (active) {
        step.setAttribute("aria-current", "true");
        if (els.steps.scrollWidth > els.steps.clientWidth) {
          const left = step.offsetLeft - (els.steps.clientWidth - step.offsetWidth) / 2;
          els.steps.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
        }
      } else {
        step.removeAttribute("aria-current");
      }
    });
  }

  function setScene(name) {
    currentScene = name;
    els.sceneTabs.forEach((tab) => {
      const active = tab.dataset.scene === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    els.scenes.forEach((scene) => {
      scene.classList.toggle("is-active", scene.dataset.scene === name);
    });
  }

  /* ---------------------------------------------------------
     Photos
     --------------------------------------------------------- */

  function addPhotos(fileList) {
    const files = Array.prototype.slice.call(fileList || []).filter((file) => file.type.indexOf("image/") === 0);
    if (!files.length) {
      toast("请选择图片文件（JPG / PNG / WebP）", true);
      return;
    }
    const room = MAX_PHOTOS - state.photos.length;
    if (room <= 0) {
      toast("最多放 " + MAX_PHOTOS + " 张照片，先删掉几张吧", true);
      return;
    }
    const accepted = files.slice(0, room);
    if (files.length > room) {
      toast("最多 " + MAX_PHOTOS + " 张，已添加前 " + room + " 张", true);
    }

    els.photoDrop.classList.add("is-busy");

    (async () => {
      let failed = 0;
      for (let i = 0; i < accepted.length; i += 1) {
        try {
          const compressed = await compressImage(accepted[i], PHOTO_MAX_SIDE, PHOTO_QUALITY);
          state.photos.push({
            id: "p" + Date.now() + "_" + i + "_" + Math.random().toString(36).slice(2, 7),
            name: accepted[i].name || "photo",
            blob: compressed.blob,
            url: URL.createObjectURL(compressed.blob),
            width: compressed.width,
            height: compressed.height,
          });
          renderPhotos();
          renderPreview();
          renderSummary();
        } catch (error) {
          console.warn("照片处理失败", error);
          failed += 1;
        }
      }
      els.photoDrop.classList.remove("is-busy");
      if (failed) toast("有 " + failed + " 张照片读取失败，已跳过", true);
      else if (accepted.length) toast("已添加 " + accepted.length + " 张照片");
      scheduleSave();
    })();
  }

  function renderPhotos() {
    if (!els.photoGrid) return;
    els.photoGrid.textContent = "";
    const fragment = document.createDocumentFragment();

    state.photos.forEach((photo, index) => {
      const item = document.createElement("div");
      item.className = "photo-item";

      const img = document.createElement("img");
      img.src = photo.url;
      img.alt = "照片 " + (index + 1);
      img.loading = "lazy";

      const badge = document.createElement("span");
      badge.className = "photo-index";
      badge.textContent = String(index + 1).padStart(2, "0");

      const del = document.createElement("button");
      del.className = "photo-del";
      del.type = "button";
      del.textContent = "×";
      del.title = "删除这张照片";
      del.setAttribute("aria-label", "删除第 " + (index + 1) + " 张照片");
      del.addEventListener("click", () => removePhoto(photo.id));

      item.append(img, badge, del);
      fragment.appendChild(item);
    });

    els.photoGrid.appendChild(fragment);

    const count = state.photos.length;
    els.photoCount.textContent = count
      ? count + " 张照片 · 会随机挂在圣诞树上"
      : "还没有照片，将显示默认纪念卡片";
    const bytes = state.photos.reduce((sum, photo) => sum + photo.blob.size, 0);
    els.photoSize.textContent = count ? formatBytes(bytes) : "";
  }

  function removePhoto(id) {
    const index = state.photos.findIndex((photo) => photo.id === id);
    if (index === -1) return;
    const [photo] = state.photos.splice(index, 1);
    URL.revokeObjectURL(photo.url);
    renderPhotos();
    renderPreview();
    renderSummary();
    scheduleSave();
  }

  /* ---------------------------------------------------------
     Scarf
     --------------------------------------------------------- */

  function setScarf(file) {
    if (file.type.indexOf("image/") !== 0) {
      toast("围巾照片需要是图片文件", true);
      return;
    }
    (async () => {
      try {
        const compressed = await compressImage(file, SCARF_MAX_SIDE, SCARF_QUALITY);
        if (state.scarf) URL.revokeObjectURL(state.scarf.url);
        state.scarf = {
          name: file.name || "scarf.jpg",
          blob: compressed.blob,
          url: URL.createObjectURL(compressed.blob),
        };
        els.scarfRemove.hidden = false;
        els.scarfInput.value = "";
        syncScarfStylePills();
        drawFabric();
        renderPreview();
        renderSummary();
        scheduleSave();
        toast("围巾照片已换上");
      } catch (error) {
        console.warn(error);
        toast("这张围巾照片读取失败，换一张试试", true);
      }
    })();
  }

  function clearScarf() {
    if (!state.scarf) return;
    URL.revokeObjectURL(state.scarf.url);
    state.scarf = null;
    state.scarfImage = null;
    els.scarfRemove.hidden = true;
    syncScarfStylePills();
    drawFabric();
    renderPreview();
    renderSummary();
    scheduleSave();
    toast("已改回内置羊绒格纹");
  }

  function drawFabric() {
    const canvas = els.scarfCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const S = canvas.width;
    if (!ctx) return;

    ctx.clearRect(0, 0, S, S);

    // 1. 深邃丝绒展台背景
    const bg = ctx.createRadialGradient(S * 0.46, S * 0.38, S * 0.05, S * 0.5, S * 0.5, S * 0.72);
    bg.addColorStop(0, "#241b16");
    bg.addColorStop(1, "#0d0b0c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    const palette = SCARF_PALETTES[state.config.scarfStyle] || SCARF_PALETTES.camel;

    if (state.scarf && (!state.scarfImage || state.scarfImage.src !== state.scarf.url)) {
      const image = new Image();
      image.onload = function () {
        state.scarfImage = image;
        drawFabric();
        renderPreview();
      };
      image.src = state.scarf.url;
    }

    const paintPatternInPath = (drawShape, bx, by, bw, bh, withShadow) => {
      ctx.save();
      if (withShadow) {
        ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
        ctx.shadowBlur = 20;
        ctx.shadowOffsetY = 9;
      }
      ctx.beginPath();
      drawShape();
      ctx.fillStyle = palette.stops[1];
      ctx.fill();
      ctx.shadowColor = "transparent";

      ctx.save();
      ctx.beginPath();
      drawShape();
      ctx.clip();

      if (state.scarf && state.scarfImage) {
        drawImageCover(ctx, state.scarfImage, bx, by, bw, bh);
      } else {
        const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        g.addColorStop(0, palette.stops[0]);
        g.addColorStop(0.5, palette.stops[1]);
        g.addColorStop(1, palette.stops[2]);
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, bw, bh);

        // 45° 三道平行奶白条纹大格纹
        ctx.save();
        ctx.translate(bx + bw / 2, by + bh / 2);
        ctx.rotate(Math.PI / 4);
        const span = Math.ceil(Math.hypot(bw, bh) * 1.25);
        const step = S * 0.26;
        const sw = step * 0.068;
        const gap = step * 0.115;
        const center = step * 0.48;

        ctx.fillStyle = palette.darkCheck;
        for (let k = -span; k < span; k += step) {
          ctx.fillRect(k - step * 0.08, -span, step * 0.16, span * 2);
          ctx.fillRect(-span, k - step * 0.08, span * 2, step * 0.16);
        }
        for (let k = -span; k < span; k += step) {
          ctx.fillStyle = palette.triStripe;
          [-gap, 0, gap].forEach((off) => {
            const p = k + center + off - sw / 2;
            ctx.fillRect(p, -span, sw, span * 2);
            ctx.fillRect(-span, p, span * 2, sw);
          });
          ctx.fillStyle = palette.fineAccent;
          ctx.fillRect(k + center - sw * 0.18, -span, sw * 0.36, span * 2);
          ctx.fillRect(-span, k + center - sw * 0.18, span * 2, sw * 0.36);
        }
        ctx.restore();
      }

      drawTwill(ctx, S);

      const foldSheen = ctx.createLinearGradient(bx, by, bx + bw, by);
      foldSheen.addColorStop(0, "rgba(24, 14, 6, 0.18)");
      foldSheen.addColorStop(0.32, "rgba(255, 250, 242, 0.11)");
      foldSheen.addColorStop(0.96, "rgba(24, 14, 6, 0.18)");
      ctx.fillStyle = foldSheen;
      ctx.fillRect(bx, by, bw, bh);

      ctx.restore();
      ctx.restore();
    };

    const fringeColor = state.scarf ? "#e6d8c5" : palette.fringe;

    // 2. 右侧背后微斜探出的次级短下摆 + 第二排纤细流苏
    const backX = S * 0.48;
    const backY = S * 0.17;
    const backW = S * 0.28;
    const backH = S * 0.57;
    ctx.strokeStyle = fringeColor;
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    for (let i = 0; i <= 12; i++) {
      const tx = backX + 8 + (i / 12) * (backW - 16);
      ctx.beginPath();
      ctx.moveTo(tx, backY + backH - 2);
      ctx.lineTo(tx + 2, backY + backH + S * 0.07);
      ctx.stroke();
    }
    paintPatternInPath(
      () => roundRect(ctx, backX, backY, backW, backH, 6),
      backX,
      backY,
      backW,
      backH,
      true
    );

    // 3. 正面宽幅垂坠主片 + 底部纤细流苏须 + 竖版宝蓝骑士织唛
    const mainX = S * 0.25;
    const mainY = S * 0.14;
    const mainW = S * 0.43;
    const mainH = S * 0.69;

    ctx.strokeStyle = fringeColor;
    ctx.lineWidth = 2.1;
    for (let i = 0; i <= 20; i++) {
      const tx = mainX + 8 + (i / 20) * (mainW - 16);
      const sway = Math.sin(i * 0.8) * 2;
      ctx.beginPath();
      ctx.moveTo(tx, mainY + mainH - 2);
      ctx.lineTo(tx + sway, mainY + mainH + S * 0.085);
      ctx.stroke();
    }
    paintPatternInPath(
      () => roundRect(ctx, mainX, mainY, mainW, mainH, 6),
      mainX,
      mainY,
      mainW,
      mainH,
      true
    );
    drawPatchInRect(ctx, mainX, mainY, mainW, mainH, S, palette);

    // 4. 顶部标志性斜向三角翻折领片（复刻实拍图 2 左上构图）
    paintPatternInPath(
      () => {
        ctx.moveTo(S * 0.2, S * 0.15);
        ctx.lineTo(S * 0.29, S * 0.05);
        ctx.lineTo(S * 0.72, S * 0.18);
        ctx.lineTo(S * 0.49, S * 0.32);
        ctx.closePath();
      },
      S * 0.18,
      S * 0.04,
      S * 0.56,
      S * 0.3,
      true
    );

    try {
      state.scarfPreviewUrl = canvas.toDataURL("image/png");
    } catch {
      state.scarfPreviewUrl = "";
    }
  }

  function drawCrestMini(ctx, cx, cy, scale, inkColor) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = inkColor;
    ctx.strokeStyle = inkColor;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(-24, -7);
    ctx.quadraticCurveTo(-28, -22, -38, -28);
    ctx.quadraticCurveTo(-46, -30, -49, -21);
    ctx.quadraticCurveTo(-42, -17, -36, -18);
    ctx.quadraticCurveTo(-30, -4, -22, 10);
    ctx.quadraticCurveTo(4, 15, 28, 7);
    ctx.quadraticCurveTo(33, -4, 22, -11);
    ctx.quadraticCurveTo(6, -13, -14, -10);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-24, 2);
    ctx.quadraticCurveTo(-40, 7, -46, 18);
    ctx.moveTo(-18, 5);
    ctx.quadraticCurveTo(-31, 14, -33, 25);
    ctx.moveTo(20, 6);
    ctx.quadraticCurveTo(34, 15, 39, 27);
    ctx.moveTo(14, 7);
    ctx.quadraticCurveTo(23, 18, 24, 28);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-9, -10);
    ctx.lineTo(-5, -31);
    ctx.lineTo(5, -31);
    ctx.lineTo(7, -10);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-1, -37, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(-50, -38);
    ctx.lineTo(34, -2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(6, -14);
    ctx.quadraticCurveTo(24, -21, 44, -14);
    ctx.quadraticCurveTo(34, -6, 42, 1);
    ctx.quadraticCurveTo(24, -2, 10, -13);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPatchInRect(ctx, rx, ry, rw, rh, S, palette) {
    // 竖版长方形冷白织唛贴标
    const width = rw * 0.25;
    const height = rw * 0.35;
    const cx = rx + rw * 0.69;
    const cy = ry + rh - height * 0.5 - rw * 0.08;
    const x = cx - width / 2;
    const y = cy - height / 2;

    ctx.save();
    ctx.fillStyle = "rgba(28, 16, 6, 0.26)";
    roundRect(ctx, x + 2, y + 3, width, height, 3);
    ctx.fill();

    ctx.fillStyle = palette.patchBg;
    roundRect(ctx, x, y, width, height, 3);
    ctx.fill();

    ctx.strokeStyle = palette.patchBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 2, y + 2, width - 4, height - 4);

    ctx.fillStyle = palette.patchInk;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = (cleanLine(state.config.scarfMonogram) || DEFAULTS.scarfMonogram).toUpperCase();
    let fontSize = Math.max(7, width * 0.12);
    ctx.font = '700 ' + Math.round(fontSize) + 'px "Georgia", "Songti SC", serif';
    while (fontSize > 6 && ctx.measureText(label).width > width * 0.84) {
      fontSize -= 0.5;
      ctx.font = '700 ' + fontSize.toFixed(1) + 'px "Georgia", "Songti SC", serif';
    }
    ctx.fillText(label, cx, y + height * 0.23);

    drawCrestMini(ctx, cx + 1, y + height * 0.66, width / 138, palette.patchInk);
    ctx.restore();
  }

  function drawTwill(ctx, S) {
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
    for (let x = -S; x < S; x += 7) {
      ctx.fillRect(x, -S, 1.4, S * 2);
    }
    ctx.fillStyle = "rgba(50, 28, 10, 0.035)";
    for (let x = -S + 3; x < S; x += 14) {
      ctx.fillRect(x, -S, 1, S * 2);
    }
    ctx.restore();

    // 边缘压暗，像织物的厚度
    const vignette = ctx.createRadialGradient(S / 2, S / 2, S * 0.30, S / 2, S / 2, S * 0.78);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(30, 16, 4, 0.24)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, S, S);
  }

  function roundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function drawImageCover(ctx, image, x, y, width, height) {
    const scale = Math.max(width / image.width, height / image.height);
    const drawWidth = image.width * scale;
    const drawHeight = image.height * scale;
    ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
  }

  /* ---------------------------------------------------------
     Music (Dual-track upload + built-in stereo preview)
     --------------------------------------------------------- */

  function buildSynthPreviewWav(kind) {
    if (state.synthPreviewUrls[kind]) return state.synthPreviewUrls[kind];
    const sampleRate = 11025;
    const notes =
      kind === "christmas"
        ? [
            { f: 392.0, d: 0.44 }, { f: 523.25, d: 0.44 }, { f: 523.25, d: 0.22 },
            { f: 587.33, d: 0.22 }, { f: 523.25, d: 0.22 }, { f: 493.88, d: 0.22 },
            { f: 440.0, d: 0.44 }, { f: 440.0, d: 0.44 }, { f: 440.0, d: 0.44 },
            { f: 587.33, d: 0.44 }, { f: 587.33, d: 0.22 }, { f: 659.25, d: 0.22 },
            { f: 587.33, d: 0.22 }, { f: 523.25, d: 0.22 }, { f: 493.88, d: 0.44 },
            { f: 392.0, d: 0.44 }, { f: 392.0, d: 0.44 },
            { f: 659.25, d: 0.44 }, { f: 659.25, d: 0.22 }, { f: 698.46, d: 0.22 },
            { f: 659.25, d: 0.22 }, { f: 587.33, d: 0.22 }, { f: 523.25, d: 0.44 },
            { f: 440.0, d: 0.44 }, { f: 392.0, d: 0.22 }, { f: 392.0, d: 0.22 },
            { f: 440.0, d: 0.44 }, { f: 587.33, d: 0.44 }, { f: 493.88, d: 0.44 },
            { f: 523.25, d: 1.05 }
          ]
        : [
            { f: 392.0, d: 0.42 }, { f: 392.0, d: 0.42 }, { f: 440.0, d: 0.72 },
            { f: 392.0, d: 0.72 }, { f: 523.25, d: 0.72 }, { f: 493.88, d: 1.2 },
            { f: 392.0, d: 0.42 }, { f: 392.0, d: 0.42 }, { f: 440.0, d: 0.72 },
            { f: 392.0, d: 0.72 }, { f: 587.33, d: 0.72 }, { f: 523.25, d: 1.2 }
          ];

    const totalSec = notes.reduce((s, n) => s + n.d, 0) + 0.3;
    const totalSamples = Math.floor(totalSec * sampleRate);
    const mix = new Float32Array(totalSamples);
    let tCursor = 0;
    notes.forEach((n) => {
      const start = Math.floor(tCursor * sampleRate);
      const len = Math.floor(Math.min(1.0, n.d + 0.38) * sampleRate);
      const w = 2 * Math.PI * n.f;
      for (let i = 0; i < len && start + i < totalSamples; i++) {
        const t = i / sampleRate;
        const env = Math.min(1, t / 0.012) * Math.exp(-t * 3.4);
        mix[start + i] += (Math.sin(w * t) * 0.76 + Math.sin(w * 2 * t) * 0.22) * 0.38 * env;
      }
      tCursor += n.d;
    });

    const buf = new ArrayBuffer(44 + totalSamples * 2);
    const v = new DataView(buf);
    const wr = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
    wr(0, "RIFF"); v.setUint32(4, 36 + totalSamples * 2, true); wr(8, "WAVE"); wr(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); wr(36, "data");
    v.setUint32(40, totalSamples * 2, true);
    for (let i = 0; i < totalSamples; i++) {
      v.setInt16(44 + i * 2, Math.round(Math.max(-0.95, Math.min(0.95, mix[i])) * 32767), true);
    }
    const url = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
    state.synthPreviewUrls[kind] = url;
    return url;
  }

  function playBuiltInPreview(kind) {
    const audioEl = els.synthPreview;
    if (!audioEl) return;
    const url = buildSynthPreviewWav(kind);
    if (audioEl.src === url && !audioEl.paused) {
      audioEl.pause();
      return;
    }
    audioEl.src = url;
    audioEl.hidden = false;
    audioEl.play().catch(() => {});
    toast(kind === "christmas" ? "正在试听：内置圣诞八音盒" : "正在试听：内置生日八音盒");
  }

  function setTrackMusic(slot, file) {
    if (file.type.indexOf("audio/") !== 0 && !/\.(mp3|m4a|wav|ogg|aac)$/i.test(file.name || "")) {
      toast("请选择音频文件（MP3 / M4A / WAV / OGG）", true);
      return;
    }
    if (file.size > MAX_MUSIC_BYTES) {
      toast("音乐超过 10 MB，换一首小一点的文件吧", true);
      return;
    }
    const ext = audioExtension(file);
    if (!ext) {
      toast("暂时只支持 MP3 / M4A / WAV / OGG / AAC", true);
      return;
    }

    if (state.music[slot]) URL.revokeObjectURL(state.music[slot].url);
    state.music[slot] = {
      name: file.name || "bgm-" + slot + "." + ext,
      blob: file,
      url: URL.createObjectURL(file),
      ext: ext,
    };

    const ui = els.musicTracks[slot];
    ui.name.textContent = state.music[slot].name;
    ui.size.textContent = formatBytes(file.size);
    ui.preview.src = state.music[slot].url;
    ui.card.hidden = false;
    ui.drop.hidden = true;
    renderSummary();
    scheduleSave();
    toast((slot === "christmas" ? "圣诞主题曲" : "生日快乐曲") + "已添加");
  }

  function clearTrackMusic(slot) {
    if (!state.music[slot]) return;
    URL.revokeObjectURL(state.music[slot].url);
    state.music[slot] = null;
    const ui = els.musicTracks[slot];
    ui.preview.removeAttribute("src");
    ui.preview.load();
    ui.card.hidden = true;
    ui.drop.hidden = false;
    renderSummary();
    scheduleSave();
    toast("已改回内置八音盒旋律");
  }

  function audioExtension(file) {
    const name = (file.name || "").toLowerCase();
    const match = name.match(/\.([a-z0-9]+)$/);
    if (match && AUDIO_EXTENSIONS.indexOf(match[1]) !== -1) return match[1];
    const type = (file.type || "").toLowerCase();
    if (type.indexOf("mpeg") !== -1) return "mp3";
    if (type.indexOf("mp4") !== -1 || type.indexOf("m4a") !== -1) return "m4a";
    if (type.indexOf("wav") !== -1) return "wav";
    if (type.indexOf("ogg") !== -1) return "ogg";
    if (type.indexOf("aac") !== -1) return "aac";
    return "";
  }

  /* ---------------------------------------------------------
     Preview
     --------------------------------------------------------- */

  function renderPreview() {
    const cfg = state.config;
    const recipient = cleanLine(cfg.recipientName) || DEFAULTS.recipientName;
    const sender = cleanLine(cfg.senderName) || DEFAULTS.senderName;
    const year = cleanLine(cfg.year) || DEFAULTS.year;

    els.pv.badge.textContent = year + " · WINTER GIFT";
    els.pv.to.textContent = "To " + recipient;
    els.pv.line.textContent = cleanLine(cfg.openingLine) || DEFAULTS.openingLine;
    els.pv.title.textContent = cleanLine(cfg.themeTitle) || DEFAULTS.themeTitle;
    els.pv.quote.textContent = cleanLine(cfg.scarfQuote) || DEFAULTS.scarfQuote;
    els.pv.meta.textContent = "To " + recipient + " · From " + sender;
    els.pv.year.textContent = year;
    els.pv.letterTitle.textContent = cleanLine(cfg.letterTitle) || DEFAULTS.letterTitle;
    els.pv.letterSign.textContent = "— " + sender;

    // 围巾缩略（同步画布立体折叠陈列）
    if (state.scarfPreviewUrl) {
      els.pv.scarf.style.backgroundImage = 'url("' + state.scarfPreviewUrl + '")';
    } else if (state.scarf) {
      els.pv.scarf.style.backgroundImage = 'url("' + state.scarf.url + '")';
    } else {
      els.pv.scarf.style.backgroundImage = "";
    }

    renderPhotoWall();
    renderLetterPreview();
  }

  function renderPhotoWall() {
    const wall = els.pv.photoWall;
    wall.textContent = "";

    const slots = [
      { left: "1%", top: "10%", rot: "-7deg" },
      { left: "58%", top: "4%", rot: "6deg" },
      { left: "8%", top: "46%", rot: "4deg" },
      { left: "56%", top: "50%", rot: "-5deg" },
      { left: "32%", top: "27%", rot: "2deg" },
    ];

    if (!state.photos.length) {
      ["✦", "♥", "❄"].forEach((symbol, index) => {
        const card = document.createElement("div");
        card.className = "p-photo";
        card.style.left = slots[index].left;
        card.style.top = slots[index].top;
        card.style.setProperty("--rot", slots[index].rot);
        const fallback = document.createElement("div");
        fallback.className = "p-photo-fallback";
        fallback.textContent = symbol;
        card.appendChild(fallback);
        wall.appendChild(card);
      });
      els.pv.photoHint.textContent = "还没有照片，显示默认纪念卡片";
      return;
    }

    state.photos.slice(0, 5).forEach((photo, index) => {
      const slot = slots[index];
      const card = document.createElement("div");
      card.className = "p-photo";
      card.style.left = slot.left;
      card.style.top = slot.top;
      card.style.setProperty("--rot", slot.rot);

      const img = document.createElement("img");
      img.src = photo.url;
      img.alt = "";
      card.appendChild(img);
      wall.appendChild(card);
    });

    els.pv.photoHint.textContent = state.photos.length + " 张照片 · 随机挂在树上";
  }

  function renderLetterPreview() {
    const body = els.pv.letterBody;
    body.textContent = "";
    const lines = (state.config.letterLines || []).slice(0, 4);
    if (!lines.length) {
      const empty = document.createElement("p");
      empty.textContent = "（还没有写信）";
      body.appendChild(empty);
      return;
    }
    lines.forEach((line) => {
      const p = document.createElement("p");
      p.textContent = line;
      body.appendChild(p);
    });
  }

  /* ---------------------------------------------------------
     Summary
     --------------------------------------------------------- */

  function renderSummary() {
    const palette = SCARF_PALETTES[state.config.scarfStyle] || SCARF_PALETTES.camel;
    const cName = state.music.christmas ? state.music.christmas.name : "内置圣诞八音盒";
    const bName = state.music.birthday ? state.music.birthday.name : "内置生日八音盒";
    const rows = [
      ["称呼", "To " + (cleanLine(state.config.recipientName) || DEFAULTS.recipientName) + " · From " + (cleanLine(state.config.senderName) || DEFAULTS.senderName)],
      ["照片", state.photos.length ? state.photos.length + " 张 · " + formatBytes(state.photos.reduce((sum, p) => sum + p.blob.size, 0)) : "未添加（使用默认卡片）"],
      ["围巾", state.scarf ? "自定义照片 · " + state.scarf.name : "内置" + palette.label],
      ["音乐", cName + " → " + bName],
      ["信件", (state.config.letterLines || []).length + " 段"],
    ];

    els.summary.textContent = "";
    rows.forEach(([label, value]) => {
      const row = document.createElement("div");
      row.className = "summary-row";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      if (value.indexOf("未添加") === 0) dd.classList.add("is-empty");
      row.append(dt, dd);
      els.summary.appendChild(row);
    });
  }

  /* ---------------------------------------------------------
     Export
     --------------------------------------------------------- */

  function buildConfig() {
    const cfg = state.config;
    const recipient = cleanLine(cfg.recipientName) || DEFAULTS.recipientName;
    const sender = cleanLine(cfg.senderName) || DEFAULTS.senderName;
    const lines = (cfg.letterLines || []).map(cleanLine).filter(Boolean).slice(0, 8);

    return {
      recipientName: recipient,
      senderName: sender,
      openingLine: cleanLine(cfg.openingLine) || DEFAULTS.openingLine,
      themeTitle: cleanLine(cfg.themeTitle) || DEFAULTS.themeTitle,
      year: cleanLine(cfg.year) || DEFAULTS.year,
      scarfStyle: SCARF_PALETTES[cfg.scarfStyle] ? cfg.scarfStyle : "camel",
      scarfMonogram: cleanLine(cfg.scarfMonogram) || DEFAULTS.scarfMonogram,
      scarfQuote: cleanLine(cfg.scarfQuote) || DEFAULTS.scarfQuote,
      scarfTexture: "",
      christmasBgmUrl: "",
      birthdayBgmUrl: "",
      bgmUrl: "",
      photos: [],
      showUploadButton: !!cfg.showUploadButton,
      letterTitle: cleanLine(cfg.letterTitle) || DEFAULTS.letterTitle,
      letterLines: lines.length ? lines : DEFAULTS.letterLines.slice(),
    };
  }

  async function buildFiles() {
    const cfg = buildConfig();
    const files = [];

    state.photos.forEach((photo, index) => {
      const name = "photo-" + String(index + 1).padStart(2, "0") + ".jpg";
      const path = "assets/photos/" + name;
      cfg.photos.push({ src: "./" + path, caption: "" });
      files.push({ path: path, blob: photo.blob });
    });

    if (state.scarf) {
      cfg.scarfTexture = "./assets/scarf.jpg";
      files.push({ path: "assets/scarf.jpg", blob: state.scarf.blob });
    }

    if (state.music.christmas) {
      const cPath = "assets/bgm-christmas." + state.music.christmas.ext;
      cfg.christmasBgmUrl = "./" + cPath;
      files.push({ path: cPath, blob: state.music.christmas.blob });
    }
    if (state.music.birthday) {
      const bPath = "assets/bgm-birthday." + state.music.birthday.ext;
      cfg.birthdayBgmUrl = "./" + bPath;
      files.push({ path: bPath, blob: state.music.birthday.blob });
    }

    files.push({ path: "config.js", text: configSource(cfg) });
    files.push({ path: "如何安装.txt", text: installText(cfg) });

    return { config: cfg, files: files };
  }

  function configSource(cfg) {
    const json = JSON.stringify(cfg, null, 2)
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");

    return [
      "// 本文件由「开始定制.html」生成，重新导出会覆盖此文件。",
      "// 生成时间：" + new Date().toLocaleString("zh-CN"),
      "",
      "export const GIFT_CONFIG = " + json + ";",
      "",
    ].join("\n");
  }

  function installText(cfg) {
    return [
      "冬日礼物 · 定制包",
      "==================",
      "",
      "这个压缩包里只有「定制内容」，不是完整网站。",
      "原来的网站文件夹不要删，按下面覆盖：",
      "",
      "安装方法：",
      "1. 解压。",
      "2. 把 config.js 和 assets 文件夹里的内容，覆盖到网站根目录。",
      "   - config.js 替换根目录原来的 config.js",
      "   - assets/photos/ 放照片，assets/scarf.jpg 是围巾照片",
      "   - assets/bgm-christmas.* / assets/bgm-birthday.* 是双段背景音乐",
      "3. 用 HTTPS 打开网站（或本地 localhost 预览），摄像头、麦克风功能才可用。",
      "",
      "本地预览（macOS）：双击网站目录里的「本地预览.command」。",
      "",
      "本礼物包含：" + (cfg.photos.length ? cfg.photos.length + " 张照片" : "默认卡片") +
        " · " + (cfg.scarfTexture ? "自定义围巾" : "内置羊绒格纹(" + (cfg.scarfStyle || "camel") + ")") +
        " · " + ((cfg.christmasBgmUrl || cfg.birthdayBgmUrl) ? "自定义音乐" : "内置双段八音盒"),
      "",
    ].join("\n");
  }

  function validate() {
    const recipient = cleanLine(state.config.recipientName);
    if (!recipient) {
      toast("先写下收礼人的称呼吧", true);
      goToStep("opening");
      return null;
    }
    return true;
  }

  async function runExport(button, task) {
    if (!validate()) return;
    button.classList.add("is-busy");
    button.disabled = true;
    try {
      await task();
    } catch (error) {
      console.error(error);
      if (error && error.name === "AbortError") {
        // 用户取消文件夹选择，安静返回
      } else if (error && error.name === "NotAllowedError") {
        toast("没有获得写入权限，请允许后重试", true);
      } else if (error && error.name === "QuotaExceededError") {
        toast("素材太大，浏览器空间不足，请改用 ZIP 下载", true);
      } else {
        toast("导出失败：" + (error && error.message ? error.message : "未知错误"), true);
      }
    } finally {
      button.classList.remove("is-busy");
      button.disabled = false;
    }
  }

  async function downloadZip() {
    const { files } = await buildFiles();
    toast("正在打包，请稍等…");
    const entries = [];
    for (const file of files) {
      let data;
      if (file.blob) {
        data = new Uint8Array(await file.blob.arrayBuffer());
      } else {
        data = new TextEncoder().encode(file.text);
      }
      entries.push({ path: file.path, data: data });
    }
    const zip = makeZip(entries);
    downloadBlob(zip, "冬日礼物-定制包.zip");
    toast("已下载定制包，解压后覆盖到网站目录即可");
  }

  async function downloadConfigOnly() {
    const { config } = await buildFiles();
    const hasAssets = state.photos.length || state.scarf || state.music.christmas || state.music.birthday;
    downloadBlob(new Blob([configSource(config)], { type: "text/javascript;charset=utf-8" }), "config.js");
    if (hasAssets) {
      toast("config.js 已下载，但它引用了照片/音乐，请改用 ZIP 或写入文件夹", true);
    } else {
      toast("config.js 已下载，覆盖到网站根目录即可");
    }
  }

  async function saveToFolder() {
    if (!window.showDirectoryPicker) {
      toast("当前浏览器不支持直接写入。请用 Chrome / Edge，或下载 ZIP", true);
      return;
    }

    let dir;
    try {
      dir = await window.showDirectoryPicker({ mode: "readwrite", id: "winter-gift-site" });
    } catch (error) {
      throw error;
    }

    // 确认选中的是网站根目录
    try {
      await dir.getFileHandle("index.html");
      await dir.getFileHandle("config.js");
    } catch (error) {
      toast("请选择包含 index.html 和 config.js 的网站文件夹", true);
      return;
    }

    const { files } = await buildFiles();
    toast("正在写入网站文件夹…");

    for (const file of files) {
      const data = file.blob || new Blob([file.text], { type: "text/plain;charset=utf-8" });
      await writeFile(dir, file.path, data);
    }

    setSaveState("已写入网站文件夹 ✓", true);
    toast("写入完成！刷新 index.html 就能看到新内容");
  }

  async function writeFile(root, path, data) {
    const parts = path.split("/");
    let directory = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      directory = await directory.getDirectoryHandle(parts[i], { create: true });
    }
    const handle = await directory.getFileHandle(parts[parts.length - 1], { create: true });
    const writable = await handle.createWritable();
    await writable.write(data);
    await writable.close();
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /* ---------------------------------------------------------
     ZIP (store only)
     --------------------------------------------------------- */

  let crcTable = null;

  function crc32(bytes) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n += 1) {
        let c = n;
        for (let k = 0; k < 8; k += 1) {
          c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        crcTable[n] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function makeZip(entries) {
    const encoder = new TextEncoder();
    const now = new Date();
    const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
    const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    entries.forEach((entry) => {
      const nameBytes = encoder.encode(entry.path);
      const data = entry.data;
      const crc = crc32(data);

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      localParts.push(local, data);

      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);
      centralParts.push(central);

      offset += local.length + data.length;
    });

    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);

    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob(localParts.concat(centralParts, [end]), { type: "application/zip" });
  }

  /* ---------------------------------------------------------
     Draft (IndexedDB)
     --------------------------------------------------------- */

  let dbPromise = null;

  function openDatabase() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(DB_STORE)) {
          request.result.createObjectStore(DB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return dbPromise;
  }

  async function idbGet(key) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readonly");
      const request = tx.objectStore(DB_STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function idbPut(key, value) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  async function idbDelete(key) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function scheduleSave() {
    if (!state.ready) return;
    setSaveState("正在保存…");
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveDraft();
    }, 600);
  }

  async function saveDraft() {
    if (!state.ready) return;
    try {
      const record = {
        v: VERSION,
        updatedAt: Date.now(),
        config: JSON.parse(JSON.stringify(state.config)),
        photos: state.photos.map((photo) => ({
          name: photo.name,
          blob: photo.blob,
          width: photo.width,
          height: photo.height,
        })),
        scarf: state.scarf ? { name: state.scarf.name, blob: state.scarf.blob } : null,
        musicTracks: {
          christmas: state.music.christmas
            ? { name: state.music.christmas.name, blob: state.music.christmas.blob, ext: state.music.christmas.ext }
            : null,
          birthday: state.music.birthday
            ? { name: state.music.birthday.name, blob: state.music.birthday.blob, ext: state.music.birthday.ext }
            : null,
        },
      };
      await idbPut(DRAFT_KEY, record);
      setSaveState("草稿已自动保存 ✓", true);
    } catch (error) {
      console.warn("保存草稿失败", error);
      setSaveState("草稿未能保存（空间可能不足）");
    }
  }

  async function loadDraft() {
    let record;
    try {
      record = await idbGet(DRAFT_KEY);
    } catch (error) {
      console.warn("IndexedDB 不可用", error);
      return;
    }
    if (!record || record.v !== VERSION) return;

    const cfg = Object.assign(cloneDefaults(), record.config || {});
    if (!Array.isArray(cfg.letterLines) || !cfg.letterLines.length) {
      cfg.letterLines = DEFAULTS.letterLines.slice();
    }
    state.config = cfg;

    state.photos = [];
    (record.photos || []).forEach((photo) => {
      if (!photo || !photo.blob) return;
      state.photos.push({
        id: "p" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        name: photo.name || "photo",
        blob: photo.blob,
        url: URL.createObjectURL(photo.blob),
        width: photo.width || 0,
        height: photo.height || 0,
      });
    });

    if (record.scarf && record.scarf.blob) {
      state.scarf = {
        name: record.scarf.name || "scarf.jpg",
        blob: record.scarf.blob,
        url: URL.createObjectURL(record.scarf.blob),
      };
      els.scarfRemove.hidden = false;
    }

    if (record.musicTracks) {
      ["christmas", "birthday"].forEach((slot) => {
        const savedTrack = record.musicTracks[slot];
        if (!savedTrack || !savedTrack.blob) return;
        state.music[slot] = {
          name: savedTrack.name || "bgm-" + slot + ".mp3",
          blob: savedTrack.blob,
          url: URL.createObjectURL(savedTrack.blob),
          ext: savedTrack.ext || "mp3",
        };
        const ui = els.musicTracks[slot];
        ui.name.textContent = state.music[slot].name;
        ui.size.textContent = formatBytes(savedTrack.blob.size);
        ui.preview.src = state.music[slot].url;
        ui.card.hidden = false;
        ui.drop.hidden = true;
      });
    } else if (record.music && record.music.blob) {
      // 兼容旧版单曲草稿，自动迁移为圣诞曲
      state.music.christmas = {
        name: record.music.name || "bgm.mp3",
        blob: record.music.blob,
        url: URL.createObjectURL(record.music.blob),
        ext: record.music.ext || "mp3",
      };
      const ui = els.musicTracks.christmas;
      ui.name.textContent = state.music.christmas.name;
      ui.size.textContent = formatBytes(record.music.blob.size);
      ui.preview.src = state.music.christmas.url;
      ui.card.hidden = false;
      ui.drop.hidden = true;
    }

    renderAll();
    toast("已恢复上次的草稿");
  }

  function clearDraft() {
    if (!window.confirm("清空本机保存的草稿？文字、照片、音乐都会被移除，无法撤销。")) return;
    idbDelete(DRAFT_KEY)
      .catch(() => {})
      .then(() => {
        window.location.reload();
      });
  }

  /* ---------------------------------------------------------
     Utilities
     --------------------------------------------------------- */

  function setSaveState(text, saved) {
    if (!els.saveState) return;
    els.saveState.textContent = text;
    els.saveState.classList.toggle("is-saved", !!saved);
    window.clearTimeout(statusTimer);
    if (saved) {
      statusTimer = window.setTimeout(() => {
        els.saveState.textContent = "内容只保存在本机";
        els.saveState.classList.remove("is-saved");
      }, 2600);
    }
  }

  function toast(message, isError) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.toggle("is-error", !!isError);
    els.toast.classList.add("is-show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      els.toast.classList.remove("is-show");
    }, 3200);
  }

  function formatBytes(bytes) {
    if (!bytes) return "0 KB";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  function compressImage(file, maxSide, quality) {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        try {
          let width = image.naturalWidth || image.width;
          let height = image.naturalHeight || image.height;
          const scale = Math.min(1, maxSide / Math.max(width, height));
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#0a0f1c";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(image, 0, 0, width, height);

          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(objectUrl);
              if (!blob) {
                reject(new Error("图片压缩失败"));
                return;
              }
              resolve({ blob: blob, width: width, height: height });
            },
            "image/jpeg",
            quality
          );
        } catch (error) {
          URL.revokeObjectURL(objectUrl);
          reject(error);
        }
      };
      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("图片无法解码"));
      };
      image.src = objectUrl;
    });
  }

  // 便于自动化测试与高级用户调试
  window.__giftStudio = {
    state: state,
    buildFiles: buildFiles,
    configSource: configSource,
    makeZip: makeZip,
    DEFAULTS: DEFAULTS,
  };
})();
