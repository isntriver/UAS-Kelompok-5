// ============================================================
// KONFIGURASI DATABASE FIREBASE (asterio-project)
// ============================================================
const firebaseConfig = {
  apiKey: "AIzaSyBQDJEm56T8UNBG8IOHCeusx6Yp5Lvaqo8",
  authDomain: "asterio-project.firebaseapp.com",
  databaseURL: "https://asterio-project-default-rtdb.firebaseio.com",
  projectId: "asterio-project",
  storageBucket: "asterio-project.firebasestorage.app",
  messagingSenderId: "542207360157",
  appId: "1:542207360157:web:53e91f07c5b4da4c2ea874",
  measurementId: "G-WF61Z7WQQG"
};

let db = null;
function initFirebaseDB() {
  const s1 = document.createElement("script");
  s1.src = "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js";
  s1.onload = () => {
    const s2 = document.createElement("script");
    s2.src = "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js";
    s2.onload = () => {
      if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
      db = firebase.firestore();
      console.log("Database ASTERIO terhubung!");
      if (typeof window.syncRealtimeStock === "function") window.syncRealtimeStock();
    };
    document.head.appendChild(s2);
  };
  document.head.appendChild(s1);
}
initFirebaseDB();

// ============================================================
// ASTERIO BACKGROUND MUSIC PLAYER
// ============================================================
document.addEventListener("DOMContentLoaded", initializeAsterioMusic);

