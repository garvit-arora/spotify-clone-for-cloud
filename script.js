const apiBase = window.location.hostname === "127.0.0.1" ? "http://localhost:3000" : "";
const fallbackPreview = "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3";

const defaultSongs = [
  {
    id: "demo-1",
    title: "Demo Preview",
    artist: "SoundHelix",
    genre: "music",
    symbol: "♪",
    colors: ["#1ed760", "#14833b"],
    description: "Upload your own tracks from an admin account.",
    url: fallbackPreview
  }
];

const audio = document.getElementById("audio");
const quickGrid = document.getElementById("quickGrid");
const moodCards = document.getElementById("moodCards");
const jumpCards = document.getElementById("jumpCards");
const miniList = document.getElementById("miniList");
const queueList = document.getElementById("queueList");
const searchInput = document.getElementById("searchInput");

const playBtn = document.getElementById("playBtn");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const progress = document.getElementById("progress");
const volume = document.getElementById("volume");
const currentTimeEl = document.getElementById("currentTime");
const durationEl = document.getElementById("duration");

const footerTitle = document.getElementById("footerTitle");
const footerArtist = document.getElementById("footerArtist");
const footerThumb = document.getElementById("footerThumb");
const sideTitle = document.getElementById("sideTitle");
const sideArtist = document.getElementById("sideArtist");
const panelPlaylist = document.getElementById("panelPlaylist");
const aboutText = document.getElementById("aboutText");
const bigArt = document.getElementById("bigArt");

const authScreen = document.getElementById("authScreen");
const authForm = document.getElementById("authForm");
const authTitle = document.getElementById("authTitle");
const authHint = document.getElementById("authHint");
const authSubmit = document.getElementById("authSubmit");
const authMessage = document.getElementById("authMessage");
const switchAuth = document.getElementById("switchAuth");
const nameField = document.getElementById("nameField");
const roleField = document.getElementById("roleField");
const adminCodeField = document.getElementById("adminCodeField");
const userBadge = document.getElementById("userBadge");
const logoutBtn = document.getElementById("logoutBtn");
const adminToggle = document.getElementById("adminToggle");
const adminPanel = document.getElementById("adminPanel");
const cancelAdmin = document.getElementById("cancelAdmin");
const songForm = document.getElementById("songForm");

let songs = [];
let activeTrackIndex = 0;
let isPlaying = false;
let activeFilter = "all";
let authMode = "login";
let token = localStorage.getItem("spotifyToken") || "";
let currentUser = JSON.parse(localStorage.getItem("spotifyUser") || "null");

function api(path, options = {}) {
  return fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  }).then(async (response) => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Request failed.");
    return data;
  });
}

function setGradientVars(element, colors) {
  element.style.setProperty("--a", colors[0]);
  element.style.setProperty("--b", colors[1]);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#039;"
  })[char]);
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function getActiveTrack() {
  return songs[activeTrackIndex] || defaultSongs[0];
}

function getFilteredSongs() {
  const query = searchInput.value.trim().toLowerCase();

  return songs.filter((song) => {
    const matchesFilter = activeFilter === "all" || song.genre === activeFilter;
    const matchesQuery =
      song.title.toLowerCase().includes(query) ||
      song.artist.toLowerCase().includes(query) ||
      song.description.toLowerCase().includes(query);

    return matchesFilter && matchesQuery;
  });
}

function renderMiniList(list) {
  miniList.innerHTML = list.map((song) => `
    <button class="mini-cover ${song.id === getActiveTrack().id ? "active" : ""}" data-song="${song.id}">
      <span class="mini-art" style="--a:${song.colors[0]}; --b:${song.colors[1]}">${escapeHtml(song.symbol)}</span>
      <span>
        <h4>${escapeHtml(song.title)}</h4>
        <p>${escapeHtml(song.artist)} &bull; ${escapeHtml(song.genre)}</p>
      </span>
    </button>
  `).join("");
}

function renderQuickGrid(list) {
  quickGrid.innerHTML = list.slice(0, 6).map((song) => `
    <button class="quick-card" data-song="${song.id}">
      <span class="cover" style="--a:${song.colors[0]}; --b:${song.colors[1]}">${escapeHtml(song.symbol)}</span>
      <h3>${escapeHtml(song.title)}</h3>
      <span class="quick-play">&#9654;</span>
    </button>
  `).join("");
}

