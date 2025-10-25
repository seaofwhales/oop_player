class AudioPlayer {
  constructor(options = {}) {
    this.options = options;
    this.elements = {
      tracksList: document.getElementById(options.tracksListId),
      audio: document.getElementById(options.audioId),
      coverImg: document.getElementById(options.coverId),
      titleEl: document.getElementById(options.titleId),
      artistEl: document.getElementById(options.artistId),
      playBtn: document.getElementById(options.playId),
      pauseBtn: document.getElementById(options.pauseId),
      prevBtn: document.getElementById(options.prevId),
      nextBtn: document.getElementById(options.nextId),
      volumeEl: document.getElementById(options.volumeId),
      progressEl: document.getElementById(options.progressId),
      currentTimeEl: document.getElementById(options.currentTimeId),
      durationEl: document.getElementById(options.durationId),
      toggleReorderBtn: document.getElementById(options.toggleReorderId)
    };

    this.state = {
      currentIndex: -1,
      tracks: [],
      reorderMode: false,
      dragSrcEl: null,
      bound: {}
    };

    this._bindMethods();
    this.init();
  }

  _bindMethods() {
    this.state.bound.handleDragStart = this.handleDragStart.bind(this);
    this.state.bound.handleDragOver = this.handleDragOver.bind(this);
    this.state.bound.handleDrop = this.handleDrop.bind(this);
    this.state.bound.handleDragEnd = this.handleDragEnd.bind(this);
    this.state.bound.onAudioTimeUpdate = this.onAudioTimeUpdate.bind(this);
    this.state.bound.onAudioEnded = this.onAudioEnded.bind(this);
    this.state.bound.onKeyDown = this.onKeyDown.bind(this);
    this.state.bound.onTrackClick = this.onTrackClick.bind(this);
    this.state.bound.onVolumeInput = this.onVolumeInput.bind(this);
    this.state.bound.onProgressInput = this.onProgressInput.bind(this);
  }

  fmtTime(sec) {
    if (isNaN(sec) || !isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  setTracksFromDOM() {
    if (!this.elements.tracksList) return;
    this.state.tracks = Array.from(this.elements.tracksList.querySelectorAll('.track'));
  }

  selectTrack(el, { play = true, save = true } = {}) {
    const idx = this.state.tracks.indexOf(el);
    if (idx === -1) return;
    this.state.currentIndex = idx;
    const data = el.dataset || {};
    const { audio, coverImg, titleEl, artistEl } = this.elements;

    audio.src = data.src || '';
    coverImg && (coverImg.src = data.cover || '');
    titleEl && (titleEl.textContent = data.title || 'Без названия');
    artistEl && (artistEl.textContent = data.artist || '-');

    this.state.tracks.forEach(t => t.classList.remove('active'));
    el.classList.add('active');

    if (save) {
      try { localStorage.setItem(this._lsKey('currentIndex'), String(idx)); } catch (e) {}
    }

    if (play && audio.src) {
      audio.play().catch(() => {});
    }
  }

  playIndex(index) {
    if (!this.state.tracks.length) return;
    if (index < 0 || index >= this.state.tracks.length) return;
    this.selectTrack(this.state.tracks[index]);
  }

  playNext() {
    if (!this.state.tracks.length) return;
    const next = this.state.currentIndex < 0 ? 0 : (this.state.currentIndex + 1) % this.state.tracks.length;
    this.playIndex(next);
  }

  playPrev() {
    if (!this.state.tracks.length) return;
    const prev = this.state.currentIndex < 0 ? 0 : (this.state.currentIndex - 1 + this.state.tracks.length) % this.state.tracks.length;
    this.playIndex(prev);
  }

  refreshTrackIndexes() {
    this.state.tracks.forEach((t, i) => {
      const idxSpan = t.querySelector('.track-index');
      if (idxSpan) idxSpan.textContent = String(i + 1);
    });

    if (this.state.currentIndex >= 0) {
      const activeEl = this.elements.tracksList.querySelector('.track.active');
      this.state.currentIndex = activeEl ? this.state.tracks.indexOf(activeEl) : -1;
    }
  }

  attachDragHandlers() {
    this.state.tracks.forEach(t => {
      t.removeEventListener('dragstart', this.state.bound.handleDragStart);
      t.removeEventListener('dragend', this.state.bound.handleDragEnd);
      t.removeEventListener('dragover', this.state.bound.handleDragOver);
      t.removeEventListener('drop', this.state.bound.handleDrop);

      t.addEventListener('dragstart', this.state.bound.handleDragStart);
      t.addEventListener('dragend', this.state.bound.handleDragEnd);
      t.addEventListener('dragover', this.state.bound.handleDragOver);
      t.addEventListener('drop', this.state.bound.handleDrop);
    });
  }

  handleDragStart(e) {
    this.state.dragSrcEl = e.currentTarget;
    e.currentTarget.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', 'drag'); } catch (err) {}
  }

  handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const target = e.currentTarget;
    if (!this.state.dragSrcEl || target === this.state.dragSrcEl) return;
    const rect = target.getBoundingClientRect();
    const offset = e.clientY - rect.top;
    const mid = rect.height / 2;
    const parent = target.parentNode;
    if (offset > mid) {
      parent.insertBefore(this.state.dragSrcEl, target.nextSibling);
    } else {
      parent.insertBefore(this.state.dragSrcEl, target);
    }
  }

  handleDrop(e) {
    e.preventDefault();
    if (this.state.dragSrcEl) this.state.dragSrcEl.classList.remove('dragging');
    this.state.dragSrcEl = null;
    this.setTracksFromDOM();
    this.refreshTrackIndexes();
    try { localStorage.setItem(this._lsKey('order'), JSON.stringify(this.state.tracks.map(t => t.dataset.id || t.dataset.src))); } catch (err) {}
  }

  handleDragEnd(e) {
    e.currentTarget.classList.remove('dragging');
    this.state.dragSrcEl = null;
    this.setTracksFromDOM();
    this.refreshTrackIndexes();
  }

  onAudioTimeUpdate() {
    const audio = this.elements.audio;
    const progress = this.elements.progressEl;
    if (!audio || !progress) return;
    progress.max = isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    progress.value = isFinite(audio.currentTime) ? audio.currentTime : 0;
    this.elements.currentTimeEl && (this.elements.currentTimeEl.textContent = this.fmtTime(audio.currentTime));
    this.elements.durationEl && (this.elements.durationEl.textContent = this.fmtTime(audio.duration));
  }

  onAudioEnded() {
    this.playNext();
  }

  onKeyDown(e) {
    if (e.code === 'Space') {
      e.preventDefault();
      if (this.elements.audio.paused) this.elements.audio.play(); else this.elements.audio.pause();
    } else if (e.code === 'ArrowRight') {
      this.playNext();
    } else if (e.code === 'ArrowLeft') {
      this.playPrev();
    }
  }

  onTrackClick(e) {
    if (this.state.reorderMode) return;
    const track = e.currentTarget;
    this.selectTrack(track);
  }

  onVolumeInput(e) {
    const audio = this.elements.audio;
    const volume = parseFloat(e.target.value);
    audio.volume = volume;
    try { localStorage.setItem(this._lsKey('volume'), String(audio.volume)); } catch (err) {}
  }

  onProgressInput(e) {
    const audio = this.elements.audio;
    audio.currentTime = parseFloat(e.target.value);
  }

  _lsKey(name) {
    const base = this.elements.tracksList ? this.elements.tracksList.id : 'player';
    return `AudioPlayer.${base}.${name}`;
  }

  restoreState() {
    try {
      const savedVolume = localStorage.getItem(this._lsKey('volume'));
      if (savedVolume !== null && this.elements.volumeEl) {
        this.elements.audio.volume = parseFloat(savedVolume);
        this.elements.volumeEl.value = String(parseFloat(savedVolume));
      }
      const savedIndex = localStorage.getItem(this._lsKey('currentIndex'));
      if (savedIndex !== null) {
        const idx = parseInt(savedIndex, 10);
        if (!Number.isNaN(idx) && this.state.tracks[idx]) {
          this.selectTrack(this.state.tracks[idx], { play: false, save: false });
        }
      }
    } catch (e) {}
  }

  init() {
    if (!this.elements.tracksList || !this.elements.audio) return;

    this.setTracksFromDOM();
    this.attachDragHandlers();
    this.refreshTrackIndexes();

    const { playBtn, pauseBtn, nextBtn, prevBtn, volumeEl, progressEl, audio, toggleReorderBtn } = this.elements;

    playBtn && playBtn.addEventListener('click', this._playClick = () => audio.play());
    pauseBtn && pauseBtn.addEventListener('click', this._pauseClick = () => audio.pause());
    nextBtn && nextBtn.addEventListener('click', this._nextClick = () => this.playNext());
    prevBtn && prevBtn.addEventListener('click', this._prevClick = () => this.playPrev());

    volumeEl && volumeEl.addEventListener('input', this.state.bound.onVolumeInput);
    progressEl && progressEl.addEventListener('input', this.state.bound.onProgressInput);

    audio.addEventListener('timeupdate', this.state.bound.onAudioTimeUpdate);
    audio.addEventListener('ended', this.state.bound.onAudioEnded);
    audio.addEventListener('error', () => {});

    this.state.tracks.forEach(item => {
      item.removeEventListener('click', this.state.bound.onTrackClick);
      item.addEventListener('click', this.state.bound.onTrackClick);
    });

    toggleReorderBtn && toggleReorderBtn.addEventListener('click', () => {
      this.state.reorderMode = !this.state.reorderMode;
      toggleReorderBtn.textContent = this.state.reorderMode ? 'Отключить перемещение' : 'Перемещать треки';
      this.state.tracks.forEach(t => t.draggable = this.state.reorderMode);
    });

    this._observer = new MutationObserver(() => {
      this.setTracksFromDOM();
      this.attachDragHandlers();
      this.refreshTrackIndexes();
    });
    this._observer.observe(this.elements.tracksList, { childList: true });

    document.addEventListener('keydown', this.state.bound.onKeyDown);

    this.restoreState();
  }

  destroy() {
    const { audio, playBtn, pauseBtn, nextBtn, prevBtn, volumeEl, progressEl } = this.elements;
    playBtn && playBtn.removeEventListener('click', this._playClick);
    pauseBtn && pauseBtn.removeEventListener('click', this._pauseClick);
    nextBtn && nextBtn.removeEventListener('click', this._nextClick);
    prevBtn && prevBtn.removeEventListener('click', this._prevClick);
    volumeEl && volumeEl.removeEventListener('input', this.state.bound.onVolumeInput);
    progressEl && progressEl.removeEventListener('input', this.state.bound.onProgressInput);
    audio && audio.removeEventListener('timeupdate', this.state.bound.onAudioTimeUpdate);
    audio && audio.removeEventListener('ended', this.state.bound.onAudioEnded);
    document.removeEventListener('keydown', this.state.bound.onKeyDown);
    this.state.tracks.forEach(t => {
      t.removeEventListener('click', this.state.bound.onTrackClick);
      t.removeEventListener('dragstart', this.state.bound.handleDragStart);
      t.removeEventListener('dragend', this.state.bound.handleDragEnd);
      t.removeEventListener('dragover', this.state.bound.handleDragOver);
      t.removeEventListener('drop', this.state.bound.handleDrop);
    });
    if (this._observer) this._observer.disconnect();
  }
}



let playerCount = 2;
const players = [];

function createAudioPlayerByIndex(i, tracksListId = `tracks${i}`) {
  const player = new AudioPlayer({
    tracksListId,
    audioId: `audio${i}`,
    coverId: `cover${i}`,
    titleId: `title${i}`,
    artistId: `artist${i}`,
    playId: `play${i}`,
    pauseId: `pause${i}`,
    prevId: `prev${i}`,
    nextId: `next${i}`,
    volumeId: `volume${i}`,
    progressId: `progress${i}`,
    currentTimeId: `current-time${i}`,
    durationId: `duration${i}`,
    toggleReorderId: `toggle-reorder-${i}`
  });
  players.push(player);
  window[`player${i}`] = player;
  return player;
}

document.addEventListener('DOMContentLoaded', () => {
  // Инициализация первых двух плееров
  createAudioPlayerByIndex(1, 'tracks1');
  createAudioPlayerByIndex(2, 'tracks2');

  // Кнопка создания нового плеера
  const createBtn = document.getElementById('create-player-btn');
  createBtn && createBtn.addEventListener('click', () => {
    playerCount++;
    const idx = playerCount;
    const container = document.querySelector('.container');

    const playlist = document.createElement('aside');
    playlist.className = 'playlist';
    playlist.id = `playlist${idx}`;
    playlist.innerHTML = `
      <h2>Список треков — Плеер ${idx}</h2>
      <div class="playlist-controls">
        <button id="toggle-reorder-${idx}" class="btn">Перемещать треки</button>
      </div>
      <ul id="tracks${idx}" class="tracks">
        <li class="track" draggable="false" data-src="treks/sample.mp3" data-cover="oblojki/sample.jpg" data-title="Sample Track" data-artist="Unknown">
          <img class="track-thumb" src="oblojki/sample.jpg" alt="cover" />
          <div class="track-meta">
            <div class="track-title">Sample Track</div>
            <div class="track-artist">Unknown</div>
          </div>
        </li>
      </ul>
    `;

    const player = document.createElement('main');
    player.className = 'player';
    player.id = `player${idx}`;
    player.innerHTML = `
      <div class="player-inner">
        <div class="cover-wrap">
          <img id="cover${idx}" src="oblojki/sample.jpg" alt="Обложка" />
        </div>
        <div class="info">
          <div id="title${idx}" class="title">Выберите трек</div>
          <div id="artist${idx}" class="artist">—</div>
          <div class="controls">
            <button id="prev${idx}" class="btn">⟲</button>
            <button id="play${idx}" class="btn">►</button>
            <button id="pause${idx}" class="btn">❚❚</button>
            <button id="next${idx}" class="btn">⟳</button>
          </div>
          <div class="volume-row">
            <label for="volume${idx}">Громкость</label>
            <input id="volume${idx}" type="range" min="0" max="1" step="0.01" value="1" />
          </div>
          <div class="progress-row">
            <span id="current-time${idx}">0:00</span>
            <input id="progress${idx}" type="range" min="0" max="100" value="0" />
            <span id="duration${idx}">0:00</span>
          </div>
        </div>
      </div>
      <audio id="audio${idx}"></audio>
    `;

    container.appendChild(playlist);
    container.appendChild(player);

    
    createAudioPlayerByIndex(idx, `tracks${idx}`);
  });
});