function initializeAsterioMusic() {
  const tracks = {
    eta: {
      title: "ETA",
      artist: "NewJeans",
      audio: "assets/music/newjeans-eta.m4a",
      cover: "assets/music/newjeans-eta.jpg"
    },
    dirtyWork: {
      title: "Dirty Work",
      artist: "aespa",
      audio: "assets/music/aespa-dirty-work.m4a",
      cover: "assets/music/aespa-dirty-work.jpg"
    },
    lullaby: {
      title: "Lullaby",
      artist: "CORTIS",
      audio: "assets/music/cortis-lullaby.m4a",
      cover: "assets/music/cortis-lullaby.jpg"
    },
    newTrick: {
      title: "new trick",
      artist: "ROSÉ",
      audio: "assets/music/rose-new-trick.m4a",
      cover: "assets/music/rose-new-trick.jpg"
    }
  };
  const storageKeys = {
    started: "asterio-music-started",
    shouldPlay: "asterio-music-should-play",
    muted: "asterio-music-muted"
  };

  function readSessionValue(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function writeSessionValue(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch (error) {}
  }

  function trackForProductId(productId) {
    if (productId.startsWith("iphone-16")) return "dirtyWork";
    if (productId.startsWith("iphone-17")) return "lullaby";
    if (productId.startsWith("iphone-18")) return "newTrick";
    return "eta";
  }

  function trackForUrl(url) {
    if (!/product-detail\.html$/i.test(url.pathname)) return "eta";
    return trackForProductId(new URLSearchParams(url.search).get("id") || "");
  }

  const selectedTrackId = trackForUrl(new URL(window.location.href));
  const selectedTrack = tracks[selectedTrackId];
  if (!selectedTrack) return;
  const previousTrackId = readSessionValue("asterio-music-last-track");
  writeSessionValue("asterio-music-last-track", selectedTrackId);
  const didTrackChange = previousTrackId && previousTrackId !== selectedTrackId;

  const audio = document.createElement("audio");
  audio.preload = "metadata";
  audio.volume = 0;
  audio.src = selectedTrack.audio;

  const widget = document.createElement("div");
  widget.className = "asterio-music-widget";
  widget.innerHTML = `
    <button class="asterio-music-trigger" type="button" aria-label="Putar musik dan buka pemutar" aria-controls="asterio-music-panel" aria-expanded="false"><span class="asterio-music-icon" aria-hidden="true">▶</span></button>
    <section class="asterio-music-panel" id="asterio-music-panel" aria-label="Pemutar musik" hidden>
      <img class="asterio-music-cover" src="${selectedTrack.cover}" alt="${selectedTrack.artist} - ${selectedTrack.title} cover">
      <div class="asterio-music-info">
        <span class="asterio-music-eyebrow">NOW PLAYING</span>
        <strong class="asterio-music-title">${selectedTrack.title}</strong>
        <span class="asterio-music-artist">${selectedTrack.artist}</span>
      </div>
      <div class="asterio-music-controls">
        <button class="asterio-music-play" type="button" aria-label="Putar musik">▶</button>
        <button class="asterio-music-mute" type="button" aria-label="Matikan suara" title="Matikan suara"><span class="visually-hidden">Mute</span></button>
      </div>
      <p class="asterio-music-status" aria-live="polite"></p>
    </section>
  `;
  const trigger = widget.querySelector(".asterio-music-trigger");
  const panel = widget.querySelector(".asterio-music-panel");
  const playButton = widget.querySelector(".asterio-music-play");
  const muteButton = widget.querySelector(".asterio-music-mute");
  const status = widget.querySelector(".asterio-music-status");
  const gate = document.createElement("div");
  gate.className = "asterio-music-gate";
  gate.setAttribute("role", "dialog");
  gate.setAttribute("aria-modal", "true");
  gate.setAttribute("aria-label", "Mulai musik Asterio");
  gate.innerHTML = `
    <button class="asterio-music-entry" type="button" aria-label="Masuk ke Asterio dan mulai musik">
      <span class="asterio-music-mark"><img src="assets/asterio-logo.png" alt=""></span>
      <span class="asterio-music-entry-title">Masuk ke Asterio</span>
      <span class="asterio-music-entry-caption">Sentuh untuk mulai menjelajah</span>
    </button>
  `;
  const entryButton = gate.querySelector(".asterio-music-entry");

  document.body.append(audio, widget);

  let activeTrackId = selectedTrackId;
  let closePanelTimer = 0;
  let panelAnimationTimer = 0;
  let volumeFadeFrame = 0;
  let lastPositionSaveAt = 0;
  let audioContext = null;
  let audioGain = null;
  const targetMusicVolume = 0.08;
  const positionKey = (trackId) => `asterio-music-position-${trackId}`;

  function prepareAudioOutput() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      audio.volume = 0;
      return;
    }

    if (!audioGain) {
      try {
        audioContext = new AudioContextConstructor();
        const source = audioContext.createMediaElementSource(audio);
        audioGain = audioContext.createGain();
        audioGain.gain.value = 0;
        source.connect(audioGain);
        audioGain.connect(audioContext.destination);
        audio.volume = 1;
      } catch (error) {
        audioContext = null;
        audioGain = null;
        audio.volume = 0;
        return;
      }
    }

    if (audioContext.state === "suspended") {
      const resumeRequest = audioContext.resume();
      if (resumeRequest && typeof resumeRequest.catch === "function") {
        resumeRequest.catch(() => {
          status.textContent = "Tekan Play untuk mengaktifkan musik.";
          setPanelVisible(true, false);
        });
      }
    }
  }

  function fadeAudioTo(targetVolume, duration, onComplete) {
    window.cancelAnimationFrame(volumeFadeFrame);
    const startingVolume = audioGain ? audioGain.gain.value : audio.volume;
    const startTime = performance.now();
    const fadeDuration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration;

    function step(timestamp) {
      const progress = fadeDuration === 0 ? 1 : Math.min((timestamp - startTime) / fadeDuration, 1);
      const volume = startingVolume + (targetVolume - startingVolume) * progress;
      if (audioGain) {
        audioGain.gain.value = volume;
      } else {
        audio.volume = volume;
      }
      if (progress < 1) {
        volumeFadeFrame = window.requestAnimationFrame(step);
      } else if (onComplete) {
        onComplete();
      }
    }

    volumeFadeFrame = window.requestAnimationFrame(step);
  }

  function updatePlaybackControls() {
    const isPlaying = !audio.paused && !audio.ended;
    widget.querySelector(".asterio-music-icon").textContent = isPlaying ? "Ⅱ" : "▶";
    playButton.textContent = isPlaying ? "Ⅱ" : "▶";
    playButton.setAttribute("aria-label", isPlaying ? "Jeda musik" : "Putar musik");
    trigger.setAttribute("aria-label", isPlaying ? "Jeda musik dan buka pemutar" : "Putar musik dan buka pemutar");
    trigger.classList.toggle("is-playing", isPlaying);
  }

  function positionHeaderMusicPanel() {
    if (panel.hidden) return;
    if (!widget.classList.contains("is-in-header") || window.innerWidth > 1100) {
      resetHeaderMusicPanelPosition();
      return;
    }

    const triggerRect = trigger.getBoundingClientRect();
    panel.style.position = "fixed";
    panel.style.width = "138px";
    panel.style.right = "auto";
    panel.style.top = `${triggerRect.bottom + 14}px`;
    panel.style.transformOrigin = "center top";
    const panelWidth = panel.offsetWidth;
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    panel.style.left = `${Math.max(16, (viewportWidth - panelWidth) / 2)}px`;
  }

  function resetHeaderMusicPanelPosition() {
    panel.style.position = "";
    panel.style.left = "";
    panel.style.right = "";
    panel.style.top = "";
    panel.style.transformOrigin = "";
    panel.style.width = "";
  }

  function setPanelVisible(visible, temporary) {
    window.clearTimeout(closePanelTimer);
    window.clearTimeout(panelAnimationTimer);
    if (!visible) {
      closeMusicPanel();
      return;
    }

    panel.hidden = false;
    positionHeaderMusicPanel();
    panel.classList.remove("is-closing", "is-opening");
    void panel.offsetWidth;
    panel.classList.add("is-opening");
    trigger.setAttribute("aria-expanded", "true");
    if (temporary) {
      closePanelTimer = window.setTimeout(closeMusicPanel, 3000);
    }
  }

  function closeMusicPanel() {
    window.clearTimeout(closePanelTimer);
    if (panel.hidden) return;
    panel.classList.remove("is-opening");
    trigger.setAttribute("aria-expanded", "false");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      panel.hidden = true;
      panel.classList.remove("is-closing");
      return;
    }
    panel.classList.add("is-closing");
    window.clearTimeout(panelAnimationTimer);
    panelAnimationTimer = window.setTimeout(() => {
      if (panel.classList.contains("is-closing")) {
        panel.hidden = true;
        panel.classList.remove("is-closing");
      }
    }, 420);
  }

  function restartPanelCollapseTimer() {
    if (!panel.hidden) {
      window.clearTimeout(closePanelTimer);
      closePanelTimer = window.setTimeout(closeMusicPanel, 3000);
    }
  }

  function saveTrackPosition(force) {
    if (audio.readyState === 0 || !Number.isFinite(audio.currentTime)) return;
    const now = Date.now();
    if (!force && now - lastPositionSaveAt < 1000) return;
    writeSessionValue(positionKey(activeTrackId), String(audio.currentTime));
    lastPositionSaveAt = now;
  }

  function restoreTrackPosition() {
    const savedPosition = Number(readSessionValue(positionKey(activeTrackId)));
    if (!Number.isFinite(savedPosition) || savedPosition <= 0) return;
    const lastSeekablePosition = Number.isFinite(audio.duration) ? Math.max(0, audio.duration - 1) : savedPosition;
    audio.currentTime = Math.min(savedPosition, lastSeekablePosition);
  }

  function handlePlaybackError(error) {
    if (error && error.name === "NotAllowedError") {
      status.textContent = "Tekan Play untuk melanjutkan musik.";
    } else {
      status.textContent = "Musik tidak dapat diputar. Coba tekan Play lagi.";
    }
    updatePlaybackControls();
    setPanelVisible(true, false);
  }

  function startPlayback() {
    writeSessionValue(storageKeys.shouldPlay, "true");
    status.textContent = "";
    prepareAudioOutput();
    const playRequest = audio.play();
    if (playRequest && typeof playRequest.then === "function") {
      playRequest.then(() => fadeAudioTo(targetMusicVolume, 420)).catch(handlePlaybackError);
    } else {
      fadeAudioTo(targetMusicVolume, 420);
    }
  }

  function setMuteState(isMuted) {
    audio.muted = isMuted;
    writeSessionValue(storageKeys.muted, String(isMuted));
    const accessibleLabel = isMuted ? "Nyalakan suara" : "Matikan suara";
    const icon = isMuted
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor"/><path d="m16 9 5 6m0-6-5 6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7m2.5-9a9 9 0 0 1 0 11" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"/></svg>';
    muteButton.innerHTML = `${icon}<span class="visually-hidden">${accessibleLabel}</span>`;
    muteButton.setAttribute("aria-label", accessibleLabel);
    muteButton.title = accessibleLabel;
  }

  function saveStateBeforeLeaving() {
    saveTrackPosition(true);
    writeSessionValue(storageKeys.shouldPlay, String(!audio.paused && !audio.ended));
  }

  audio.addEventListener("loadedmetadata", restoreTrackPosition);
  audio.addEventListener("timeupdate", () => saveTrackPosition(false));
  audio.addEventListener("play", updatePlaybackControls);
  audio.addEventListener("pause", updatePlaybackControls);
  audio.addEventListener("ended", () => {
    writeSessionValue(storageKeys.shouldPlay, "false");
    writeSessionValue(positionKey(activeTrackId), "0");
    updatePlaybackControls();
  });
  panel.addEventListener("animationend", (event) => {
    if (event.target !== panel) return;
    if (event.animationName === "asterioMusicGenieOut") {
      panel.classList.remove("is-opening");
    } else if (event.animationName === "asterioMusicGenieIn") {
      window.clearTimeout(panelAnimationTimer);
      panel.hidden = true;
      panel.classList.remove("is-closing");
    }
  });
  panel.addEventListener("pointerdown", restartPanelCollapseTimer);
  panel.addEventListener("keydown", restartPanelCollapseTimer);
  window.addEventListener("pagehide", saveStateBeforeLeaving);

  trigger.addEventListener("click", () => {
    setPanelVisible(true, true);
    if (audio.paused) {
      startPlayback();
    } else {
      audio.pause();
      writeSessionValue(storageKeys.shouldPlay, "false");
      status.textContent = "";
    }
  });
  playButton.addEventListener("click", () => {
    if (audio.paused) {
      startPlayback();
    } else {
      audio.pause();
      writeSessionValue(storageKeys.shouldPlay, "false");
      status.textContent = "";
    }
  });
  muteButton.addEventListener("click", () => setMuteState(!audio.muted));
  entryButton.addEventListener("click", () => {
    writeSessionValue(storageKeys.started, "true");
    gate.classList.add("is-closing");
    setPanelVisible(true, true);
    startPlayback();
    window.setTimeout(() => gate.remove(), 420);
  });

  const header = document.querySelector(".site-header");
  const headerInner = header && header.querySelector(".header-inner");
  function updateMusicControlPlacement() {
    if (!headerInner) return;
    const headerRect = header.getBoundingClientRect();
    const headerIsVisible = headerRect.bottom > 48 && headerRect.top < window.innerHeight;
    if (headerIsVisible && widget.parentElement !== headerInner) {
      headerInner.append(widget);
      widget.classList.remove("is-floating");
      widget.classList.add("is-in-header");
    } else if (!headerIsVisible && widget.parentElement === headerInner) {
      document.body.append(widget);
      widget.classList.remove("is-in-header");
      widget.classList.add("is-floating");
      resetHeaderMusicPanelPosition();
    }
    positionHeaderMusicPanel();
  }

  if (headerInner) {
    window.addEventListener("scroll", updateMusicControlPlacement, { passive: true });
    window.addEventListener("resize", updateMusicControlPlacement, { passive: true });
    updateMusicControlPlacement();
  }

  document.addEventListener("click", (event) => {
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
      || !(event.target instanceof Element)
    ) return;
    const link = event.target.closest("a[href]");
    if (!link || link.target === "_blank" || link.hasAttribute("download") || link.classList.contains("detail-buy")) return;
    const destination = new URL(link.href, window.location.href);
    const currentDirectory = window.location.pathname.slice(0, window.location.pathname.lastIndexOf("/") + 1);
    if (
      destination.protocol !== window.location.protocol
      || destination.host !== window.location.host
      || !destination.pathname.startsWith(currentDirectory)
      || !/\.html$/i.test(destination.pathname)
      || (destination.pathname === window.location.pathname && destination.search === window.location.search)
    ) return;

    event.preventDefault();
    saveTrackPosition(true);
    const shouldKeepPlaying = !audio.paused && !audio.ended;
    writeSessionValue(storageKeys.shouldPlay, String(shouldKeepPlaying));
    const navigateToPage = () => window.location.assign(destination.href);
    if (shouldKeepPlaying) {
      fadeAudioTo(0, 260, navigateToPage);
    } else {
      navigateToPage();
    }
  }, true);

  const isMuted = readSessionValue(storageKeys.muted) === "true";
  setMuteState(isMuted);
  updatePlaybackControls();

  if (readSessionValue(storageKeys.started) !== "true") {
    document.body.append(gate);
  } else {
    if (didTrackChange) setPanelVisible(true, true);
    if (readSessionValue(storageKeys.shouldPlay) !== "false") {
      startPlayback();
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // 1. INJECT CSS UI (DRAWER KERANJANG, CHECKOUT, PROFIL & KONTROL STOK)
  const style = document.createElement("style");
  style.textContent = `
    .header-icons { pointer-events: auto !important; cursor: pointer !important; position: relative; z-index: 20; }
    .asterio-cart-badge {
      position: fixed; background: #f2852e; color: #fff; font-family: 'Inter', sans-serif;
      font-size: 11px; font-weight: 700; min-width: 18px; height: 18px; border-radius: 999px;
      display: none; align-items: center; justify-content: center; padding: 0 4px; pointer-events: none; z-index: 250;
    }
    .asterio-toast {
      position: fixed; bottom: 24px; right: 24px; background: #111; color: #fff;
      padding: 0.85rem 1.25rem; border-radius: 14px; font-family: 'Inter', sans-serif;
      font-size: 0.9rem; font-weight: 600; box-shadow: 0 12px 30px rgba(0,0,0,0.22);
      z-index: 2000; transform: translateY(130%); opacity: 0; transition: all 0.28s ease;
    }
    .asterio-toast.show { transform: translateY(0); opacity: 1; }
    .asterio-overlay {
      position: fixed; inset: 0; background: rgba(0, 0, 0, 0.55); backdrop-filter: blur(4px);
      z-index: 999; display: none; justify-content: flex-end; font-family: 'Inter', sans-serif;
    }
    .asterio-overlay.active { display: flex; }
    .asterio-overlay.center { align-items: center; justify-content: center; padding: 1rem; }
    .asterio-drawer {
      background: #fff; width: 100%; max-width: 430px; height: 100%; padding: 1.75rem;
      display: flex; flex-direction: column; justify-content: space-between; box-shadow: -8px 0 30px rgba(0,0,0,0.12);
    }
    .asterio-modal {
      background: #fff; width: 100%; max-width: 520px; max-height: 90vh; overflow-y: auto;
      border-radius: 24px; padding: 2rem; box-shadow: 0 16px 40px rgba(0,0,0,0.18); position: relative;
    }
    .asterio-header-bar {
      display: flex; justify-content: space-between; align-items: center;
      border-bottom: 1px solid #e5e5ea; padding-bottom: 1rem; margin-bottom: 1.25rem;
    }
    .asterio-header-bar h3 { font-size: 1.25rem; font-weight: 700; color: #111; }
    .asterio-close-btn {
      background: #f5f5f7; border: none; width: 34px; height: 34px; border-radius: 50%;
      font-size: 1.2rem; cursor: pointer; display: flex; align-items: center; justify-content: center;
    }

    /* Kontrol Stok & Kuantitas di Halaman Detail Produk */
    .detail-stock-bar {
      display: flex; align-items: center; gap: 1rem; flex-wrap: wrap;
      margin: 0 0 1.35rem; padding: 0.85rem 1rem; background: #f5f5f7; border-radius: 14px;
    }
    .detail-qty-control {
      display: inline-flex; align-items: center; background: #fff; border: 1px solid #d2d2d7;
      border-radius: 10px; overflow: hidden;
    }
    .detail-qty-control button {
      width: 34px; height: 34px; border: none; background: #fff; font-size: 1.15rem;
      font-weight: 700; cursor: pointer; color: #111;
    }
    .detail-qty-control button:hover { background: #fff7f0; color: #f2852e; }
    .detail-qty-control span {
      min-width: 40px; text-align: center; font-weight: 700; font-size: 0.95rem;
    }
    .detail-stock-pill {
      font-size: 0.88rem; font-weight: 600; color: #1b5e20; background: #e8f5e9;
      padding: 0.35rem 0.85rem; border-radius: 999px;
    }
    .detail-stock-pill.empty {
      color: #c62828; background: #ffebee;
    }

    /* Cart & Forms */
    .asterio-cart-items { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 0.9rem; }
    .asterio-cart-item { display: flex; align-items: center; gap: 0.85rem; background: #f5f5f7; padding: 0.85rem; border-radius: 16px; }
    .asterio-cart-item img { width: 54px; height: 54px; object-fit: contain; }
    .asterio-cart-info { flex: 1; }
    .asterio-cart-info h4 { font-size: 0.96rem; margin-bottom: 0.15rem; }
    .asterio-cart-info small { display: block; font-size: 0.78rem; color: #6e6e73; margin-bottom: 0.25rem; }
    .asterio-cart-info p { font-size: 0.88rem; color: #f2852e; font-weight: 700; }
    .asterio-qty-controls { display: flex; align-items: center; gap: 0.4rem; }
    .asterio-qty-btn { width: 26px; height: 26px; border-radius: 50%; border: 1px solid #d2d2d7; background: #fff; cursor: pointer; font-weight: 700; }
    .asterio-btn-orange {
      width: 100%; padding: 0.85rem; border-radius: 999px; border: none; background: #f2852e;
      color: #fff; font-weight: 600; font-size: 0.95rem; cursor: pointer; margin-top: 0.75rem;
    }
    .asterio-btn-orange:disabled { opacity: 0.6; cursor: not-allowed; }
    .asterio-input {
      width: 100%; padding: 0.78rem 1rem; border-radius: 12px; border: 1px solid #d2d2d7;
      margin-bottom: 0.85rem; font-family: inherit; font-size: 0.92rem;
    }
    .asterio-label { display: block; font-size: 0.82rem; font-weight: 600; color: #424245; margin-bottom: 0.35rem; }
    .asterio-search-item {
      display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1rem;
      background: #f5f5f7; border-radius: 14px; margin-bottom: 0.6rem; cursor: pointer;
    }
    .order-history-card {
      background: #f5f5f7; border-radius: 14px; padding: 1rem; margin-bottom: 0.75rem; font-size: 0.86rem;
    }
    .order-status-pill {
      display: inline-block; font-weight: 700; font-size: 0.72rem; padding: 0.2rem 0.6rem; border-radius: 999px;
    }
  `;
  document.head.appendChild(style);

  // 2. DATABASE PRODUK & STOK PER WARNA (DARI UPDATE TERBARU + IPHONE 18 PRO)
  const catalogDB = {
    "iphone-17": {
      id: "iphone-17",
      name: "iPhone 17",
      basePrice: 18999000,
      storages: [
        { label: "256GB", extra: 0 },
        { label: "512GB", extra: 2500000 }
      ],
      colors: [
        { key: "Black", label: "Black", className: "color-black", hex: "#242426", stock: 15, img: "assets/iphone-17-black.webp" },
        { key: "Mist Blue", label: "Mist Blue", className: "color-blue", hex: "#b9c9e2", stock: 10, img: "assets/iphone-17-mist-blue.webp" },
        { key: "Sage Green", label: "Sage Green", className: "color-green", hex: "#c5d0aa", stock: 18, img: "assets/iphone-17-sage.webp" },
        { key: "White", label: "White", className: "color-white", hex: "#f4f4f2", stock: 12, img: "assets/iphone-17-white.webp" }
      ]
    },
    "iphone-air": {
      id: "iphone-air",
      name: "iPhone Air",
      basePrice: 16999000,
      storages: [
        { label: "256GB", extra: 0 },
        { label: "512GB", extra: 2500000 },
        { label: "1TB", extra: 5000000 }
      ],
      colors: [
        { key: "Sky Blue", label: "Sky Blue", className: "color-blue", hex: "#c5d9ec", stock: 12, img: "assets/iphone-air-figma-0.png" }
      ]
    },
    "iphone-duo": {
      id: "iphone-duo",
      name: "iPhone Duo",
      basePrice: 45499000,
      storages: [
        { label: "256GB", extra: 0 },
        { label: "512GB", extra: 3000000 },
        { label: "1TB", extra: 6000000 },
        { label: "2TB", extra: 9000000 }
      ],
      colors: [
        {
          key: "Star White",
          label: "Star White",
          className: "color-white",
          hex: "#f4f3ef",
          stock: 8,
          img: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/IPhone_Duo_Folded_Vector.svg/960px-IPhone_Duo_Folded_Vector.svg.png",
          gallery: [
            "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/IPhone_Duo_Folded_Vector.svg/960px-IPhone_Duo_Folded_Vector.svg.png",
            "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/68/Iphone_Duo_Back_Vector.svg/960px-Iphone_Duo_Back_Vector.svg.png",
            "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/Iphone_Duo_Vector_%28landscape%29.svg/960px-Iphone_Duo_Vector_%28landscape%29.svg.png",
            "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b5/Iphone_Duo_Vector_%28portrait%29.svg/960px-Iphone_Duo_Vector_%28portrait%29.svg.png"
          ],
          creditHtml: 'Ilustrasi oleh <a href="https://commons.wikimedia.org/wiki/User:TheGoldenBox" target="_blank" rel="noopener noreferrer">Rafael Fernandez</a>: <a href="https://commons.wikimedia.org/wiki/File:IPhone_Duo_Folded_Vector.svg" target="_blank" rel="noopener noreferrer">tampilan terlipat</a>, <a href="https://commons.wikimedia.org/wiki/File:Iphone_Duo_Back_Vector.svg" target="_blank" rel="noopener noreferrer">belakang</a>, <a href="https://commons.wikimedia.org/wiki/File:Iphone_Duo_Vector_(landscape).svg" target="_blank" rel="noopener noreferrer">landscape</a>, <a href="https://commons.wikimedia.org/wiki/File:Iphone_Duo_Vector_(portrait).svg" target="_blank" rel="noopener noreferrer">portrait</a>, Wikimedia Commons, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.'
        }
      ]
    },
    "iphone-17-pro": {
      id: "iphone-17-pro",
      name: "iPhone 17 Pro",
      basePrice: 22999000,
      storages: [
        { label: "256GB", extra: 0 },
        { label: "512GB", extra: 3000000 },
        { label: "1TB", extra: 6000000 },
        { label: "2TB", extra: 9500000 }
      ],
      colors: [
        {
          key: "Cosmic Orange",
          label: "Cosmic Orange",
          className: "color-orange",
          hex: "#d96b27",
          stock: 12,
          img: "https://upload.wikimedia.org/wikipedia/commons/0/0b/IPhone_17_Pro.png",
          gallery: [
            "https://upload.wikimedia.org/wikipedia/commons/0/0b/IPhone_17_Pro.png"
          ],
          creditHtml: 'Gambar Cosmic Orange oleh Eugen Prostakov di <a href="https://commons.wikimedia.org/wiki/File:IPhone_17_Pro.png" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>.'
        },
        {
          key: "Deep Blue",
          label: "Deep Blue",
          className: "color-blue",
          hex: "#2c3e55",
          stock: 8,
          img: "https://pngimg.com/uploads/iphone17/iphone17_PNG15.png",
          gallery: [
            "https://pngimg.com/uploads/iphone17/iphone17_PNG15.png",
            "https://pngimg.com/uploads/iphone17/iphone17_PNG32.png",
            "https://pngimg.com/uploads/iphone17/iphone17_PNG18.png",
            "https://pngimg.com/uploads/iphone17/iphone17_PNG21.png"
          ],
          creditHtml: 'Aset PNGimg: <a href="https://pngimg.com/image/115479" target="_blank" rel="noopener noreferrer">tampilan belakang</a>, <a href="https://pngimg.com/image/115496" target="_blank" rel="noopener noreferrer">depan-belakang</a>, <a href="https://pngimg.com/image/115482" target="_blank" rel="noopener noreferrer">panel belakang alternatif</a>, dan <a href="https://pngimg.com/image/115485" target="_blank" rel="noopener noreferrer">sisi</a>. <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0</a>.'
        },
        {
          key: "Silver",
          label: "Silver",
          className: "color-silver",
          hex: "#e1e2e4",
          stock: 9,
          img: "https://pngimg.com/uploads/iphone17/iphone17_PNG115536.png",
          gallery: [
            "https://pngimg.com/uploads/iphone17/iphone17_PNG115536.png",
            "https://pngimg.com/uploads/iphone17/iphone17_PNG40.png",
            "https://pngimg.com/uploads/iphone17/iphone17_PNG7.png",
            "https://pngimg.com/uploads/iphone17/iphone17_PNG22.png"
          ],
          creditHtml: 'Aset PNGimg: <a href="https://pngimg.com/image/115536" target="_blank" rel="noopener noreferrer">tampilan belakang</a>, <a href="https://pngimg.com/image/115504" target="_blank" rel="noopener noreferrer">detail kamera</a>, <a href="https://pngimg.com/image/115471" target="_blank" rel="noopener noreferrer">sisi</a>, dan <a href="https://pngimg.com/image/115486" target="_blank" rel="noopener noreferrer">tampilan belakang lain</a>. <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0</a>.'
        }
      ]
    },
    "iphone-18-pro": {
      id: "iphone-18-pro",
      name: "iPhone 18 Pro",
      comingSoon: true,
      basePrice: 0,
      storages: [],
      colors: [
        { key: "Black", label: "Black", className: "color-black", hex: "#171717", stock: 0, img: "assets/iphone-18-pro-black-front-back.png" },
        { key: "Burgundy", label: "Burgundy", className: "color-burgundy", hex: "#713d4d", stock: 0, img: "assets/iphone-18-pro-burgundy-front-back.png" },
        { key: "Glacier", label: "Glacier", className: "color-glacier", hex: "#b9c9dd", stock: 0, img: "assets/iphone-18-pro-glacier-front-back.png" },
        { key: "Silver", label: "Silver", className: "color-silver", hex: "#e7e7e7", stock: 0, img: "assets/iphone-18-pro-silver-front-back.png" }
      ]
    },
    "iphone-16": {
      id: "iphone-16",
      name: "iPhone 16",
      basePrice: 16999000,
      storages: [
        { label: "128GB", extra: 0 },
        { label: "256GB", extra: 2000000 },
        { label: "512GB", extra: 4500000 }
      ],
      colors: [
        {
          key: "Black",
          label: "Black",
          className: "color-black",
          hex: "#0f0f0f",
          stock: 14,
          img: "https://pngimg.com/uploads/iphone16/iphone16_PNG3.png",
          gallery: [
            "https://pngimg.com/uploads/iphone16/iphone16_PNG3.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG11.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG2.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG36.png"
          ],
          creditHtml: 'Aset PNGimg: <a href="https://pngimg.com/image/112414" target="_blank" rel="noopener noreferrer">tampilan depan-belakang</a>, <a href="https://pngimg.com/image/112422" target="_blank" rel="noopener noreferrer">tampilan depan</a>, <a href="https://pngimg.com/image/112413" target="_blank" rel="noopener noreferrer">tampilan belakang</a>, dan <a href="https://pngimg.com/image/112447" target="_blank" rel="noopener noreferrer">variasi tampilan</a>. <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0</a>.'
        },
        {
          key: "Pink",
          label: "Pink",
          className: "color-pink",
          hex: "#efb2c1",
          stock: 11,
          img: "https://pngimg.com/uploads/iphone16/iphone16_PNG37.png",
          gallery: [
            "https://pngimg.com/uploads/iphone16/iphone16_PNG37.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG27.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG37.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG27.png"
          ],
          creditHtml: 'Aset PNGimg: <a href="https://pngimg.com/image/112448" target="_blank" rel="noopener noreferrer">depan-belakang</a> dan <a href="https://pngimg.com/image/112438" target="_blank" rel="noopener noreferrer">sudut alternatif</a>. <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0</a>.'
        },
        {
          key: "Teal",
          label: "Teal",
          className: "color-green",
          hex: "#689f99",
          stock: 13,
          img: "https://pngimg.com/uploads/iphone16/iphone16_PNG39.png",
          gallery: [
            "https://pngimg.com/uploads/iphone16/iphone16_PNG39.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG30.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG25.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG39.png"
          ],
          creditHtml: 'Aset PNGimg: <a href="https://pngimg.com/image/112450" target="_blank" rel="noopener noreferrer">depan-belakang</a>, <a href="https://pngimg.com/image/112441" target="_blank" rel="noopener noreferrer">sudut alternatif</a>, dan <a href="https://pngimg.com/image/112436" target="_blank" rel="noopener noreferrer">tampilan lain</a>. <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0</a>.'
        },
        {
          key: "Ultramarine",
          label: "Ultramarine",
          className: "color-blue",
          hex: "#5a74d6",
          stock: 16,
          img: "https://pngimg.com/uploads/iphone16/iphone16_PNG5.png",
          gallery: [
            "https://pngimg.com/uploads/iphone16/iphone16_PNG5.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG34.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG33.png",
            "https://pngimg.com/uploads/iphone16/iphone16_PNG31.png"
          ],
          creditHtml: 'Aset PNGimg: <a href="https://pngimg.com/image/112416" target="_blank" rel="noopener noreferrer">depan-belakang</a>, <a href="https://pngimg.com/image/112445" target="_blank" rel="noopener noreferrer">tampilan belakang</a>, <a href="https://pngimg.com/image/112444" target="_blank" rel="noopener noreferrer">detail kamera</a>, dan <a href="https://pngimg.com/image/112442" target="_blank" rel="noopener noreferrer">profil sisi</a>. <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0</a>.'
        }
      ]
    }
  };

  let cart = JSON.parse(localStorage.getItem("asterio_cart")) || [];
  let userProfile = JSON.parse(localStorage.getItem("asterio_user")) || null;
  let localOrders = JSON.parse(localStorage.getItem("asterio_orders")) || [];
  let pendingDirectBuy = null;
  const ADMIN_EMAILS = ["fahmyakmal23@gmail.com", "admin@asterio.com"];
  const formatRp = (num) => "Rp " + Number(num).toLocaleString("id-ID");

  // 3. UI OVERLAYS & TOAST
  const uiContainer = document.createElement("div");
  uiContainer.innerHTML = `
    <span class="asterio-cart-badge" id="asterioCartBadge">0</span>
    <div class="asterio-toast" id="asterioToast"></div>

    <div class="asterio-overlay center" id="searchOverlay">
      <div class="asterio-modal">
        <div class="asterio-header-bar">
          <h3>Cari iPhone</h3>
          <button class="asterio-close-btn" data-close="searchOverlay">&times;</button>
        </div>
        <input type="text" class="asterio-input" id="globalSearchInput" placeholder="Ketik tipe iPhone...">
        <div id="globalSearchResults"></div>
      </div>
    </div>

    <div class="asterio-overlay" id="cartOverlay">
      <div class="asterio-drawer">
        <div>
          <div class="asterio-header-bar">
            <h3>Keranjang Belanja</h3>
            <button class="asterio-close-btn" data-close="cartOverlay">&times;</button>
          </div>
          <div class="asterio-cart-items" id="cartItemsList"></div>
        </div>
        <div style="border-top: 1px solid #e5e5ea; padding-top: 1rem;">
          <div style="display:flex; justify-content:space-between; font-weight:700; font-size:1.05rem;">
            <span>Total</span>
            <span id="cartTotalPrice">Rp 0</span>
          </div>
          <button class="asterio-btn-orange" id="btnOpenCheckoutModal">Lanjut ke Checkout</button>
        </div>
      </div>
    </div>

    <div class="asterio-overlay center" id="checkoutOverlay">
      <div class="asterio-modal" id="checkoutModalBody"></div>
    </div>

    <div class="asterio-overlay center" id="profileOverlay">
      <div class="asterio-modal" id="profileModalContent"></div>
    </div>
  `;
  document.body.appendChild(uiContainer);

  function showToast(msg) {
    const t = document.getElementById("asterioToast");
    if (!t) return;
    t.innerHTML = `<span style="color:#f2852e;">●</span> ${msg}`;
    t.classList.add("show");
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => t.classList.remove("show"), 3000);
  }

  function requireLogin(reasonMsg = "Silakan masuk (Login) atau daftar akun terlebih dahulu.") {
    if (userProfile) return true;
    document.getElementById("cartOverlay")?.classList.remove("active");
    openProfileModal().then(() => {
      const alertBox = document.getElementById("authAlertBox");
      if (alertBox) {
        alertBox.style.display = "block";
        alertBox.style.background = "#fff3e0";
        alertBox.style.color = "#e65100";
        alertBox.style.border = "1px solid rgba(230, 81, 0, 0.25)";
        alertBox.textContent = reasonMsg;
      }
    });
    return false;
  }

  // 4. FUNGSI UBAH STOK REAL-TIME DI FIRESTORE
  async function adjustFirestoreStock(prodId, colorLabel, delta) {
    const prod = catalogDB[prodId];
    if (!prod || prod.comingSoon) return false;
    const colorObj = prod.colors.find((c) => c.label === colorLabel) || prod.colors[0];

    if (delta < 0 && colorObj.stock + delta < 0) {
      showToast(`Maaf, stok ${prod.name} (${colorObj.label}) tidak mencukupi!`);
      return false;
    }
    colorObj.stock = Math.max(0, colorObj.stock + delta);
    if (typeof window.refreshDetailStockUI === "function") window.refreshDetailStockUI();

    if (db) {
      try {
        const prodRef = db.collection("products").doc(prodId);
        await db.runTransaction(async (transaction) => {
          const snap = await transaction.get(prodRef);
          if (snap.exists) {
            const colorStocks = snap.data().colorStocks || {};
            const current = typeof colorStocks[colorObj.label] === "number" ? colorStocks[colorObj.label] : colorObj.stock;
            colorStocks[colorObj.label] = Math.max(0, current + delta);
            transaction.update(prodRef, { colorStocks });
          }
        });
      } catch (err) {
        console.error("Gagal update stok Firestore:", err);
      }
    }
    return true;
  }

  window.syncRealtimeStock = async function () {
    if (!db) return;

    for (const prod of Object.values(catalogDB)) {
      if (prod.comingSoon) continue;
      const docRef = db.collection("products").doc(prod.id);
      const snap = await docRef.get();
      const defaultStocks = {};
      prod.colors.forEach((c) => { defaultStocks[c.label] = c.stock; });

      if (!snap.exists || !snap.data().colorStocks) {
        await docRef.set({ id: prod.id, name: prod.name, colorStocks: defaultStocks }, { merge: true });
      }
    }

    db.collection("products").onSnapshot((snapshot) => {
      snapshot.forEach((doc) => {
        const data = doc.data();
        const prod = catalogDB[doc.id];
        if (prod && data.colorStocks && !prod.comingSoon) {
          prod.colors.forEach((c) => {
            if (typeof data.colorStocks[c.label] === "number") {
              c.stock = Math.max(0, data.colorStocks[c.label]);
            }
          });
        }
      });
      if (typeof window.refreshDetailStockUI === "function") window.refreshDetailStockUI();
    });
  };

  // 5. INTEGRASI HALAMAN PRODUCT-DETAIL.HTML (GALERI MULTI-FOTO + COMING SOON + STOK)
  const detailActionsEl = document.querySelector(".detail-actions");
  if (detailActionsEl) {
    const urlId = new URLSearchParams(window.location.search).get("id");
    const currentProd = catalogDB[urlId] || catalogDB["iphone-17"];

    let selectedColorObj = currentProd.colors[0];
    let selectedStorageObj = currentProd.storages[0] || { label: "-", extra: 0 };
    let selectedQty = 1;

    const stockBar = document.createElement("div");
    stockBar.className = "detail-stock-bar";
    stockBar.innerHTML = `
      <div class="detail-qty-control">
        <button type="button" id="pdQtyMinus">-</button>
        <span id="pdQtyValue">1</span>
        <button type="button" id="pdQtyPlus">+</button>
      </div>
      <span class="detail-stock-pill" id="pdLiveStockBadge">Stok (${selectedColorObj.label}): ${selectedColorObj.stock} unit</span>
    `;
    detailActionsEl.parentNode.insertBefore(stockBar, detailActionsEl);

    const addCartBtn = detailActionsEl.querySelector(".detail-cart");
    const buyNowBtn = detailActionsEl.querySelector(".detail-buy");
    const priceEl = document.getElementById("detailPrice");
    const oldPriceEl = document.getElementById("detailOldPrice");
    const mainImgEl = document.getElementById("detailImage");
    const detailThumbs = document.querySelectorAll(".detail-thumb");
    const imageCreditEl = document.getElementById("detailImageCredit");
    const imageCreditContentEl = document.getElementById("detailImageCreditContent");

    const renderDetailColorGallery = (colorData) => {
      if (mainImgEl && colorData.img) {
        mainImgEl.src = colorData.img;
        mainImgEl.alt = `${currentProd.name} ${colorData.label}`;
      }

      if (colorData.gallery) {
        detailThumbs.forEach((button, index) => {
          const image = button.querySelector("img");
          const imageSource = colorData.gallery[index] || colorData.img;
          button.hidden = !imageSource;
          button.classList.toggle("active", index === 0);
          if (!image || !imageSource) return;
          image.src = imageSource;
          image.alt = `${currentProd.name} ${colorData.label} view ${index + 1}`;
        });
      }

      if (imageCreditEl && imageCreditContentEl) {
        imageCreditContentEl.innerHTML = colorData.creditHtml || "";
        imageCreditEl.hidden = !colorData.creditHtml;
        imageCreditEl.open = false;
      }
    };
    renderDetailColorGallery(selectedColorObj);

    const colorDots = document.querySelectorAll(".color-dot");
    const colorLabelEl = document.querySelector(".option-group .option-label");

    window.refreshDetailStockUI = function () {
      const badge = document.getElementById("pdLiveStockBadge");
      const qtySpan = document.getElementById("pdQtyValue");
      if (!badge) return;

      if (currentProd.comingSoon) {
        badge.textContent = "Coming Soon";
        if (addCartBtn) { addCartBtn.disabled = true; addCartBtn.textContent = "Coming Soon"; }
        if (buyNowBtn) buyNowBtn.hidden = true;
        return;
      }

      if (selectedQty > selectedColorObj.stock && selectedColorObj.stock > 0) {
        selectedQty = selectedColorObj.stock;
      }
      if (selectedColorObj.stock === 0) selectedQty = 1;
      if (qtySpan) qtySpan.textContent = selectedQty;

      if (selectedColorObj.stock > 0) {
        badge.className = "detail-stock-pill";
        badge.textContent = `Stok (${selectedColorObj.label}): ${selectedColorObj.stock} unit`;
        if (addCartBtn) { addCartBtn.disabled = false; addCartBtn.style.opacity = "1"; addCartBtn.textContent = "Add to cart"; }
        if (buyNowBtn) { buyNowBtn.style.pointerEvents = "auto"; buyNowBtn.style.opacity = "1"; buyNowBtn.textContent = "Buy Now"; }
      } else {
        badge.className = "detail-stock-pill empty";
        badge.textContent = `Stok (${selectedColorObj.label}): Habis`;
        if (addCartBtn) { addCartBtn.disabled = true; addCartBtn.style.opacity = "0.5"; addCartBtn.textContent = "Stok Habis"; }
        if (buyNowBtn) { buyNowBtn.style.pointerEvents = "none"; buyNowBtn.style.opacity = "0.5"; buyNowBtn.textContent = "Stok Habis"; }
      }
    };

    function updateDetailPrice() {
      if (currentProd.comingSoon) return;
      const finalPrice = currentProd.basePrice + selectedStorageObj.extra;
      if (priceEl) priceEl.textContent = formatRp(finalPrice);
      if (oldPriceEl) oldPriceEl.textContent = formatRp(finalPrice + 1000000);
    }

    colorDots.forEach((dot, idx) => {
      const colorData = currentProd.colors[idx];
      if (!colorData) {
        dot.hidden = true;
        return;
      }
      dot.classList.remove("color-black", "color-pink", "color-orange", "color-green", "color-blue", "color-white", "color-burgundy", "color-glacier", "color-silver");
      dot.classList.add(colorData.className);
      dot.style.background = colorData.hex;
      dot.title = colorData.label;
      dot.setAttribute("aria-label", colorData.label);

      dot.addEventListener("click", () => {
        colorDots.forEach((d) => d.classList.remove("active"));
        dot.classList.add("active");
        selectedColorObj = colorData;
        selectedQty = 1;
        if (colorLabelEl) colorLabelEl.innerHTML = `Color: <strong style="color:#f2852e;">${colorData.label}</strong>`;
        renderDetailColorGallery(colorData);
        window.refreshDetailStockUI();
      });
    });

    if (currentProd.comingSoon) {
      stockBar.querySelector(".detail-qty-control").hidden = true;
      stockBar.classList.add("detail-stock-bar--coming-soon");
      if (addCartBtn) addCartBtn.disabled = true;
      if (buyNowBtn) buyNowBtn.hidden = true;
    }

    if (colorLabelEl) colorLabelEl.innerHTML = `Color: <strong style="color:#f2852e;">${selectedColorObj.label}</strong>`;

    document.querySelectorAll(".storage-option").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cap = btn.textContent.trim();
        const foundStorage = currentProd.storages.find((s) => s.label === cap);
        if (foundStorage) {
          selectedStorageObj = foundStorage;
          updateDetailPrice();
        }
      });
    });

    document.getElementById("pdQtyMinus").addEventListener("click", () => {
      if (selectedQty > 1) {
        selectedQty--;
        document.getElementById("pdQtyValue").textContent = selectedQty;
      }
    });
    document.getElementById("pdQtyPlus").addEventListener("click", () => {
      if (selectedQty < selectedColorObj.stock) {
        selectedQty++;
        document.getElementById("pdQtyValue").textContent = selectedQty;
      } else {
        showToast(`Maksimal stok tersedia: ${selectedColorObj.stock} unit`);
      }
    });

    if (addCartBtn) {
      addCartBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        if (currentProd.comingSoon) return;
        if (!requireLogin("Silakan login terlebih dahulu sebelum menambahkan produk ke keranjang.")) return;
        if (selectedColorObj.stock < selectedQty) return showToast("Stok tidak mencukupi!");

        const ok = await adjustFirestoreStock(currentProd.id, selectedColorObj.label, -selectedQty);
        if (!ok) return;

        const unitPrice = currentProd.basePrice + selectedStorageObj.extra;
        const variantLabel = `${selectedColorObj.label} • ${selectedStorageObj.label}`;
        const itemKey = `${currentProd.id}_${variantLabel}`;
        const existing = cart.find((item) => item.key === itemKey);

        if (existing) {
          existing.qty += selectedQty;
        } else {
          cart.push({
            key: itemKey,
            id: currentProd.id,
            name: currentProd.name,
            color: selectedColorObj.label,
            variant: variantLabel,
            price: unitPrice,
            img: selectedColorObj.img,
            qty: selectedQty
          });
        }

        selectedQty = 1;
        saveCart();
        showToast(`${currentProd.name} (${selectedColorObj.label}) masuk keranjang! Stok berkurang.`);
        document.getElementById("cartOverlay").classList.add("active");
      });
    }

    if (buyNowBtn) {
      buyNowBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        if (currentProd.comingSoon) return;
        if (!requireLogin("Silakan login terlebih dahulu sebelum melakukan pembelian.")) return;
        if (selectedColorObj.stock < selectedQty) return showToast("Stok tidak mencukupi!");

        const ok = await adjustFirestoreStock(currentProd.id, selectedColorObj.label, -selectedQty);
        if (!ok) return;

        const unitPrice = currentProd.basePrice + selectedStorageObj.extra;
        const variantLabel = `${selectedColorObj.label} • ${selectedStorageObj.label}`;

        pendingDirectBuy = [{
          key: `${currentProd.id}_${variantLabel}`,
          id: currentProd.id,
          name: currentProd.name,
          color: selectedColorObj.label,
          variant: variantLabel,
          price: unitPrice,
          img: selectedColorObj.img,
          qty: selectedQty
        }];

        selectedQty = 1;
        openCheckoutModal(true);
      });
    }

    window.refreshDetailStockUI();
  }

  document.querySelectorAll(".catalog-card").forEach((card) => {
    const detailAnchor = card.querySelector(".catalog-card-link, .btn-outline");
    const orderBtn = card.querySelector(".btn-primary");
    if (detailAnchor && orderBtn) {
      orderBtn.setAttribute("href", detailAnchor.getAttribute("href"));
    }
  });

  // 6. KERANJANG BELANJA & PENGEMBALIAN STOK OTOMATIS
  const headerIconsImg = document.querySelector(".header-icons");
  const badgeEl = document.getElementById("asterioCartBadge");

  function syncBadgePosition() {
    if (!headerIconsImg || !badgeEl) return;
    const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
    badgeEl.textContent = totalQty;
    if (userProfile && totalQty > 0) {
      const rect = headerIconsImg.getBoundingClientRect();
      badgeEl.style.display = "flex";
      badgeEl.style.left = `${rect.left + rect.width * 0.52}px`;
      badgeEl.style.top = `${Math.max(4, rect.top - 6)}px`;
    } else badgeEl.style.display = "none";
  }

  window.addEventListener("resize", syncBadgePosition);
  window.addEventListener("scroll", syncBadgePosition);

  function saveCart() {
    localStorage.setItem("asterio_cart", JSON.stringify(cart));
    syncBadgePosition();
    renderCart();
  }

  function renderCart() {
    const listEl = document.getElementById("cartItemsList");
    const totalEl = document.getElementById("cartTotalPrice");
    if (!listEl) return;
    if (cart.length === 0) {
      listEl.innerHTML = `<p style="color:#6e6e73; text-align:center; margin-top:2rem;">Keranjangmu masih kosong.<br><a href="catalog.html" style="color:#f2852e; font-weight:600;">Lihat Catalog &rarr;</a></p>`;
      totalEl.textContent = "Rp 0";
      return;
    }
    let total = 0;
    listEl.innerHTML = cart.map((item, idx) => {
      total += item.price * item.qty;
      return `
        <div class="asterio-cart-item">
          <img src="${item.img}" alt="${item.name}">
          <div class="asterio-cart-info">
            <h4>${item.name}</h4><small>${item.variant}</small><p>${formatRp(item.price)}</p>
          </div>
          <div class="asterio-qty-controls">
            <button class="asterio-qty-btn" title="Kurangi (Stok kembali)" onclick="changeQty(${idx}, -1)">-</button>
            <span style="font-weight:600; min-width:18px; text-align:center;">${item.qty}</span>
            <button class="asterio-qty-btn" title="Tambah" onclick="changeQty(${idx}, 1)">+</button>
          </div>
        </div>`;
    }).join("");
    totalEl.textContent = formatRp(total);
  }

  window.changeQty = async function (index, delta) {
    const item = cart[index];
    if (!item) return;

    if (delta > 0) {
      const ok = await adjustFirestoreStock(item.id, item.color, -1);
      if (!ok) return;
      item.qty += 1;
    } else {
      await adjustFirestoreStock(item.id, item.color, +1);
      item.qty -= 1;
      if (item.qty <= 0) {
        cart.splice(index, 1);
        showToast(`Item dihapus dari keranjang. Stok ${item.name} (${item.color}) dikembalikan!`);
      }
    }
    saveCart();
  };

  // 7. CHECKOUT, INSTRUKSI PEMBAYARAN (QRIS SVG LOKAL / VA / CICILAN) & STRUK DIGITAL
  let paymentCountdownInterval = null;

  function clearPaymentTimer() {
    if (paymentCountdownInterval) {
      clearInterval(paymentCountdownInterval);
      paymentCountdownInterval = null;
    }
  }

  window.openReceiptModal = function (orderData) {
    clearPaymentTimer();
    const body = document.getElementById("checkoutModalBody");
    const overlay = document.getElementById("checkoutOverlay");
    if (!body || !overlay) return;

    const itemsHtml = (orderData.items || [])
      .map(
        (i) => `
        <div style="display:flex; justify-content:space-between; font-size:0.84rem; margin-bottom:0.35rem; color:#111;">
          <span>${i.name} (${i.variant}) x${i.qty}</span>
          <span style="font-weight:600;">${formatRp(i.price * i.qty)}</span>
        </div>`
      )
      .join("");

    body.innerHTML = `
      <div class="asterio-header-bar" style="margin-bottom:0.85rem;">
        <h3>Invoice & Struk Digital</h3>
        <button class="asterio-close-btn" data-close="checkoutOverlay">&times;</button>
      </div>

      <div id="printableReceiptArea" style="background:#fff; border:1px dashed #d2d2d7; border-radius:18px; padding:1.35rem;">
        <div style="text-align:center; border-bottom:1px solid #f2f2f7; padding-bottom:0.9rem; margin-bottom:0.9rem;">
          <div style="width:48px; height:48px; background:#e8f5e9; color:#1b5e20; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:1.5rem; margin:0 auto 0.5rem;">✔</div>
          <div style="font-weight:800; font-size:1.15rem; letter-spacing:0.04em; color:#111;">ASTERIO OFFICIAL STORE</div>
          <div style="font-size:0.78rem; color:#6e6e73;">Bukti Pembayaran Sah • IMEI Terdaftar Resmi</div>
          <span style="display:inline-block; margin-top:0.45rem; background:#e8f5e9; color:#1b5e20; font-size:0.74rem; font-weight:700; padding:0.22rem 0.75rem; border-radius:999px;">
            ● ${orderData.status}
          </span>
        </div>

        <div style="font-size:0.83rem; color:#3a3a3c; line-height:1.65; border-bottom:1px solid #f2f2f7; padding-bottom:0.8rem; margin-bottom:0.8rem;">
          <div style="display:flex; justify-content:space-between;"><span>ID Pesanan</span><strong style="color:#f2852e;">${orderData.orderId}</strong></div>
          <div style="display:flex; justify-content:space-between;"><span>Waktu Transaksi</span><span>${orderData.paidAt || orderData.createdAt}</span></div>
          <div style="display:flex; justify-content:space-between;"><span>Penerima</span><strong>${orderData.customerName}</strong></div>
          <div style="display:flex; justify-content:space-between;"><span>No. WhatsApp</span><span>${orderData.customerPhone}</span></div>
          <div style="display:flex; justify-content:space-between;"><span>Metode Bayar</span><strong>${orderData.paymentMethod}</strong></div>
          <div style="display:flex; justify-content:space-between;"><span>Pengiriman</span><span>${orderData.courier}</span></div>
        </div>

        <div style="border-bottom:1px solid #f2f2f7; padding-bottom:0.7rem; margin-bottom:0.8rem;">
          <div style="font-size:0.76rem; font-weight:700; color:#6e6e73; text-transform:uppercase; margin-bottom:0.45rem;">Rincian Produk</div>
          ${itemsHtml}
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; font-size:1.05rem; font-weight:800; color:#111;">
          <span>TOTAL LUNAS</span>
          <span style="color:#f2852e;">${formatRp(orderData.totalAmount)}</span>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.6rem; margin-top:1rem;">
        <button type="button" id="btnPrintReceipt" style="padding:0.8rem; border-radius:999px; border:1px solid #d2d2d7; background:#f5f5f7; color:#111; font-weight:700; font-size:0.88rem; cursor:pointer;">
          🖨️ Cetak / PDF
        </button>
        <button type="button" class="asterio-btn-orange" style="margin-top:0;" data-close="checkoutOverlay">
          Selesai
        </button>
      </div>
    `;

    document.getElementById("btnPrintReceipt")?.addEventListener("click", () => {
      window.print();
    });

    overlay.classList.add("active");
  };

  window.openPaymentExecutionModal = function (orderData) {
    clearPaymentTimer();
    const body = document.getElementById("checkoutModalBody");
    const overlay = document.getElementById("checkoutOverlay");
    if (!body || !overlay) return;

    const method = orderData.paymentMethod || "";
    const cleanPhone = (orderData.customerPhone || "081234567890").replace(/\D/g, "");
    let paymentInstructionHtml = "";

    if (method.includes("QRIS")) {
      // Generator pola QR SVG lokal 100% instan & offline
      const seedStr = `${orderData.orderId}-${orderData.totalAmount}`;
      let hash = 0;
      for (let i = 0; i < seedStr.length; i++) {
        hash = (hash << 5) - hash + seedStr.charCodeAt(i);
        hash |= 0;
      }
      const size = 21;
      let rects = "";
      const isFinder = (r, c) =>
        (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (isFinder(r, c)) continue;
          const bit = Math.abs(Math.sin(hash + r * 31 + c * 17) * 10000) % 1 > 0.48;
          if (bit) {
            rects += `<rect x="${c * 8 + 12}" y="${r * 8 + 12}" width="8" height="8" fill="#111"/>`;
          }
        }
      }

      const finderPattern = (x, y) => `
        <rect x="${x}" y="${y}" width="56" height="56" fill="#111"/>
        <rect x="${x + 8}" y="${y + 8}" width="40" height="40" fill="#fff"/>
        <rect x="${x + 16}" y="${y + 16}" width="24" height="24" fill="#111"/>
      `;

      const localQrSvg = `
        <svg viewBox="0 0 192 192" width="190" height="190" xmlns="http://www.w3.org/2000/svg" style="display:block;">
          <rect width="192" height="192" fill="#fff"/>
          ${finderPattern(12, 12)}
          ${finderPattern(124, 12)}
          ${finderPattern(12, 124)}
          ${rects}
          <rect x="74" y="82" width="44" height="28" rx="6" fill="#f2852e"/>
          <text x="96" y="100" font-family="Inter, sans-serif" font-size="11" font-weight="800" fill="#fff" text-anchor="middle">QRIS</text>
        </svg>
      `;

      paymentInstructionHtml = `
        <div style="text-align:center; background:#f5f5f7; padding:1.25rem; border-radius:18px; margin:1rem 0;">
          <div style="font-weight:800; font-size:0.95rem; color:#111; margin-bottom:0.2rem;">QRIS INSTAN (NMID: ID10269988123)</div>
          <div style="font-size:0.78rem; color:#6e6e73; margin-bottom:0.85rem;">Scan menggunakan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking</div>
          <div style="background:#fff; display:inline-block; padding:0.75rem; border-radius:14px; box-shadow:0 4px 14px rgba(0,0,0,0.06);">
            ${localQrSvg}
          </div>
          <div style="margin-top:0.75rem; font-size:0.8rem; color:#e65100; font-weight:600;">
            ⏳ Selesaikan dalam <span id="paymentTimerText">15:00</span>
          </div>
        </div>
      `;
    } else if (method.includes("Virtual Account")) {
      const isBCA = method.includes("BCA");
      const bankName = isBCA ? "BCA Virtual Account" : "Mandiri Virtual Account";
      const prefix = isBCA ? "88010" : "89508";
      const vaNumber = prefix + cleanPhone;

      paymentInstructionHtml = `
        <div style="background:#f5f5f7; padding:1.25rem; border-radius:18px; margin:1rem 0;">
          <div style="font-size:0.82rem; font-weight:700; color:#6e6e73; margin-bottom:0.25rem;">${bankName}</div>
          <div style="display:flex; justify-content:space-between; align-items:center; background:#fff; padding:0.85rem 1rem; border-radius:12px; border:1px solid #d2d2d7; margin-bottom:0.75rem;">
            <span style="font-size:1.2rem; font-weight:800; letter-spacing:0.06em; color:#111;" id="vaNumberText">${vaNumber}</span>
            <button type="button" id="btnCopyVa" style="background:#fff3e0; color:#f2852e; border:none; padding:0.4rem 0.85rem; border-radius:999px; font-weight:700; font-size:0.78rem; cursor:pointer;">
              Salin VA
            </button>
          </div>
          <div style="font-size:0.79rem; color:#424245; line-height:1.55;">
            1. Buka aplikasi Mobile Banking / ATM ${isBCA ? "BCA" : "Mandiri"}.<br>
            2. Pilih menu <strong>Transfer &rarr; Virtual Account</strong>.<br>
            3. Masukkan nomor VA di atas, pastikan nama penerima <strong>ASTERIO STORE</strong>.<br>
            4. Nominal tagihan akan muncul otomatis sesuai total pesanan.
          </div>
          <div style="margin-top:0.75rem; font-size:0.8rem; color:#e65100; font-weight:600;">
            ⏳ Batas waktu transfer: <span id="paymentTimerText">15:00</span>
          </div>
        </div>
      `;
    } else {
      const monthly = Math.round(orderData.totalAmount / 12);
      paymentInstructionHtml = `
        <div style="background:#f5f5f7; padding:1.25rem; border-radius:18px; margin:1rem 0;">
          <div style="font-weight:700; font-size:0.92rem; color:#111; margin-bottom:0.5rem;">Cicilan 0% (12 Bulan)</div>
          <div style="background:#fff; padding:0.85rem 1rem; border-radius:12px; border:1px solid #d2d2d7; margin-bottom:0.85rem; display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:0.84rem; color:#6e6e73;">Estimasi Cicilan / Bulan</span>
            <strong style="font-size:1.05rem; color:#f2852e;">${formatRp(monthly)} x 12</strong>
          </div>
          <label class="asterio-label">Nomor Kartu / Akun Cicilan</label>
          <input type="text" class="asterio-input" id="ccSimInput" placeholder="4532 •••• •••• 8890" maxlength="19" style="margin-bottom:0.5rem;">
          <div style="font-size:0.76rem; color:#6e6e73;">Simulasi otorisasi instan tanpa bunga (0% APR).</div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="asterio-header-bar">
        <h3>Selesaikan Pembayaran</h3>
        <button class="asterio-close-btn" data-close="checkoutOverlay">&times;</button>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; background:#fff7f0; border:1px solid rgba(242,133,46,0.25); padding:0.85rem 1rem; border-radius:14px;">
        <div>
          <div style="font-size:0.76rem; color:#6e6e73;">ID Pesanan: <strong style="color:#111;">${orderData.orderId}</strong></div>
          <div style="font-size:0.82rem; font-weight:600; color:#f2852e;">${orderData.paymentMethod}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:0.74rem; color:#6e6e73;">Total Tagihan</div>
          <div style="font-size:1.12rem; font-weight:800; color:#111;">${formatRp(orderData.totalAmount)}</div>
        </div>
      </div>

      ${paymentInstructionHtml}

      <button type="button" class="asterio-btn-orange" id="btnConfirmPaidNow">
        ✔ Konfirmasi Sudah Bayar
      </button>
      <button type="button" data-close="checkoutOverlay" style="width:100%; background:none; border:none; color:#6e6e73; font-size:0.82rem; font-weight:600; margin-top:0.65rem; cursor:pointer;">
        Bayar Nanti (Cek di Riwayat Pesanan)
      </button>
    `;

    let remainingSec = 15 * 60;
    paymentCountdownInterval = setInterval(() => {
      remainingSec--;
      const timerEl = document.getElementById("paymentTimerText");
      if (!timerEl || remainingSec <= 0) {
        clearPaymentTimer();
        return;
      }
      const m = String(Math.floor(remainingSec / 60)).padStart(2, "0");
      const s = String(remainingSec % 60).padStart(2, "0");
      timerEl.textContent = `${m}:${s}`;
    }, 1000);

    document.getElementById("btnCopyVa")?.addEventListener("click", () => {
      const vaTxt = document.getElementById("vaNumberText")?.textContent || "";
      navigator.clipboard.writeText(vaTxt);
      showToast(`Nomor VA ${vaTxt} berhasil disalin!`);
    });

    document.getElementById("btnConfirmPaidNow").addEventListener("click", async function () {
      this.disabled = true;
      this.textContent = "Memverifikasi Pembayaran...";

      const paidAt = new Date().toLocaleString("id-ID");
      const newStatus = "Lunas • Diproses";

      if (db) {
        try {
          await db.collection("orders").doc(orderData.orderId).update({
            status: newStatus,
            paidAt: paidAt
          });
        } catch (err) {
          console.error("Gagal update status pembayaran di Firestore:", err);
        }
      }

      const idx = localOrders.findIndex((o) => o.orderId === orderData.orderId);
      if (idx !== -1) {
        localOrders[idx].status = newStatus;
        localOrders[idx].paidAt = paidAt;
      } else {
        orderData.status = newStatus;
        orderData.paidAt = paidAt;
        localOrders.unshift(orderData);
      }
      localStorage.setItem("asterio_orders", JSON.stringify(localOrders));

      orderData.status = newStatus;
      orderData.paidAt = paidAt;

      showToast(`Pembayaran ${orderData.orderId} berhasil! Menampilkan struk digital...`);
      window.openReceiptModal(orderData);
    });

    overlay.classList.add("active");
  };

  async function cancelPendingDirectBuy() {
    if (!pendingDirectBuy) return;
    const itemsToRestore = [...pendingDirectBuy];
    pendingDirectBuy = null;
    for (const item of itemsToRestore) {
      await adjustFirestoreStock(item.id, item.color, +item.qty);
    }
    showToast("Pembelian dibatalkan. Stok dikembalikan ke semula!");
  }

  function openCheckoutModal(isDirectBuy = false) {
    if (!requireLogin("Silakan login terlebih dahulu untuk melakukan checkout.")) return;

    const checkoutItems = isDirectBuy && pendingDirectBuy ? pendingDirectBuy : cart;
    if (checkoutItems.length === 0) return showToast("Keranjang masih kosong!");

    document.getElementById("cartOverlay").classList.remove("active");

    const body = document.getElementById("checkoutModalBody");
    const subtotal = checkoutItems.reduce((sum, item) => sum + item.price * item.qty, 0);

    body.innerHTML = `
      <div class="asterio-header-bar">
        <h3>Checkout Pesanan</h3>
        <button class="asterio-close-btn" data-close="checkoutOverlay">&times;</button>
      </div>
      <form id="realCheckoutForm">
        <label class="asterio-label">Nama Penerima</label>
        <input type="text" class="asterio-input" id="coName" value="${userProfile?.name || ""}" required>

        <label class="asterio-label">Nomor WhatsApp</label>
        <input type="tel" class="asterio-input" id="coPhone" value="${userProfile?.phone || ""}" required>

        <label class="asterio-label">Alamat Lengkap Pengiriman</label>
        <textarea class="asterio-input" id="coAddress" rows="2" placeholder="Jalan, No. Rumah, Kecamatan, Kota, Kode Pos" required></textarea>

        <label class="asterio-label">Metode Pengiriman</label>
        <select class="asterio-input" id="coCourier">
          <option value="JNE YES + Asuransi (Gratis)">JNE YES + Asuransi Penuh (Gratis)</option>
          <option value="GoSend Instant (Jabodetabek)">GoSend Instant 3 Jam (Jabodetabek)</option>
          <option value="Ambil di Store ASTERIO">Ambil Langsung di Store ASTERIO</option>
        </select>

        <label class="asterio-label">Metode Pembayaran</label>
        <select class="asterio-input" id="coPayment">
          <option value="Virtual Account BCA">Virtual Account BCA</option>
          <option value="Virtual Account Mandiri">Virtual Account Mandiri</option>
          <option value="QRIS Instan">QRIS Instan</option>
          <option value="Cicilan 0% Kartu Kredit">Cicilan 0% Kartu Kredit (12 Bulan)</option>
        </select>

        <div style="background:#fff7f0; padding:1rem; border-radius:14px; margin-bottom:0.5rem;">
          <div style="display:flex; justify-content:space-between; font-size:0.88rem; color:#6e6e73; margin-bottom:0.3rem;">
            <span>Total Barang (${checkoutItems.reduce((s, i) => s + i.qty, 0)} unit)</span>
            <span>${formatRp(subtotal)}</span>
          </div>
          <div style="display:flex; justify-content:space-between; font-weight:800; font-size:1.1rem; color:#f2852e;">
            <span>Total Bayar</span>
            <span>${formatRp(subtotal)}</span>
          </div>
        </div>

        <button type="submit" class="asterio-btn-orange" id="btnSubmitOrder">Lanjut ke Pembayaran</button>
      </form>
    `;

    document.getElementById("realCheckoutForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById("btnSubmitOrder");
      submitBtn.disabled = true;
      submitBtn.textContent = "Membuat Tagihan...";

      const orderId = "AST-" + Date.now().toString().slice(-6);
      const orderData = {
        orderId,
        customerEmail: userProfile.email,
        customerName: document.getElementById("coName").value,
        customerPhone: document.getElementById("coPhone").value,
        address: document.getElementById("coAddress").value,
        courier: document.getElementById("coCourier").value,
        paymentMethod: document.getElementById("coPayment").value,
        items: checkoutItems.map((i) => ({
          id: i.id,
          name: i.name,
          color: i.color,
          variant: i.variant,
          qty: i.qty,
          price: i.price
        })),
        totalAmount: subtotal,
        status: "Menunggu Pembayaran",
        createdAt: new Date().toLocaleString("id-ID")
      };

      if (db) {
        try {
          await db.collection("orders").doc(orderId).set(orderData);
        } catch (err) {
          console.error("Gagal simpan pesanan:", err);
        }
      }

      localOrders.unshift(orderData);
      localStorage.setItem("asterio_orders", JSON.stringify(localOrders));

      if (isDirectBuy) {
        pendingDirectBuy = null;
      } else {
        cart = [];
        saveCart();
      }

      window.openPaymentExecutionModal(orderData);
    });

    document.getElementById("checkoutOverlay").classList.add("active");
  }

  document.getElementById("btnOpenCheckoutModal").addEventListener("click", () => openCheckoutModal(false));

  // 8. DETEKSI KLIK 3 IKON KANAN ATAS (SEARCH, KERANJANG, PROFIL)
  document.addEventListener("click", (e) => {
    if (!headerIconsImg) return;
    const rect = headerIconsImg.getBoundingClientRect();
    const pad = 8;
    if (e.clientX >= rect.left - pad && e.clientX <= rect.right + pad && e.clientY >= rect.top - pad && e.clientY <= rect.bottom + pad) {
      e.preventDefault();
      e.stopPropagation();
      const ratio = (e.clientX - rect.left) / rect.width;
      if (ratio < 0.34) {
        renderSearch();
        document.getElementById("searchOverlay").classList.add("active");
      } else if (ratio < 0.67) {
        if (!requireLogin("Silakan login terlebih dahulu untuk membuka keranjang belanja.")) return;
        renderCart();
        document.getElementById("cartOverlay").classList.add("active");
      } else {
        openProfileModal();
      }
    }
  }, true);
  // 9. MODAL PROFIL: LOGIN, REGISTER, ATUR STOK, BAYAR & LIHAT STRUK
  async function openProfileModal() {
    const container = document.getElementById("profileModalContent");
    document.getElementById("profileOverlay").classList.add("active");

    if (userProfile) {
      let isAdmin = ADMIN_EMAILS.includes((userProfile.email || "").toLowerCase());

      if (db) {
        try {
          const userDoc = await db.collection("users").doc(userProfile.email).get();
          if (userDoc.exists && userDoc.data().role === "admin") {
            isAdmin = true;
          }

          const snap = await db.collection("orders").where("customerPhone", "==", userProfile.phone).get();
          if (!snap.empty) {
            const cloudOrders = [];
            snap.forEach((doc) => cloudOrders.push(doc.data()));
            cloudOrders.sort((a, b) => (b.orderId > a.orderId ? 1 : -1));
            localOrders = cloudOrders;
            localStorage.setItem("asterio_orders", JSON.stringify(localOrders));
          }
        } catch (err) {
          console.error("Gagal sinkronisasi data profil:", err);
        }
      }

      const ordersHtml =
        localOrders.length === 0
          ? `<p style="color:#6e6e73; font-size:0.88rem;">Belum ada riwayat pesanan.</p>`
          : localOrders.map((ord) => {
              const statusLower = ord.status.toLowerCase();
              const isPaid = statusLower.includes("berhasil") || statusLower.includes("lunas") || statusLower.includes("selesai");
              const isCanceled = statusLower.includes("batal");
              const pillStyle = isPaid
                ? "background:#e8f5e9; color:#1b5e20;"
                : isCanceled
                ? "background:#ffebee; color:#c62828;"
                : "background:#fff3e0; color:#e65100;";

              return `
                <div class="order-history-card">
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.4rem;">
                    <strong style="color:#f2852e;">${ord.orderId}</strong>
                    <span class="order-status-pill" style="${pillStyle}">${ord.status}</span>
                  </div>
                  <div style="color:#111; font-weight:600; margin-bottom:0.2rem;">
                    ${ord.items.map((i) => `${i.name} (${i.variant}) x${i.qty}`).join(", ")}
                  </div>
                  <div style="color:#6e6e73; font-size:0.8rem;">${ord.createdAt} • ${ord.paymentMethod}</div>
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-top:0.65rem; gap:0.45rem; flex-wrap:wrap;">
                    <span style="font-weight:700;">Total: ${formatRp(ord.totalAmount)}</span>
                    <div style="display:flex; gap:0.4rem; align-items:center; flex-wrap:wrap;">
                      ${!isPaid && !isCanceled ? `
                        <button type="button" class="btn-pay-now-order" data-order-id="${ord.orderId}" style="background:#f2852e; color:#fff; border:none; padding:0.35rem 0.8rem; border-radius:999px; font-size:0.76rem; font-weight:700; cursor:pointer;">
                          Bayar Sekarang
                        </button>
                        <button type="button" class="btn-cancel-order" data-order-id="${ord.orderId}" style="background:#fff3e0; color:#e65100; border:1px solid #ffe0b2; padding:0.35rem 0.75rem; border-radius:999px; font-size:0.76rem; font-weight:700; cursor:pointer;">
                          Batalkan
                        </button>
                      ` : ""}
                      ${isPaid ? `
                        <button type="button" class="btn-view-receipt" data-order-id="${ord.orderId}" style="background:#e8f5e9; color:#1b5e20; border:1px solid #c8e6c9; padding:0.35rem 0.8rem; border-radius:999px; font-size:0.76rem; font-weight:700; cursor:pointer;">
                          Lihat Struk
                        </button>
                      ` : ""}
                      <button type="button" class="btn-delete-order" data-order-id="${ord.orderId}" style="background:#ffebee; color:#c62828; border:1px solid #ffcdd2; padding:0.35rem 0.75rem; border-radius:999px; font-size:0.76rem; font-weight:700; cursor:pointer;">
                        Hapus Riwayat
                      </button>
                    </div>
                  </div>
                </div>`;
            }).join("");

      const adminStockSectionHtml = isAdmin
        ? `
          <details style="border-top:1px solid #e5e5ea; padding-top:0.9rem;">
            <summary style="font-weight:700; font-size:0.95rem; cursor:pointer; color:#f2852e;">⚙️ Pengaturan Stok Produk (Khusus Admin)</summary>
            <div style="margin-top:0.75rem;">
              ${Object.values(catalogDB).filter((p) => !p.comingSoon).map((prod) => `
                <div style="background:#f5f5f7; padding:0.85rem; border-radius:14px; margin-bottom:0.65rem;">
                  <strong style="font-size:0.92rem; display:block; margin-bottom:0.45rem;">${prod.name}</strong>
                  <div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:0.45rem;">
                    ${prod.colors.map((c) => `
                      <div style="display:flex; justify-content:space-between; align-items:center; background:#fff; padding:0.4rem 0.65rem; border-radius:8px; font-size:0.8rem;">
                        <span>${c.label}</span>
                        <input type="number" min="0" value="${c.stock}" data-stock-prod="${prod.id}" data-stock-color="${c.label}" class="quick-stock-input" style="width:52px; padding:0.2rem; border:1px solid #d2d2d7; border-radius:6px; text-align:center; font-weight:700;">
                      </div>
                    `).join("")}
                  </div>
                </div>
              `).join("")}
              <button type="button" id="btnSaveQuickStocks" class="asterio-btn-orange">Simpan Perubahan Stok ke Firebase</button>
            </div>
          </details>
        `
        : "";

      container.innerHTML = `
        <div class="asterio-header-bar">
          <h3>${isAdmin ? "Dashboard Admin & Pesanan" : "Akun & Riwayat Pesanan"}</h3>
          <button class="asterio-close-btn" data-close="profileOverlay">&times;</button>
        </div>
        <div style="background:#f5f5f7; padding:1.1rem; border-radius:16px; margin-bottom:1.1rem; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <span style="font-size:0.72rem; font-weight:700; color:${isAdmin ? "#1b5e20" : "#f2852e"}; text-transform:uppercase;">
              ${isAdmin ? "● Administrator ASTERIO" : "Member Terverifikasi"}
            </span>
            <h4 style="font-size:1.1rem; margin:0.15rem 0;">${userProfile.name}</h4>
            <p style="font-size:0.82rem; color:#6e6e73;">${userProfile.email} • ${userProfile.phone}</p>
          </div>
          <button id="btnLogoutProfile" style="background:#111; color:#fff; border:none; padding:0.5rem 1rem; border-radius:999px; font-size:0.82rem; font-weight:600; cursor:pointer;">Logout</button>
        </div>

        <h4 style="font-size:0.98rem; margin-bottom:0.65rem;">Riwayat Pesanan Saya (${localOrders.length})</h4>
        <div style="margin-bottom:1.35rem;">${ordersHtml}</div>

        ${adminStockSectionHtml}
      `;

      document.getElementById("btnLogoutProfile").addEventListener("click", () => {
        userProfile = null;
        localStorage.removeItem("asterio_user");
        syncBadgePosition();
        openProfileModal();
      });

      if (isAdmin) {
        document.getElementById("btnSaveQuickStocks")?.addEventListener("click", async () => {
          const inputs = container.querySelectorAll(".quick-stock-input");
          const grouped = {};
          inputs.forEach((inp) => {
            const pid = inp.dataset.stockProd;
            const cname = inp.dataset.stockColor;
            const val = Math.max(0, parseInt(inp.value, 10) || 0);
            if (!grouped[pid]) grouped[pid] = {};
            grouped[pid][cname] = val;

            const cObj = catalogDB[pid]?.colors.find((c) => c.label === cname);
            if (cObj) cObj.stock = val;
          });

          if (typeof window.refreshDetailStockUI === "function") window.refreshDetailStockUI();

          if (db) {
            for (const [pid, colorStocks] of Object.entries(grouped)) {
              await db.collection("products").doc(pid).set({ colorStocks }, { merge: true });
            }
          }
          showToast("Stok seluruh produk berhasil diperbarui secara real-time!");
        });
      }

      container.querySelectorAll(".btn-pay-now-order").forEach((btn) => {
        btn.addEventListener("click", () => {
          const targetOrder = localOrders.find((o) => o.orderId === btn.dataset.orderId);
          if (!targetOrder) return;
          document.getElementById("profileOverlay").classList.remove("active");
          window.openPaymentExecutionModal(targetOrder);
        });
      });

      container.querySelectorAll(".btn-view-receipt").forEach((btn) => {
        btn.addEventListener("click", () => {
          const targetOrder = localOrders.find((o) => o.orderId === btn.dataset.orderId);
          if (!targetOrder) return;
          document.getElementById("profileOverlay").classList.remove("active");
          window.openReceiptModal(targetOrder);
        });
      });

      container.querySelectorAll(".btn-cancel-order").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const targetId = btn.dataset.orderId;
          if (!confirm(`Batalkan pesanan ${targetId}? Stok produk akan dikembalikan ke semula.`)) return;

          btn.disabled = true;
          btn.textContent = "Membatalkan...";
          const targetOrder = localOrders.find((o) => o.orderId === targetId);
          if (!targetOrder) return;

          if (db) {
            try {
              await db.collection("orders").doc(targetId).update({ status: "Dibatalkan" });
            } catch (err) {}
          }

          for (const item of targetOrder.items) {
            const colorName = item.color || (item.variant ? item.variant.split(" • ")[0] : "Black");
            await adjustFirestoreStock(item.id, colorName, +item.qty);
          }

          targetOrder.status = "Dibatalkan";
          localStorage.setItem("asterio_orders", JSON.stringify(localOrders));
          showToast(`Pesanan ${targetId} dibatalkan. Stok dikembalikan!`);
          openProfileModal();
        });
      });

      container.querySelectorAll(".btn-delete-order").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const targetId = btn.dataset.orderId;
          const targetOrder = localOrders.find((o) => o.orderId === targetId);
          if (!targetOrder) return;

          if (!confirm(`Hapus riwayat pesanan ${targetId} secara permanen?`)) return;

          btn.disabled = true;
          btn.textContent = "Menghapus...";

          const st = targetOrder.status.toLowerCase();
          if (!st.includes("batal") && !st.includes("lunas") && !st.includes("berhasil") && !st.includes("selesai")) {
            for (const item of targetOrder.items) {
              const colorName = item.color || (item.variant ? item.variant.split(" • ")[0] : "Black");
              await adjustFirestoreStock(item.id, colorName, +item.qty);
            }
          }

          if (db) {
            try {
              await db.collection("orders").doc(targetId).delete();
            } catch (err) {}
          }

          localOrders = localOrders.filter((o) => o.orderId !== targetId);
          localStorage.setItem("asterio_orders", JSON.stringify(localOrders));
          showToast(`Riwayat pesanan ${targetId} berhasil dihapus.`);
          openProfileModal();
        });
      });

      return;
    }

    container.innerHTML = `
      <div class="asterio-header-bar">
        <h3>Akun ASTERIO</h3>
        <button class="asterio-close-btn" data-close="profileOverlay">&times;</button>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem; background:#f5f5f7; padding:0.35rem; border-radius:12px; margin-bottom:1.25rem;">
        <button type="button" id="tabLoginBtn" style="padding:0.6rem; border:none; border-radius:9px; font-weight:700; font-size:0.9rem; cursor:pointer; background:#ffffff; color:#f2852e;">Masuk (Login)</button>
        <button type="button" id="tabRegisterBtn" style="padding:0.6rem; border:none; border-radius:9px; font-weight:600; font-size:0.9rem; cursor:pointer; background:transparent; color:#6e6e73;">Daftar Baru</button>
      </div>
      <div id="authAlertBox" style="display:none; padding:0.75rem 1rem; border-radius:10px; font-size:0.86rem; font-weight:500; margin-bottom:1rem;"></div>

      <form id="asterioLoginForm">
        <label class="asterio-label">Email</label>
        <input type="email" class="asterio-input" id="loginEmail" placeholder="Masukkan email terdaftar" required>
        <label class="asterio-label">Password</label>
        <input type="password" class="asterio-input" id="loginPassword" placeholder="Masukkan password" required>
        <button type="submit" class="asterio-btn-orange" id="btnSubmitLogin">Masuk Sekarang</button>
      </form>

      <form id="asterioRegisterForm" style="display:none;">
        <div id="regStep1">
          <label class="asterio-label">Nama Lengkap</label>
          <input type="text" class="asterio-input" id="regName" placeholder="Nama lengkap kamu" required>
          <label class="asterio-label">Email (Gmail)</label>
          <input type="email" class="asterio-input" id="regEmail" placeholder="contoh@gmail.com" required>
          <label class="asterio-label">Nomor WhatsApp</label>
          <input type="tel" class="asterio-input" id="regPhone" placeholder="0812xxxxxxxx" required>
          <label class="asterio-label">Buat Password</label>
          <input type="password" class="asterio-input" id="regPassword" placeholder="Minimal 6 karakter" minlength="6" required>
          <button type="submit" class="asterio-btn-orange" id="btnSendOtp">Kirim Kode Verifikasi ke Gmail</button>
        </div>

        <div id="regStep2" style="display:none;">
          <p style="font-size:0.86rem; color:#424245; margin-bottom:0.85rem; line-height:1.5;">
            Kami telah mengirim <strong>6 digit kode OTP</strong> ke Gmail <strong id="otpTargetEmail"></strong>. Cek folder <em>Inbox</em> atau <em>Spam</em>.
          </p>
          <label class="asterio-label">Masukkan 6 Digit Kode OTP</label>
          <input type="text" class="asterio-input" id="regOtpInput" placeholder="Contoh: 482910" maxlength="6" style="text-align:center; font-size:1.25rem; font-weight:700; letter-spacing:0.3em;">
          <button type="button" class="asterio-btn-orange" id="btnVerifyOtp">Verifikasi & Selesaikan Pendaftaran</button>
          <button type="button" id="btnBackToReg1" style="width:100%; background:none; border:none; color:#6e6e73; font-size:0.82rem; margin-top:0.65rem; cursor:pointer;">&larr; Ubah Email / Data Diri</button>
        </div>
      </form>
    `;

    const tabLogin = document.getElementById("tabLoginBtn");
    const tabReg = document.getElementById("tabRegisterBtn");
    const formLogin = document.getElementById("asterioLoginForm");
    const formReg = document.getElementById("asterioRegisterForm");
    const alertBox = document.getElementById("authAlertBox");

    function showAuthAlert(msg) {
      alertBox.style.display = "block";
      alertBox.style.background = "#ffebee";
      alertBox.style.color = "#c62828";
      alertBox.textContent = msg;
    }

    tabLogin.addEventListener("click", () => {
      alertBox.style.display = "none";
      formLogin.style.display = "block";
      formReg.style.display = "none";
      tabLogin.style.background = "#ffffff";
      tabLogin.style.color = "#f2852e";
      tabReg.style.background = "transparent";
      tabReg.style.color = "#6e6e73";
    });

    tabReg.addEventListener("click", () => {
      alertBox.style.display = "none";
      formLogin.style.display = "none";
      formReg.style.display = "block";
      tabReg.style.background = "#ffffff";
      tabReg.style.color = "#f2852e";
      tabLogin.style.background = "transparent";
      tabLogin.style.color = "#6e6e73";
    });

    const EMAILJS_PUBLIC_KEY = "voMwkxyy8GGqMrnNG";
    const EMAILJS_SERVICE_ID = "service_asterio";
    const EMAILJS_TEMPLATE_ID = "template_u0mlgot";

    let generatedOtp = null;
    let pendingRegData = null;

    formReg.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!db) return showAuthAlert("Database Firestore belum terhubung!");

      const btn = document.getElementById("btnSendOtp");
      btn.disabled = true;
      btn.textContent = "Mengirim kode ke Gmail...";

      const name = document.getElementById("regName").value.trim();
      const email = document.getElementById("regEmail").value.trim().toLowerCase();
      const phone = document.getElementById("regPhone").value.trim();
      const password = document.getElementById("regPassword").value;

      try {
        const existingDoc = await db.collection("users").doc(email).get();
        if (existingDoc.exists) {
          btn.disabled = false;
          btn.textContent = "Kirim Kode Verifikasi ke Gmail";
          return showAuthAlert("Email ini sudah terdaftar! Silakan pindah ke tab Masuk.");
        }

        generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
        pendingRegData = { name, email, phone, password };

        const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            service_id: EMAILJS_SERVICE_ID,
            template_id: EMAILJS_TEMPLATE_ID,
            user_id: EMAILJS_PUBLIC_KEY,
            template_params: {
              name: name,
              to_name: name,
              email: email,
              to_email: email,
              passcode: generatedOtp,
              otp_code: generatedOtp
            }
          })
        });

        if (!res.ok) {
          const errDetail = await res.text();
          throw new Error(errDetail || "Gagal mengirim email OTP");
        }

        alertBox.style.display = "none";
        document.getElementById("regStep1").style.display = "none";
        document.getElementById("regStep2").style.display = "block";
        document.getElementById("otpTargetEmail").textContent = email;
      } catch (err) {
        showAuthAlert("Gagal mengirim kode ke Gmail. Pastikan Public Key, Service ID & Template ID benar.");
      } finally {
        btn.disabled = false;
        btn.textContent = "Kirim Kode Verifikasi ke Gmail";
      }
    });

    document.getElementById("btnVerifyOtp").addEventListener("click", async () => {
      const inputCode = document.getElementById("regOtpInput").value.trim();
      if (!generatedOtp || inputCode !== generatedOtp) {
        return showAuthAlert("Kode OTP salah! Silakan cek kembali kotak masuk Gmail kamu.");
      }

      const verifyBtn = document.getElementById("btnVerifyOtp");
      verifyBtn.disabled = true;
      verifyBtn.textContent = "Menyimpan akun...";

      try {
        await db.collection("users").doc(pendingRegData.email).set({
          ...pendingRegData,
          verified: true,
          createdAt: new Date().toLocaleString("id-ID")
        });

        userProfile = {
          name: pendingRegData.name,
          email: pendingRegData.email,
          phone: pendingRegData.phone
        };
        localStorage.setItem("asterio_user", JSON.stringify(userProfile));
        generatedOtp = null;
        pendingRegData = null;
        syncBadgePosition();
        openProfileModal();
      } catch (err) {
        verifyBtn.disabled = false;
        verifyBtn.textContent = "Verifikasi & Selesaikan Pendaftaran";
        showAuthAlert("Gagal menyimpan akun ke database.");
      }
    });

    document.getElementById("btnBackToReg1").addEventListener("click", () => {
      alertBox.style.display = "none";
      document.getElementById("regStep2").style.display = "none";
      document.getElementById("regStep1").style.display = "block";
    });

    formLogin.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!db) return showAuthAlert("Database Firestore belum terhubung!");
      const btn = document.getElementById("btnSubmitLogin");
      btn.disabled = true;
      btn.textContent = "Memeriksa akun...";

      const email = document.getElementById("loginEmail").value.trim().toLowerCase();
      const password = document.getElementById("loginPassword").value;

      try {
        const docSnap = await db.collection("users").doc(email).get();
        if (!docSnap.exists) {
          btn.disabled = false;
          btn.textContent = "Masuk Sekarang";
          return showAuthAlert("Email tidak ditemukan! Silakan daftar akun baru.");
        }
        const userData = docSnap.data();
        if (userData.password !== password) {
          btn.disabled = false;
          btn.textContent = "Masuk Sekarang";
          return showAuthAlert("Password salah! Silakan periksa kembali password kamu.");
        }
        userProfile = { name: userData.name, email: userData.email, phone: userData.phone };
        localStorage.setItem("asterio_user", JSON.stringify(userProfile));
        syncBadgePosition();
        openProfileModal();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "Masuk Sekarang";
        showAuthAlert("Terjadi kesalahan saat menghubungi database.");
      }
    });
  }

  // 10. SEARCH POPUP GLOBAL
  function renderSearch(keyword = "") {
    const resEl = document.getElementById("globalSearchResults");
    const filtered = Object.values(catalogDB).filter((p) => p.name.toLowerCase().includes(keyword.toLowerCase()));
    resEl.innerHTML = filtered.map((p) => `
      <a href="product-detail.html?id=${p.id}" class="asterio-search-item" style="text-decoration:none; color:inherit;">
        <div><strong>${p.name}</strong><div style="font-size:0.82rem; color:#6e6e73;">${p.colors.length} Pilihan Warna</div></div>
        <span style="color:#f2852e; font-weight:700; font-size:0.9rem;">${p.comingSoon ? "Coming Soon" : formatRp(p.basePrice)}</span>
      </a>`).join("");
  }

  document.getElementById("globalSearchInput").addEventListener("input", (e) => renderSearch(e.target.value));

  document.addEventListener("click", async (e) => {
    if (e.target.dataset.close) {
      if (e.target.dataset.close === "checkoutOverlay") {
        clearPaymentTimer();
        await cancelPendingDirectBuy();
      }
      document.getElementById(e.target.dataset.close).classList.remove("active");
    }
    if (e.target.classList.contains("asterio-overlay")) {
      if (e.target.id === "checkoutOverlay") {
        clearPaymentTimer();
        await cancelPendingDirectBuy();
      }
      e.target.classList.remove("active");
    }
  });

  setTimeout(syncBadgePosition, 150);
  renderCart();

  // ============================================================
  // 11. CINEMATIC APPLE-STYLE MOTION & TEAM MEMBERS ORBIT
  // ============================================================
  const animStyle = document.createElement("style");
  animStyle.textContent = `
    html { scroll-behavior: smooth; }
    .asterio-scroll-progress {
      position: fixed; top: 0; left: 0; height: 3px; width: 0%;
      background: linear-gradient(90deg, #f2852e, #ffb067);
      z-index: 3000; pointer-events: none; transition: width 0.15s ease-out;
    }
    .site-header {
      transition: background 0.5s cubic-bezier(0.16, 1, 0.3, 1),
                  box-shadow 0.5s cubic-bezier(0.16, 1, 0.3, 1),
                  backdrop-filter 0.5s ease;
    }
    .site-header.scrolled {
      background: rgba(255, 255, 255, 0.82) !important;
      backdrop-filter: blur(18px) saturate(180%);
      -webkit-backdrop-filter: blur(18px) saturate(180%);
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.05);
    }
    .asterio-reveal {
      opacity: 0; transform: translateY(36px) scale(0.985); filter: blur(6px);
      transition: opacity 0.95s cubic-bezier(0.16, 1, 0.3, 1),
                  transform 1.05s cubic-bezier(0.16, 1, 0.3, 1),
                  filter 0.95s cubic-bezier(0.16, 1, 0.3, 1);
      will-change: opacity, transform, filter;
    }
    .asterio-reveal.is-visible { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
    @keyframes asterioGentleFloat {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-9px); }
    }
    .story-visual img, .trade-in-phone { animation: asterioGentleFloat 5.5s ease-in-out infinite; }
    .catalog-card, .product-card, .channel-card, .related-card, .review-card {
      transition: transform 0.55s cubic-bezier(0.16, 1, 0.3, 1),
                  box-shadow 0.55s cubic-bezier(0.16, 1, 0.3, 1) !important;
      transform-style: preserve-3d;
    }
    .catalog-card:hover, .product-card:hover, .channel-card:hover, .related-card:hover {
      box-shadow: 0 20px 44px rgba(0, 0, 0, 0.08) !important;
    }
    .catalog-img-wrap img, .product-photo img, .related-image img {
      transition: transform 0.65s cubic-bezier(0.16, 1, 0.3, 1) !important;
    }
    .catalog-card:hover .catalog-img-wrap img,
    .product-card:hover .product-photo img,
    .related-card:hover .related-image img {
      transform: scale(1.06) translateY(-6px);
    }
    .btn-primary, .btn-outline, .detail-buy, .detail-cart, .asterio-btn-orange {
      position: relative; overflow: hidden;
      transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1),
                  background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease !important;
    }
    .btn-primary::after, .detail-buy::after, .asterio-btn-orange::after {
      content: ""; position: absolute; top: 0; left: -130%; width: 65%; height: 100%;
      background: linear-gradient(120deg, transparent, rgba(255,255,255,0.38), transparent);
      transform: skewX(-22deg); transition: left 0.9s cubic-bezier(0.16, 1, 0.3, 1); pointer-events: none;
    }
    .btn-primary:hover::after, .detail-buy:hover::after, .asterio-btn-orange:hover::after { left: 150%; }
    .btn-primary:hover, .detail-buy:hover, .asterio-btn-orange:hover { box-shadow: 0 10px 24px rgba(242, 133, 46, 0.28); }
    .btn-primary:active, .btn-outline:active, .detail-buy:active, .detail-cart:active, .asterio-btn-orange:active {
      transform: scale(0.96) !important;
    }
    @keyframes asterioFadeBackdrop { from { opacity: 0; } to { opacity: 1; } }
    @keyframes asterioModalSpring { from { opacity: 0; transform: scale(0.94) translateY(22px); } to { opacity: 1; transform: scale(1) translateY(0); } }
    @keyframes asterioDrawerGlide { from { transform: translateX(100%); opacity: 0.7; } to { transform: translateX(0); opacity: 1; } }
    .asterio-overlay.active { animation: asterioFadeBackdrop 0.38s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .asterio-overlay.active .asterio-modal { animation: asterioModalSpring 0.48s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .asterio-overlay.active .asterio-drawer { animation: asterioDrawerGlide 0.48s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    #detailImage {
      transition: opacity 0.38s cubic-bezier(0.16, 1, 0.3, 1), transform 0.55s cubic-bezier(0.16, 1, 0.3, 1), filter 0.38s ease;
    }
    #detailImage.img-switching { opacity: 0.18; transform: scale(0.96); filter: blur(4px); }
  `;
  document.head.appendChild(animStyle);

  const progressBar = document.createElement("div");
  progressBar.className = "asterio-scroll-progress";
  document.body.appendChild(progressBar);

  const siteHeader = document.querySelector(".site-header");
  window.addEventListener("scroll", () => {
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
    progressBar.style.width = `${pct}%`;
    if (siteHeader) siteHeader.classList.toggle("scrolled", scrollTop > 20);
  }, { passive: true });

  const revealTargets = document.querySelectorAll(
    ".hero, .page-hero, .benefit, .product-card, .catalog-card, .trade-in, .story-content, .story-visual, .stat-item, .channel-card, .contact-form-card, .faq-section, .detail-gallery, .detail-product-info, .review-card, .related-card, .team-members-section"
  );

  revealTargets.forEach((el, idx) => {
    el.classList.add("asterio-reveal");
    el.style.transitionDelay = `${(idx % 4) * 120}ms`;
  });

  const revealObserver = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
  );
  revealTargets.forEach((el) => revealObserver.observe(el));

  // ANIMASI INTERAKTIF ANGGOTA TIM DI ABOUT.HTML
  const teamSection = document.querySelector("[data-team-members]");
  if (teamSection) {
    const teamStage = teamSection.querySelector("[data-team-stage]");
    const teamCopy = teamSection.querySelector(".team-copy");
    const teamIntro = teamSection.querySelector("[data-team-intro]");
    const teamProfile = teamSection.querySelector("[data-team-profile]");
    const teamName = teamSection.querySelector("[data-team-name]");
    const teamNim = teamSection.querySelector("[data-team-nim]");
    const teamRole = teamSection.querySelector("[data-team-role]");
    const teamContribution = teamSection.querySelector("[data-team-contribution]");
    const teamPhotos = [...teamSection.querySelectorAll("[data-team-photo]")];
    const teamNameButtons = [...teamSection.querySelectorAll("[data-team-select]")];
    const teamMembers = {
      bagas: { name: "Bagas Aji Amrullah", nim: "2607421013", role: "Front-End Developer", contribution: "Coding halaman dan interaksi website." },
      haidar: { name: "Haidar Daffa Putrana Baban", nim: "2607421049", role: "UI/UX Designer", contribution: "Merancang desain antarmuka di Figma." },
      fahmy: { name: "Muhammad Fahmy Akmal", nim: "2607421053", role: "Front-End Developer", contribution: "Mengembangkan katalog dan detail produk." },
      reviera: { name: "Reviera Isnain Hudzaif", nim: "2607421047", role: "QA/QC Tester", contribution: "Menguji fungsi website dan tampilannya di berbagai ukuran layar." },
      syifa: { name: "Syifa Azzahra", nim: "2607421055", role: "Asset & Content Curator + Dokumentasi", contribution: "Mengkurasi aset dan konten, serta menyusun PPT dan laporan." }
    };
    const orbitLanes = [-0.74, -0.37, 0, 0.37, 0.74];
    const photoOrbit = teamPhotos.map((photo) => ({
      photo, phase: 0, speed: 0, lane: 0, radiusScale: 1, bobPhase: 0, bobAmplitude: 0, x: null, y: null, z: 0, scale: 1, rotation: 0
    }));
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let selectedTeamMember = null;
    let hoveredTeamMember = null;
    let hoverCooldownUntil = 0;
    let renderedTeamContent = null;
    let orbitStartedAt = performance.now();
    let lastOrbitFrameAt = orbitStartedAt;

    function resetTeamOrbit() {
      const lanes = [...orbitLanes];
      for (let index = lanes.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [lanes[index], lanes[randomIndex]] = [lanes[randomIndex], lanes[index]];
      }
      photoOrbit.forEach((state, index) => {
        state.phase = Math.random() * Math.PI * 2;
        state.speed = 0.52 + Math.random() * 0.36;
        state.lane = lanes[index];
        state.radiusScale = 0.92 + Math.random() * 0.16;
        state.bobPhase = Math.random() * Math.PI * 2;
        state.bobAmplitude = 8 + Math.random() * 13;
      });
      orbitStartedAt = performance.now();
      lastOrbitFrameAt = orbitStartedAt;
    }

    function updateTeamPhotos(timestamp) {
      const stageWidth = teamStage.clientWidth;
      const stageHeight = teamStage.clientHeight;
      const photoWidth = teamPhotos[0].offsetWidth;
      const radiusX = Math.max(0, Math.min(stageWidth * 0.34, (stageWidth - photoWidth) / 2 - 12));
      const radiusY = stageHeight * 0.32;
      const depthRange = Math.min(145, stageHeight * 0.25);
      const elapsed = prefersReducedMotion ? 0 : (timestamp - orbitStartedAt) / 1000;
      const delta = Math.min(Math.max((timestamp - lastOrbitFrameAt) / 1000, 0), 0.05);
      const positionEasing = prefersReducedMotion ? 1 : 1 - Math.exp(-delta * 4);
      const depthEasing = prefersReducedMotion ? 1 : 1 - Math.exp(-delta * 2.6);
      const focusedMember = hoveredTeamMember || selectedTeamMember;

      photoOrbit.forEach((state) => {
        const laneProgress = (state.lane + 0.74) / 1.48;
        const angle = state.phase + elapsed * state.speed;
        const depthRatio = Math.sin(angle);
        const targetZ = depthRatio * depthRange;
        const radius = radiusX * (0.42 + laneProgress * 0.58) * state.radiusScale;
        let targetX = Math.cos(angle) * radius;
        let targetY = state.lane * radiusY + Math.sin(angle * 1.35 + state.bobPhase) * state.bobAmplitude;
        let targetScale = 0.84 + ((depthRatio + 1) / 2) * 0.2;
        let targetRotation = Math.sin(angle * 0.7 + state.bobPhase) * 7;
        let targetDepth = targetZ;
        const isFocused = state.photo.dataset.teamPhoto === focusedMember;

        if (isFocused) {
          targetX = 0; targetY = 0; targetDepth = depthRange * 0.72; targetScale = 1.08; targetRotation = 0;
        }

        if (state.x === null) {
          state.x = targetX; state.y = targetY; state.z = targetDepth; state.scale = targetScale; state.rotation = targetRotation;
        } else {
          state.x += (targetX - state.x) * positionEasing;
          state.y += (targetY - state.y) * positionEasing;
          state.z += (targetDepth - state.z) * depthEasing;
          state.scale += (targetScale - state.scale) * depthEasing;
          state.rotation += (targetRotation - state.rotation) * positionEasing;
        }

        const depthOpacity = 0.62 + ((state.z / depthRange + 1) / 2) * 0.38;
        state.photo.style.left = `calc(50% + ${state.x.toFixed(2)}px)`;
        state.photo.style.top = `calc(50% + ${state.y.toFixed(2)}px)`;
        state.photo.style.transform = `translate3d(-50%, -50%, ${state.z.toFixed(2)}px) rotateZ(${state.rotation.toFixed(2)}deg) scale(${state.scale.toFixed(3)})`;
        state.photo.style.zIndex = isFocused ? "500" : String(Math.round(100 + state.z));
        state.photo.style.opacity = isFocused ? "1" : (focusedMember ? "0.24" : depthOpacity.toFixed(2));
      });
      lastOrbitFrameAt = timestamp;
    }

    function animateTeamPhotos(timestamp) {
      updateTeamPhotos(timestamp);
      if (!prefersReducedMotion) window.requestAnimationFrame(animateTeamPhotos);
    }

    function renderTeamMembers() {
      const focusedMember = hoveredTeamMember || selectedTeamMember;
      const nextTeamContent = selectedTeamMember || null;
      teamStage.classList.toggle("has-focus", Boolean(focusedMember));
      teamPhotos.forEach((photo) => {
        const isFocused = photo.dataset.teamPhoto === focusedMember;
        photo.classList.toggle("is-focused", isFocused);
        photo.classList.toggle("is-dimmed", Boolean(focusedMember) && !isFocused);
      });
      teamNameButtons.forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.teamSelect === selectedTeamMember));
      });
      if (selectedTeamMember) {
        const member = teamMembers[selectedTeamMember];
        teamName.textContent = member.name;
        teamNim.textContent = member.nim;
        teamRole.textContent = member.role;
        teamContribution.textContent = member.contribution;
        teamIntro.hidden = true;
        teamProfile.hidden = false;
      } else {
        teamIntro.hidden = false;
        teamProfile.hidden = true;
      }
      if (renderedTeamContent !== nextTeamContent) {
        teamCopy.classList.remove("is-content-changing");
        void teamCopy.offsetWidth;
        teamCopy.classList.add("is-content-changing");
        renderedTeamContent = nextTeamContent;
      }
      if (prefersReducedMotion) updateTeamPhotos(performance.now());
    }

    function selectTeamMember(memberId) {
      if (!teamMembers[memberId]) return;
      selectedTeamMember = memberId;
      hoveredTeamMember = null;
      renderTeamMembers();
    }

    function resetTeamSelection() {
      selectedTeamMember = null;
      hoveredTeamMember = null;
      hoverCooldownUntil = performance.now() + 2000;
      resetTeamOrbit();
      renderTeamMembers();
    }

    teamPhotos.forEach((photo) => {
      const memberId = photo.dataset.teamPhoto;
      photo.addEventListener("focus", () => {
        if (!selectedTeamMember && performance.now() >= hoverCooldownUntil) {
          hoveredTeamMember = memberId;
          renderTeamMembers();
        }
      });
      photo.addEventListener("click", () => {
        if (selectedTeamMember === memberId) resetTeamSelection();
        else selectTeamMember(memberId);
      });
    });

    teamStage.addEventListener("pointermove", (event) => {
      if ((event.pointerType === "mouse" || event.pointerType === "pen") && !selectedTeamMember && !hoveredTeamMember && performance.now() >= hoverCooldownUntil) {
        const photo = event.target.closest("[data-team-photo]");
        if (photo) {
          hoveredTeamMember = photo.dataset.teamPhoto;
          renderTeamMembers();
        }
      }
    });
    teamStage.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") {
        hoveredTeamMember = null;
        renderTeamMembers();
      }
    });
    teamStage.addEventListener("focusout", (event) => {
      if (!teamStage.contains(event.relatedTarget)) {
        hoveredTeamMember = null;
        renderTeamMembers();
      }
    });
    teamNameButtons.forEach((button) => {
      button.addEventListener("click", () => selectTeamMember(button.dataset.teamSelect));
    });
    teamCopy.addEventListener("animationend", (event) => {
      if (event.target === teamCopy) teamCopy.classList.remove("is-content-changing");
    });
    teamSection.querySelector("[data-team-return]").addEventListener("click", resetTeamSelection);

    resetTeamOrbit();
    renderTeamMembers();
    if (!prefersReducedMotion) window.requestAnimationFrame(animateTeamPhotos);
    else window.addEventListener("resize", () => updateTeamPhotos(performance.now()), { passive: true });
  }

  document.querySelectorAll(".catalog-card, .product-card, .related-card").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg) translateY(-6px)`;
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "perspective(900px) rotateY(0deg) rotateX(0deg) translateY(0px)";
    });
  });

  const detailImgNode = document.getElementById("detailImage");
  if (detailImgNode) {
    document.querySelectorAll(".color-dot, .detail-thumb").forEach((btn) => {
      btn.addEventListener("click", () => {
        detailImgNode.classList.add("img-switching");
        setTimeout(() => detailImgNode.classList.remove("img-switching"), 240);
      });
    });
  }

  const statNumbers = document.querySelectorAll(".stat-item h3");
  if (statNumbers.length > 0) {
    const statObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          const raw = el.textContent.trim();
          const match = raw.match(/^(\d+)(.*)$/);
          if (match) {
            const targetVal = parseInt(match[1], 10);
            const suffix = match[2] || "";
            const duration = 1600;
            const startTime = performance.now();
            function tick(now) {
              const elapsed = now - startTime;
              const progress = Math.min(elapsed / duration, 1);
              const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
              el.textContent = `${Math.round(eased * targetVal)}${suffix}`;
              if (progress < 1) requestAnimationFrame(tick);
            }
            requestAnimationFrame(tick);
          }
          obs.unobserve(el);
        });
      },
      { threshold: 0.35 }
    );
    statNumbers.forEach((h3) => statObserver.observe(h3));
  }
});

// ============================================================
// 12. CALL CENTER: LACAK PESANAN & EASY TRADE-IN
// ============================================================
(function initAsterioCallCenter() {
  const fmtRupiah = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");

  function renderTrackingResult(ord) {
    const out = document.getElementById("liveTrackOutput");
    if (!out) return;

    const isCanceled = (ord.status || "").toLowerCase().includes("batal");
    const statusText = isCanceled ? "Dibatalkan" : "Dalam Perjalanan";
    const pillBg = isCanceled ? "#ffebee" : "#fff3e0";
    const pillColor = isCanceled ? "#c62828" : "#e65100";
    const awb = "JNE-AST" + (ord.orderId || "784539").replace(/\D/g, "");

    const bodyHtml = isCanceled
      ? `<div style="background:#ffebee; color:#c62828; padding:0.75rem 1rem; border-radius:10px; font-size:0.84rem; font-weight:600; margin:0.9rem 0;">
           Pesanan ini telah dibatalkan dan stok unit telah dikembalikan.
         </div>`
      : `
        <div class="track-stepper" style="display:grid; grid-template-columns:repeat(4,1fr); gap:0.4rem; margin:1.1rem 0;">
          <div class="track-step done" style="text-align:center; font-size:0.72rem; color:#f2852e; font-weight:700;"><div style="height:6px; border-radius:999px; background:#f2852e; margin-bottom:0.35rem;"></div>Dipesan</div>
          <div class="track-step done" style="text-align:center; font-size:0.72rem; color:#f2852e; font-weight:700;"><div style="height:6px; border-radius:999px; background:#f2852e; margin-bottom:0.35rem;"></div>Dikemas</div>
          <div class="track-step done" style="text-align:center; font-size:0.72rem; color:#f2852e; font-weight:700;"><div style="height:6px; border-radius:999px; background:#f2852e; margin-bottom:0.35rem;"></div>Dalam Perjalanan</div>
          <div class="track-step" style="text-align:center; font-size:0.72rem; color:#8e8e93; font-weight:600;"><div style="height:6px; border-radius:999px; background:#e5e5ea; margin-bottom:0.35rem;"></div>Terkirim</div>
        </div>
        <div style="background:#fff7f0; border:1px solid rgba(242,133,46,0.25); border-radius:12px; padding:0.85rem 1rem; margin-bottom:0.95rem; font-size:0.82rem; line-height:1.55;">
          <div style="font-weight:700; color:#f2852e; margin-bottom:0.4rem;">🚚 Update Perjalanan Kurir (${awb})</div>
          <div><strong>● Hari ini, 14:20 WIB</strong> — Kurir sedang dalam perjalanan mengantar paket ke alamat penerima.</div>
          <div style="color:#6e6e73;"><strong>• Hari ini, 09:15 WIB</strong> — Paket berangkat dari Hub Sortir Jakarta Selatan.</div>
          <div style="color:#6e6e73;"><strong>• Kemarin, 19:40 WIB</strong> — Unit lolos QC & IMEI Terdaftar, diserahkan ke kurir berasuransi.</div>
        </div>`;

    out.innerHTML = `
      <div class="track-result-box" style="background:#fff; border-radius:18px; padding:1.35rem; border:1px solid #e5e5ea; margin-top:0.75rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
          <strong style="font-size:1.05rem; color:#111;">${ord.orderId}</strong>
          <span style="background:${pillBg}; color:${pillColor}; padding:0.28rem 0.8rem; border-radius:999px; font-size:0.76rem; font-weight:700;">● ${statusText}</span>
        </div>
        ${bodyHtml}
        <div style="font-size:0.85rem; color:#3a3a3c; line-height:1.6; border-top:1px solid #f2f2f7; padding-top:0.75rem;">
          <div><strong>Penerima:</strong> ${ord.customerName} (${ord.customerPhone})</div>
          <div><strong>Produk:</strong> ${(ord.items || []).map((i) => `${i.name} (${i.variant}) x${i.qty}`).join(", ")}</div>
          <div><strong>Kurir:</strong> ${ord.courier || "JNE YES + Asuransi Penuh"}</div>
          <div><strong>Total Bayar:</strong> <span style="color:#f2852e; font-weight:700;">${fmtRupiah(ord.totalAmount)}</span></div>
        </div>
      </div>`;
  }

  function runOrderTrack(rawId) {
    const out = document.getElementById("liveTrackOutput");
    if (!out) return;

    const orderId = (rawId || "").trim().toUpperCase();
    if (!orderId) {
      out.innerHTML = `<p style="color:#c62828; font-size:0.85rem; font-weight:600; margin-top:0.5rem;">Silakan masukkan ID Pesanan terlebih dahulu (contoh: AST-784539).</p>`;
      return;
    }

    const savedOrders = JSON.parse(localStorage.getItem("asterio_orders")) || [];
    const savedUser = JSON.parse(localStorage.getItem("asterio_user")) || null;
    const localMatch = savedOrders.find((o) => (o.orderId || "").toUpperCase() === orderId);

    if (localMatch) {
      renderTrackingResult(localMatch);
    } else if (orderId.startsWith("AST-")) {
      renderTrackingResult({
        orderId,
        customerName: savedUser?.name || "Pelanggan ASTERIO",
        customerPhone: savedUser?.phone || "0812-XXXX-XXXX",
        courier: "JNE YES + Asuransi Penuh (Gratis)",
        totalAmount: 18999000,
        status: "Dalam Perjalanan",
        items: [{ name: "iPhone 17", variant: "Sage Green • 256GB", qty: 1 }]
      });
    } else {
      out.innerHTML = `<div style="background:#ffebee; color:#c62828; padding:0.85rem 1rem; border-radius:12px; font-size:0.85rem; font-weight:600; margin-top:0.5rem;">ID Pesanan tidak valid. Gunakan format <strong>AST-XXXXXX</strong> (contoh: AST-784539).</div>`;
      return;
    }

    if (typeof db !== "undefined" && db) {
      db.collection("orders").doc(orderId).get().then((doc) => {
        if (doc.exists) renderTrackingResult(doc.data());
      }).catch(() => {});
    }
  }

  document.addEventListener("click", (e) => {
    const faqBtn = e.target.closest(".faq-question");
    if (faqBtn) {
      e.preventDefault();
      const item = faqBtn.closest(".faq-item");
      if (item) {
        item.classList.toggle("open");
        const icon = faqBtn.querySelector("span:last-child");
        if (icon) icon.textContent = item.classList.contains("open") ? "−" : "+";
      }
      return;
    }

    if (e.target.closest("#btnStartLiveTrack")) {
      e.preventDefault();
      const inp = document.getElementById("liveTrackInput");
      runOrderTrack(inp ? inp.value : "");
    }

    const chip = e.target.closest(".quick-chip");
    if (chip && chip.dataset.trackId) {
      e.preventDefault();
      const inp = document.getElementById("liveTrackInput");
      if (inp) inp.value = chip.dataset.trackId;
      runOrderTrack(chip.dataset.trackId);
    }

    if (e.target.closest("#btnApplyTradeIn")) {
      e.preventDefault();
      const tiModel = document.getElementById("tiModel");
      const tiCondition = document.getElementById("tiCondition");
      const tiEst = document.getElementById("tiEstimatedPrice");
      const modalBody = document.getElementById("checkoutModalBody");
      const modalOverlay = document.getElementById("checkoutOverlay");
      if (!tiModel || !tiCondition || !modalBody || !modalOverlay) return;

      const modelLabel = tiModel.options[tiModel.selectedIndex].text;
      const condLabel = tiCondition.options[tiCondition.selectedIndex].text;
      const estVal = tiEst ? tiEst.textContent : "Rp 12.500.000";
      const savedUser = JSON.parse(localStorage.getItem("asterio_user")) || null;

      modalBody.innerHTML = `
        <div class="asterio-header-bar">
          <h3>Pengajuan Easy Trade-In</h3>
          <button class="asterio-close-btn" data-close="checkoutOverlay">&times;</button>
        </div>
        <div style="background:#fff7f0; border:1px solid rgba(242,133,46,0.25); padding:1rem; border-radius:14px; margin-bottom:1rem; font-size:0.88rem;">
          <div>Perangkat Lama: <strong>${modelLabel}</strong></div>
          <div>Kondisi: <strong>${condLabel}</strong></div>
          <div style="margin-top:0.35rem; font-size:1.05rem; font-weight:800; color:#f2852e;">Estimasi Potongan: ${estVal}</div>
        </div>
        <form id="tradeInSubmitForm">
          <label class="asterio-label">Nama Lengkap</label>
          <input type="text" class="asterio-input" id="tiName" value="${savedUser?.name || ""}" required>
          <label class="asterio-label">Nomor WhatsApp</label>
          <input type="tel" class="asterio-input" id="tiPhone" value="${savedUser?.phone || ""}" required>
          <label class="asterio-label">Pilih iPhone Tujuan Upgrade</label>
          <select class="asterio-input" id="tiTargetPhone">
            <option value="iPhone 17 (Rp 18.999.000)">iPhone 17 — Rp 18.999.000</option>
            <option value="iPhone Air (Rp 16.999.000)">iPhone Air — Rp 16.999.000</option>
            <option value="iPhone 17 Pro (Rp 22.999.000)">iPhone 17 Pro — Rp 22.999.000</option>
            <option value="iPhone Duo (Rp 45.499.000)">iPhone Duo — Rp 45.499.000</option>
          </select>
          <button type="submit" class="asterio-btn-orange" id="btnConfirmTradeIn">Kirim Pengajuan Trade-In</button>
        </form>`;

      document.getElementById("tradeInSubmitForm").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const btn = document.getElementById("btnConfirmTradeIn");
        btn.disabled = true;
        btn.textContent = "Menyimpan...";

        const tradeId = "TRD-" + Date.now().toString().slice(-6);
        const applicantName = document.getElementById("tiName").value.trim();
        const applicantPhone = document.getElementById("tiPhone").value.trim();
        const targetPhone = document.getElementById("tiTargetPhone").value;

        if (typeof db !== "undefined" && db) {
          try {
            await db.collection("trade_ins").doc(tradeId).set({
              tradeId, applicantName, applicantPhone,
              oldDevice: modelLabel, condition: condLabel,
              estimatedValue: estVal, targetNewDevice: targetPhone,
              status: "Menunggu Jadwal Inspeksi",
              createdAt: new Date().toLocaleString("id-ID")
            });
          } catch (err) {}
        }

        const waMsg = encodeURIComponent(`Halo Tim ASTERIO, saya mengajukan Easy Trade-In:\nKode: *${tradeId}*\nNama: ${applicantName}\nHP Lama: ${modelLabel}\nEstimasi: ${estVal}\nUpgrade ke: ${targetPhone}`);
        modalBody.innerHTML = `
          <div style="text-align:center; padding:1rem 0;">
            <div style="width:56px; height:56px; background:#e8f5e9; color:#1b5e20; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:1.6rem; margin:0 auto 0.85rem;">✔</div>
            <h3>Pengajuan Trade-In Berhasil!</h3>
            <p style="color:#6e6e73; font-size:0.9rem; margin:0.35rem 0 1rem;">Kode Booking: <strong style="color:#f2852e;">${tradeId}</strong></p>
            <a href="https://wa.me/6283870555402?text=${waMsg}" target="_blank" rel="noopener" class="asterio-btn-orange" style="display:block; text-decoration:none; margin-bottom:0.5rem;">Konfirmasi via WhatsApp</a>
            <button type="button" class="btn-outline" style="width:100%;" data-close="checkoutOverlay">Tutup</button>
          </div>`;
      });

      modalOverlay.classList.add("active");
    }
  });

  document.addEventListener("DOMContentLoaded", () => {
    const chipsBox = document.getElementById("userOrderChips");
    if (chipsBox) {
      const savedOrders = JSON.parse(localStorage.getItem("asterio_orders")) || [];
      const list = savedOrders.length > 0 ? savedOrders.slice(0, 3).map((o) => o.orderId) : ["AST-784539"];
      chipsBox.innerHTML = `<span style="font-size:0.76rem; color:#6e6e73; align-self:center;">Coba lacak:</span>` +
        list.map((id) => `<button type="button" class="quick-chip" data-track-id="${id}">${id}</button>`).join("");
    }

    const tiModel = document.getElementById("tiModel");
    const tiCondition = document.getElementById("tiCondition");
    const tiEst = document.getElementById("tiEstimatedPrice");
    const calcTi = () => {
      if (!tiModel || !tiCondition || !tiEst) return;
      const val = Math.round(((parseInt(tiModel.value, 10) || 0) * (parseFloat(tiCondition.value) || 1)) / 50000) * 50000;
      tiEst.textContent = fmtRupiah(val);
    };
    if (tiModel && tiCondition) {
      tiModel.addEventListener("change", calcTi);
      tiCondition.addEventListener("change", calcTi);
      calcTi();
    }
  });
})();

// Submit Tiket Bantuan Call Center
document.addEventListener("submit", async (e) => {
  if (e.target && e.target.id === "realContactForm") {
    e.preventDefault();
    const btnSend = document.getElementById("btnSendContact");
    const successBox = document.getElementById("contactSuccessBox");
    if (btnSend) {
      btnSend.disabled = true;
      btnSend.textContent = "Mengirim Tiket...";
    }

    const ticketId = "TKT-" + Date.now().toString().slice(-6);
    const name = document.getElementById("contactName").value.trim();
    const email = document.getElementById("contactEmail").value.trim();
    const phone = document.getElementById("contactPhone").value.trim();
    const subject = document.getElementById("contactSubject").value;
    const message = document.getElementById("contactMsg").value.trim();

    if (typeof db !== "undefined" && db) {
      try {
        await db.collection("tickets").doc(ticketId).set({
          ticketId, name, email, phone, subject, message,
          status: "Menunggu Balasan Admin",
          createdAt: new Date().toLocaleString("id-ID")
        });
      } catch (err) {}
    }

    const waText = encodeURIComponent(
      `Halo Tim ASTERIO,\nNo. Tiket: *${ticketId}*\nNama: ${name}\nTopik: ${subject}\nPesan: ${message}`
    );

    if (successBox) {
      successBox.style.display = "block";
      successBox.innerHTML = `
        <div style="background:#e8f5e9; border:1px solid #c8e6c9; color:#1b5e20; padding:1.1rem; border-radius:16px; font-size:0.88rem; line-height:1.55;">
          <strong>✔ Tiket Bantuan Terkirim!</strong><br>
          Nomor Tiket: <strong style="color:#f2852e;">${ticketId}</strong><br>
          <a href="https://wa.me/6283870555402?text=${waText}" target="_blank" rel="noopener"
             style="display:inline-block; margin-top:0.65rem; background:#1b5e20; color:#fff; padding:0.5rem 1rem; border-radius:999px; text-decoration:none; font-weight:700; font-size:0.82rem;">
            Lanjutkan ke WhatsApp CS &rarr;
          </a>
        </div>`;
    }

    document.getElementById("contactMsg").value = "";
    if (btnSend) {
      btnSend.disabled = false;
      btnSend.textContent = "Kirim Tiket Bantuan";
    }
  }
});

// ============================================================
// 13. FITUR BANDINGKAN IPHONE (SIDE-BY-SIDE SPEC COMPARISON)
// ============================================================
(function initIphoneComparison() {
  const compareSpecsDB = {
    "iphone-17": {
      tagline: "Performa harian kencang & warna ikonik.",
      display: "6.1\" Super Retina XDR OLED (120Hz ProMotion)",
      chip: "Apple A19 Bionic (3nm)",
      camera: "48MP Main + 12MP Ultra Wide",
      battery: "Hingga 24 Jam Pemutaran Video",
      material: "Aerospace-Grade Aluminum + Ceramic Shield",
      port: "USB-C (USB 3) • MagSafe 25W"
    },
    "iphone-air": {
      tagline: "iPhone tertipis dan paling ringan yang pernah ada.",
      display: "6.6\" Ultra-Thin OLED Display (120Hz)",
      chip: "Apple A19 Bionic Efficiency Edition",
      camera: "48MP Fusion Single-Lens Pro System",
      battery: "Hingga 22 Jam Pemutaran Video",
      material: "Ultra-Light Titanium-Aluminum Alloy (5.5mm)",
      port: "USB-C • MagSafe Wireless"
    },
    "iphone-duo": {
      tagline: "Layar lipat revolusioner untuk multitasking maksimal.",
      display: "7.9\" Foldable Inner OLED + 6.2\" Cover Screen",
      chip: "Apple A19 Pro Max Ultra",
      camera: "Triple 48MP Pro Camera + LiDAR Scanner",
      battery: "Hingga 29 Jam Pemutaran Video (Dual-Cell)",
      material: "Grade 5 Titanium Hinge + Ultra-Thin Glass",
      port: "USB-C Thunderbolt 4 • MagSafe"
    },
    "iphone-17-pro": {
      tagline: "Kamera kelas sinema dan tenaga komputasi tertinggi.",
      display: "6.3\" LTPO Super Retina XDR (Always-On 120Hz)",
      chip: "Apple A19 Pro (6-Core GPU Ray Tracing)",
      camera: "48MP ProRAW + 48MP Ultra Wide + 5x Telephoto",
      battery: "Hingga 28 Jam Pemutaran Video",
      material: "Brushed Grade 5 Titanium",
      port: "USB-C 10Gbps • ProRes External Recording"
    },
    "iphone-18-pro": {
      tagline: "Generasi masa depan dengan Apple Silicon A20 Pro.",
      display: "6.3\" ProMotion XDR Under-Display Face ID",
      chip: "Apple A20 Pro (2nm Next-Gen Neural Engine)",
      camera: "Triple 48MP Variable-Aperture Pro System",
      battery: "Hingga 31 Jam Pemutaran Video",
      material: "Aerospace Titanium-Ceramic Unibody",
      port: "USB-C Thunderbolt 5 • Qi2 Ultra"
    },
    "iphone-16": {
      tagline: "Pilihan cerdas dengan fitur Apple Intelligence lengkap.",
      display: "6.1\" Super Retina XDR OLED (60Hz)",
      chip: "Apple A18 Bionic",
      camera: "48MP Fusion + 12MP Ultra Wide (Spatial Video)",
      battery: "Hingga 22 Jam Pemutaran Video",
      material: "Color-Infused Glass & Aluminum",
      port: "USB-C • Camera Control Button"
    }
  };

  let selectedCompareIds = ["iphone-17", "iphone-17-pro"];

  const cmpStyle = document.createElement("style");
  cmpStyle.textContent = `
    .asterio-compare-fab {
      position: fixed;
      bottom: 24px;
      left: 24px;
      background: #111;
      color: #fff;
      border: 1px solid rgba(255,255,255,0.12);
      padding: 0.78rem 1.2rem;
      border-radius: 999px;
      font-family: 'Inter', sans-serif;
      font-size: 0.86rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 0.55rem;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.22);
      cursor: pointer;
      z-index: 900;
      transition: transform 0.3s ease, background 0.3s ease;
    }
    .asterio-compare-fab:hover { background: #f2852e; transform: translateY(-3px); }
    .asterio-compare-fab .cmp-count-pill {
      background: #f2852e; color: #fff; font-size: 0.74rem; padding: 0.15rem 0.5rem; border-radius: 999px;
    }
    .asterio-compare-fab:hover .cmp-count-pill { background: #111; }
    .asterio-compare-modal { max-width: 920px !important; width: 96% !important; padding: 1.75rem !important; }
    .compare-grid-wrap { overflow-x: auto; margin-top: 0.5rem; }
    .compare-table { width: 100%; border-collapse: collapse; min-width: 580px; font-size: 0.85rem; }
    .compare-table th, .compare-table td {
      padding: 0.85rem 0.75rem; text-align: center; border-bottom: 1px solid #f2f2f7; vertical-align: middle;
    }
    .compare-table td:first-child {
      text-align: left; font-weight: 700; color: #6e6e73; width: 155px; background: #fafafa; border-radius: 10px 0 0 10px;
    }
    .compare-select {
      width: 100%; max-width: 200px; padding: 0.55rem 0.75rem; border-radius: 12px;
      border: 1px solid #d2d2d7; font-family: inherit; font-weight: 700; font-size: 0.88rem;
      color: #111; background: #f5f5f7; cursor: pointer;
    }
    .btn-card-compare {
      width: 100%; margin-top: 0.45rem; padding: 0.55rem 0.85rem; border-radius: 999px;
      border: 1px solid #d2d2d7; background: #fff; color: #111; font-size: 0.8rem;
      font-weight: 700; cursor: pointer; transition: all 0.25s ease;
    }
    .btn-card-compare:hover, .btn-card-compare.selected {
      background: #fff7f0; border-color: #f2852e; color: #f2852e;
    }
  `;
  document.head.appendChild(cmpStyle);

  const fabBtn = document.createElement("button");
  fabBtn.type = "button";
  fabBtn.className = "asterio-compare-fab";
  fabBtn.id = "asterioCompareFab";
  fabBtn.innerHTML = `<span>⚖️ Bandingkan iPhone</span><span class="cmp-count-pill" id="cmpFabBadge">2</span>`;
  document.body.appendChild(fabBtn);

  const cmpOverlay = document.createElement("div");
  cmpOverlay.className = "asterio-overlay center";
  cmpOverlay.id = "compareOverlay";
  cmpOverlay.innerHTML = `<div class="asterio-modal asterio-compare-modal" id="compareModalBody"></div>`;
  document.body.appendChild(cmpOverlay);

  const fmtRp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");

  function getProductList() {
    return [
      {
        id: "iphone-17",
        name: "iPhone 17",
        basePrice: 18999000,
        storages: ["256GB", "512GB"],
        colors: [
          { label: "Black", hex: "#242426", img: "assets/iphone-17-black.webp" },
          { label: "Mist Blue", hex: "#b9c9e2", img: "assets/iphone-17-mist-blue.webp" },
          { label: "Sage Green", hex: "#c5d0aa", img: "assets/iphone-17-sage.webp" },
          { label: "White", hex: "#f4f4f2", img: "assets/iphone-17-white.webp" }
        ]
      },
      {
        id: "iphone-air",
        name: "iPhone Air",
        basePrice: 16999000,
        storages: ["256GB", "512GB", "1TB"],
        colors: [
          { label: "Sky Blue", hex: "#c5d9ec", img: "assets/iphone-air-figma-0.png" }
        ]
      },
      {
        id: "iphone-duo",
        name: "iPhone Duo",
        basePrice: 45499000,
        storages: ["256GB", "512GB", "1TB", "2TB"],
        colors: [
          { label: "Star White", hex: "#f4f3ef", img: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/IPhone_Duo_Folded_Vector.svg/960px-IPhone_Duo_Folded_Vector.svg.png" }
        ]
      },
      {
        id: "iphone-17-pro",
        name: "iPhone 17 Pro",
        basePrice: 22999000,
        storages: ["256GB", "512GB", "1TB", "2TB"],
        colors: [
          { label: "Cosmic Orange", hex: "#d96b27", img: "https://upload.wikimedia.org/wikipedia/commons/0/0b/IPhone_17_Pro.png" },
          { label: "Deep Blue", hex: "#2c3e55", img: "https://pngimg.com/uploads/iphone17/iphone17_PNG15.png" },
          { label: "Silver", hex: "#e1e2e4", img: "https://pngimg.com/uploads/iphone17/iphone17_PNG115536.png" }
        ]
      },
      {
        id: "iphone-18-pro",
        name: "iPhone 18 Pro",
        comingSoon: true,
        basePrice: 0,
        storages: ["Coming Soon"],
        colors: [
          { label: "Black", hex: "#171717", img: "assets/iphone-18-pro-black-front-back.png" },
          { label: "Burgundy", hex: "#713d4d", img: "assets/iphone-18-pro-burgundy-front-back.png" },
          { label: "Glacier", hex: "#b9c9dd", img: "assets/iphone-18-pro-glacier-front-back.png" },
          { label: "Silver", hex: "#e7e7e7", img: "assets/iphone-18-pro-silver-front-back.png" }
        ]
      },
      {
        id: "iphone-16",
        name: "iPhone 16",
        basePrice: 16999000,
        storages: ["128GB", "256GB", "512GB"],
        colors: [
          { label: "Black", hex: "#0f0f0f", img: "https://pngimg.com/uploads/iphone16/iphone16_PNG3.png" },
          { label: "Pink", hex: "#efb2c1", img: "https://pngimg.com/uploads/iphone16/iphone16_PNG37.png" },
          { label: "Teal", hex: "#689f99", img: "https://pngimg.com/uploads/iphone16/iphone16_PNG39.png" },
          { label: "Ultramarine", hex: "#5a74d6", img: "https://pngimg.com/uploads/iphone16/iphone16_PNG5.png" }
        ]
      }
    ];
  }

  function updateCompareFabUI() {
    const badge = document.getElementById("cmpFabBadge");
    if (badge) badge.textContent = selectedCompareIds.length;

    document.querySelectorAll(".btn-card-compare").forEach((btn) => {
      const pid = btn.dataset.compareId;
      const isSelected = selectedCompareIds.includes(pid);
      btn.classList.toggle("selected", isSelected);
      btn.textContent = isSelected ? "✔ Dipilih untuk Bandingkan" : "+ Bandingkan";
    });
  }

  function renderCompareModal() {
    const body = document.getElementById("compareModalBody");
    if (!body) return;

    const allProducts = getProductList();
    const activeItems = selectedCompareIds.map(
      (id) => allProducts.find((p) => p.id === id) || allProducts[0]
    );

    const canAddThird = selectedCompareIds.length < 3;

    const headerCols = activeItems
      .map((prod, colIdx) => {
        const optionsHtml = allProducts
          .map(
            (opt) =>
              `<option value="${opt.id}" ${opt.id === prod.id ? "selected" : ""}>${opt.name}</option>`
          )
          .join("");

        return `
          <th>
            <div style="display:flex; flex-direction:column; align-items:center; gap:0.65rem;">
              <div style="display:flex; align-items:center; gap:0.35rem; width:100%; justify-content:center;">
                <select class="compare-select" data-col-idx="${colIdx}">${optionsHtml}</select>
                ${
                  activeItems.length > 2
                    ? `<button type="button" class="btn-remove-cmp-col" data-col-idx="${colIdx}" title="Hapus kolom" style="border:none; background:#ffebee; color:#c62828; width:26px; height:26px; border-radius:50%; cursor:pointer; font-weight:700;">&times;</button>`
                    : ""
                }
              </div>
              <img src="${prod.colors[0].img}" alt="${prod.name}" style="height:125px; object-fit:contain; margin:0.25rem 0;">
              <div style="font-size:0.78rem; color:#6e6e73; font-weight:500; max-width:190px;">${compareSpecsDB[prod.id].tagline}</div>
            </div>
          </th>`;
      })
      .join("");

    const buildRow = (label, getterFn) => `
      <tr>
        <td>${label}</td>
        ${activeItems.map((p) => `<td>${getterFn(p)}</td>`).join("")}
      </tr>`;

    body.innerHTML = `
      <div class="asterio-header-bar">
        <div>
          <h3>Bandingkan Model iPhone</h3>
          <p style="font-size:0.82rem; color:#6e6e73; margin-top:0.15rem;">Pilih hingga 3 model iPhone untuk membandingkan spesifikasi & harga.</p>
        </div>
        <div style="display:flex; align-items:center; gap:0.5rem;">
          ${
            canAddThird
              ? `<button type="button" id="btnAddCompareCol" style="background:#fff3e0; color:#f2852e; border:1px solid #ffe0b2; padding:0.45rem 0.9rem; border-radius:999px; font-size:0.8rem; font-weight:700; cursor:pointer;">+ Tambah Model ke-3</button>`
              : ""
          }
          <button class="asterio-close-btn" data-close="compareOverlay">&times;</button>
        </div>
      </div>

      <div class="compare-grid-wrap">
        <table class="compare-table">
          <thead>
            <tr>
              <th style="width:155px;"></th>
              ${headerCols}
            </tr>
          </thead>
          <tbody>
            ${buildRow("Harga Mulai", (p) => p.comingSoon ? `<strong style="color:#6e6e73;">Coming Soon</strong>` : `<strong style="color:#f2852e; font-size:1rem;">${fmtRp(p.basePrice)}</strong>`)}
            ${buildRow("Pilihan Warna", (p) => `
              <div style="display:flex; justify-content:center; gap:6px; margin-bottom:4px;">
                ${p.colors.map((c) => `<span title="${c.label}" style="width:14px; height:14px; border-radius:50%; background:${c.hex}; border:1px solid rgba(0,0,0,0.2); display:inline-block;"></span>`).join("")}
              </div>
              <span style="font-size:0.75rem; color:#6e6e73;">${p.colors.map((c) => c.label).join(", ")}</span>
            `)}
            ${buildRow("Kapasitas", (p) => `<strong>${p.storages.join(" • ")}</strong>`)}
            ${buildRow("Layar", (p) => compareSpecsDB[p.id].display)}
            ${buildRow("Chipset", (p) => `<strong>${compareSpecsDB[p.id].chip}</strong>`)}
            ${buildRow("Sistem Kamera", (p) => compareSpecsDB[p.id].camera)}
            ${buildRow("Daya Baterai", (p) => compareSpecsDB[p.id].battery)}
            ${buildRow("Material Bodi", (p) => compareSpecsDB[p.id].material)}
            ${buildRow("Konektivitas", (p) => compareSpecsDB[p.id].port)}
            ${buildRow("Aksi", (p) => `
              <a href="product-detail.html?id=${p.id}" class="asterio-btn-orange" style="display:inline-block; text-decoration:none; padding:0.55rem 1.1rem; font-size:0.82rem; margin-top:0;">
                ${p.comingSoon ? "Lihat Preview" : "Pilih & Beli &rarr;"}
              </a>
            `)}
          </tbody>
        </table>
      </div>
    `;

    body.querySelectorAll(".compare-select").forEach((sel) => {
      sel.addEventListener("change", (e) => {
        const idx = parseInt(e.target.dataset.colIdx, 10);
        selectedCompareIds[idx] = e.target.value;
        updateCompareFabUI();
        renderCompareModal();
      });
    });

    document.getElementById("btnAddCompareCol")?.addEventListener("click", () => {
      const unused = allProducts.find((p) => !selectedCompareIds.includes(p.id)) || allProducts[2];
      selectedCompareIds.push(unused.id);
      updateCompareFabUI();
      renderCompareModal();
    });

    body.querySelectorAll(".btn-remove-cmp-col").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.colIdx, 10);
        selectedCompareIds.splice(idx, 1);
        updateCompareFabUI();
        renderCompareModal();
      });
    });

    cmpOverlay.classList.add("active");
  }

  fabBtn.addEventListener("click", renderCompareModal);

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".catalog-card").forEach((card) => {
      const link = card.querySelector("a[href*='id=']");
      if (!link) return;
      const match = link.getAttribute("href").match(/id=([a-z0-9-]+)/i);
      if (!match) return;
      const prodId = match[1];

      const cmpBtn = document.createElement("button");
      cmpBtn.type = "button";
      cmpBtn.className = "btn-card-compare";
      cmpBtn.dataset.compareId = prodId;
      cmpBtn.textContent = "+ Bandingkan";

      cmpBtn.addEventListener("click", () => {
        if (selectedCompareIds.includes(prodId)) {
          if (selectedCompareIds.length > 2) {
            selectedCompareIds = selectedCompareIds.filter((id) => id !== prodId);
          } else {
            renderCompareModal();
            return;
          }
        } else {
          if (selectedCompareIds.length >= 3) {
            selectedCompareIds.shift();
          }
          selectedCompareIds.push(prodId);
        }
        updateCompareFabUI();
        renderCompareModal();
      });

      card.appendChild(cmpBtn);
    });

    updateCompareFabUI();
  });
})();