function renderCards(container, list) {
  container.innerHTML = list.map((song) => `
    <article class="card" data-song="${song.id}">
      <div class="card-art" style="--a:${song.colors[0]}; --b:${song.colors[1]}">${escapeHtml(song.symbol)}</div>
      <h3>${escapeHtml(song.title)}</h3>
      <p>${escapeHtml(song.description)}</p>
      ${currentUser?.role === "admin" && !String(song.id).startsWith("demo-") ? `<button class="delete-song" data-delete="${song.id}" aria-label="Delete ${escapeHtml(song.title)}">Delete</button>` : ""}
      <button class="card-play" aria-label="Play ${escapeHtml(song.title)}">&#9654;</button>
    </article>
  `).join("");
}

function renderQueue() {
  queueList.innerHTML = `
    <div class="queue-list">
      ${songs.map((song, index) => `
        <button class="queue-item ${index === activeTrackIndex ? "active" : ""}" data-track="${index}">
          <span class="queue-thumb" style="--a:${song.colors[0]}; --b:${song.colors[1]}">${escapeHtml(song.symbol)}</span>
          <span>
            <h4>${escapeHtml(song.title)}</h4>
            <p>${escapeHtml(song.artist)}</p>
          </span>
          <span>${index + 1}</span>
        </button>
      `).join("")}
    </div>
  `;
}

function renderAll() {
  const list = getFilteredSongs();

  renderQuickGrid(list);
  renderCards(moodCards, list.slice(0, 5));
  renderCards(jumpCards, [...list].reverse());
  renderMiniList(list);
  renderQueue();
  bindPlayableElements();
}

function loadTrack(trackIndex = 0, autoplay = true) {
  activeTrackIndex = trackIndex;

  const song = getActiveTrack();
  const source = song.url || fallbackPreview;

  audio.src = source;
  audio.volume = Number(volume.value);

  footerTitle.textContent = song.title;
  footerArtist.textContent = song.artist;
  footerThumb.textContent = song.symbol;
  setGradientVars(footerThumb, song.colors);

  sideTitle.textContent = song.title;
  sideArtist.textContent = song.artist;
  panelPlaylist.textContent = song.genre;
  aboutText.textContent = song.description;

  bigArt.innerHTML = `<span>${escapeHtml(song.symbol)}</span>`;
  setGradientVars(bigArt, song.colors);
  bigArt.style.background = `
    radial-gradient(circle at 30% 24%, rgba(255, 255, 255, 0.28), transparent 20%),
    linear-gradient(135deg, ${song.colors[0]}, ${song.colors[1]})
  `;

  renderQueue();
  renderMiniList(getFilteredSongs());

  if (autoplay) {
    audio.play()
      .then(() => {
        isPlaying = true;
        updatePlayButton();
      })
      .catch(() => {
        isPlaying = false;
        updatePlayButton();
      });
  }
}

function playSongById(id) {
  const index = songs.findIndex((song) => String(song.id) === String(id));
  if (index !== -1) loadTrack(index, true);
}

function bindPlayableElements() {
  document.querySelectorAll("[data-song]").forEach((element) => {
    element.addEventListener("click", (event) => {
      if (event.target.closest("[data-delete]")) return;
      playSongById(element.dataset.song);
    });
  });

  document.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", async (event) => {
      event.stopPropagation();
      await deleteSong(button.dataset.delete);
    });
  });
}

function updatePlayButton() {
  playBtn.textContent = isPlaying ? "\u2161" : "\u25B6";
}

function nextTrack() {
  const next = (activeTrackIndex + 1) % songs.length;
  loadTrack(next, true);
}

function prevTrack() {
  const prev = (activeTrackIndex - 1 + songs.length) % songs.length;
  loadTrack(prev, true);
}

function updateAuthUi() {
  const loggedIn = Boolean(token && currentUser);
  authScreen.classList.toggle("hidden", loggedIn);
  userBadge.textContent = loggedIn ? `${currentUser.name} (${currentUser.role})` : "Guest";
  adminToggle.classList.toggle("hidden", currentUser?.role !== "admin");
  adminPanel.classList.add("hidden");
}

function setAuthMode(mode) {
  authMode = mode;
  const isRegister = mode === "register";
  authTitle.textContent = isRegister ? "Register" : "Login";
  authHint.textContent = isRegister ? "Choose user to listen or admin to manage songs." : "Sign in to listen to songs.";
  authSubmit.textContent = isRegister ? "Register" : "Login";
  switchAuth.textContent = isRegister ? "Back to login" : "Create an account";
  nameField.classList.toggle("hidden", !isRegister);
  roleField.classList.toggle("hidden", !isRegister);
  adminCodeField.classList.add("hidden");
  nameField.required = isRegister;
  adminCodeField.required = false;
  authMessage.textContent = "";
}

function syncAdminCodeField() {
  const selectedRole = authForm.querySelector("input[name='role']:checked")?.value;
  const showAdminCode = authMode === "register" && selectedRole === "admin";
  adminCodeField.classList.toggle("hidden", !showAdminCode);
  adminCodeField.required = showAdminCode;
}

async function loadSongs() {
  if (!token) {
    songs = defaultSongs;
    renderAll();
    loadTrack(0, false);
    return;
  }

  const data = await api("/api/songs");
  songs = data.songs.length ? data.songs : defaultSongs;
  activeTrackIndex = Math.min(activeTrackIndex, songs.length - 1);
  renderAll();
  loadTrack(activeTrackIndex, false);
}

async function deleteSong(id) {
  if (!confirm("Delete this song?")) return;
  await api(`/api/songs/${id}`, { method: "DELETE" });
  await loadSongs();
}

playBtn.addEventListener("click", () => {
  if (!audio.src) {
    loadTrack(activeTrackIndex, true);
    return;
  }

  if (audio.paused) {
    audio.play();
    isPlaying = true;
  } else {
    audio.pause();
    isPlaying = false;
  }

  updatePlayButton();
});

nextBtn.addEventListener("click", nextTrack);
prevBtn.addEventListener("click", prevTrack);

audio.addEventListener("timeupdate", () => {
  const percent = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
  progress.value = percent;
  progress.style.setProperty("--value", `${percent}%`);
  currentTimeEl.textContent = formatTime(audio.currentTime);
  durationEl.textContent = formatTime(audio.duration);
});

audio.addEventListener("ended", nextTrack);

progress.addEventListener("input", () => {
  const seekTime = (Number(progress.value) / 100) * (audio.duration || 0);
  audio.currentTime = seekTime;
  progress.style.setProperty("--value", `${progress.value}%`);
});

volume.addEventListener("input", () => {
  audio.volume = Number(volume.value);
  volume.style.setProperty("--value", `${Number(volume.value) * 100}%`);
});

document.querySelectorAll(".chip, .pill").forEach((filterButton) => {
  filterButton.addEventListener("click", () => {
    document.querySelectorAll(".chip, .pill").forEach((button) => {
      button.classList.toggle("active", button.dataset.filter === filterButton.dataset.filter);
    });
    activeFilter = filterButton.dataset.filter;
    renderAll();
  });
});

searchInput.addEventListener("input", renderAll);

queueList.addEventListener("click", (event) => {
  const item = event.target.closest("[data-track]");
  if (!item) return;
  loadTrack(Number(item.dataset.track), true);
});

document.getElementById("closePanel").addEventListener("click", () => {
  document.querySelector(".now-panel").classList.toggle("hidden");
  document.querySelector(".app-shell").classList.toggle("panel-collapsed");
});

switchAuth.addEventListener("click", () => {
  setAuthMode(authMode === "login" ? "register" : "login");
  syncAdminCodeField();
});

authForm.querySelectorAll("input[name='role']").forEach((roleInput) => {
  roleInput.addEventListener("change", syncAdminCodeField);
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authMessage.textContent = "";

  const formData = new FormData(authForm);
  const payload = Object.fromEntries(formData.entries());

  try {
    const data = await api(`/api/auth/${authMode}`, {
      method: "POST",
      body: JSON.stringify(payload)
    });

    token = data.token;
    currentUser = data.user;
    localStorage.setItem("spotifyToken", token);
    localStorage.setItem("spotifyUser", JSON.stringify(currentUser));
    authForm.reset();
    setAuthMode("login");
    updateAuthUi();
    await loadSongs();
  } catch (error) {
    authMessage.textContent = error.message;
  }
});

logoutBtn.addEventListener("click", () => {
  token = "";
  currentUser = null;
  localStorage.removeItem("spotifyToken");
  localStorage.removeItem("spotifyUser");
  audio.pause();
  isPlaying = false;
  updatePlayButton();
  updateAuthUi();
});

adminToggle.addEventListener("click", () => {
  adminPanel.classList.toggle("hidden");
});

cancelAdmin.addEventListener("click", () => {
  adminPanel.classList.add("hidden");
});

songForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(songForm);
  await api("/api/songs", {
    method: "POST",
    body: formData
  });
  songForm.reset();
  adminPanel.classList.add("hidden");
  await loadSongs();
});

volume.style.setProperty("--value", "85%");
updateAuthUi();
setAuthMode("login");
loadSongs().catch((error) => {
  authMessage.textContent = error.message;
  songs = defaultSongs;
  renderAll();
  loadTrack(0, false);
});
