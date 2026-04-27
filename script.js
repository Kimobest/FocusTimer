/**
 * FocusTimer - Modern Customizable Timer Application
 * Modular ES6+ architecture with localStorage persistence
 */

// ============================================
// Storage Manager
// ============================================
class StorageManager {
  static STORAGE_KEY = 'focusTimer_v1';

  static getDefaults() {
    return {
      theme: 'dark',
      mode: 'standard',
      sound: 'beep',
      volume: 0.8,
      customSound: null,
      background: 'gradient',
      customBackground: null,
      blurBg: false,
      darkOverlay: true,
      notifications: false,
      standard: { hours: 0, minutes: 5, seconds: 0 },
      pomodoro: { work: 25, short: 5, long: 15 },
      countdown: { name: 'My Event', target: null }
    };
  }

  static load() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return this.getDefaults();
      const parsed = JSON.parse(raw);
      return { ...this.getDefaults(), ...parsed };
    } catch {
      return this.getDefaults();
    }
  }

  static save(data) {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to save settings:', e);
    }
  }

  static update(partial) {
    const current = this.load();
    this.save({ ...current, ...partial });
  }
}

// ============================================
// Audio Manager (Web Audio API)
// ============================================
class AudioManager {
  constructor() {
    this.ctx = null;
    this.gainNode = null;
    this.volume = 0.8;
    this.currentSound = 'beep';
    this.customSoundBuffer = null;
    this.customSoundName = '';
  }

  ensureContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.gainNode = this.ctx.createGain();
      this.gainNode.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.gainNode) {
      this.gainNode.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  async loadCustomSound(file) {
    this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    this.customSoundBuffer = await this.ctx.decodeAudioData(arrayBuffer);
    this.customSoundName = file.name;
    return this.customSoundName;
  }

  play(type = null) {
    this.ensureContext();
    const sound = type || this.currentSound;

    if (sound === 'custom' && this.customSoundBuffer) {
      this.playBuffer(this.customSoundBuffer);
      return;
    }

    switch (sound) {
      case 'beep': this.playBeep(); break;
      case 'chime': this.playChime(); break;
      case 'bell': this.playBell(); break;
      default: this.playBeep();
    }
  }

  playBuffer(buffer) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gn = this.ctx.createGain();
    gn.gain.value = this.volume;
    src.connect(gn);
    gn.connect(this.ctx.destination);
    src.start();
  }

  playBeep() {
    const osc = this.ctx.createOscillator();
    const gn = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, this.ctx.currentTime + 0.3);
    gn.gain.setValueAtTime(this.volume * 0.3, this.ctx.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);
    osc.connect(gn);
    gn.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.3);

    // Second beep
    setTimeout(() => {
      const osc2 = this.ctx.createOscillator();
      const gn2 = this.ctx.createGain();
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(880, this.ctx.currentTime);
      gn2.gain.setValueAtTime(this.volume * 0.3, this.ctx.currentTime);
      gn2.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);
      osc2.connect(gn2);
      gn2.connect(this.ctx.destination);
      osc2.start();
      osc2.stop(this.ctx.currentTime + 0.3);
    }, 350);
  }

  playChime() {
    const freqs = [523.25, 659.25, 783.99, 1046.50];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gn = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gn.gain.setValueAtTime(0, this.ctx.currentTime + i * 0.15);
      gn.gain.linearRampToValueAtTime(this.volume * 0.4, this.ctx.currentTime + i * 0.15 + 0.05);
      gn.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + i * 0.15 + 1.2);
      osc.connect(gn);
      gn.connect(this.ctx.destination);
      osc.start(this.ctx.currentTime + i * 0.15);
      osc.stop(this.ctx.currentTime + i * 0.15 + 1.5);
    });
  }

  playBell() {
    const osc = this.ctx.createOscillator();
    const gn = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 520;
    gn.gain.setValueAtTime(this.volume * 0.5, this.ctx.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 2.5);
    osc.connect(gn);
    gn.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 2.5);

    // Harmonics
    [780, 1040].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(this.volume * 0.15, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 2);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start();
      o.stop(this.ctx.currentTime + 2);
    });
  }
}

// ============================================
// Notification Manager
// ============================================
class NotificationManager {
  static async requestPermission() {
    if (!('Notification' in window)) return false;
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  }

  static send(title, body = '') {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      new Notification(title, {
        body,
        icon: 'https://cdn-icons-png.flaticon.com/512/3176/3176218.png',
        silent: false
      });
    }
  }
}

// ============================================
// Standard Timer
// ============================================
class StandardTimer {
  constructor(audioManager, onComplete) {
    this.audio = audioManager;
    this.onComplete = onComplete;
    this.totalSeconds = 0;
    this.remaining = 0;
    this.interval = null;
    this.isRunning = false;

    this.els = {
      display: document.getElementById('standardDisplay'),
      progress: document.getElementById('standardProgress'),
      hours: document.getElementById('stdHours'),
      minutes: document.getElementById('stdMinutes'),
      seconds: document.getElementById('stdSeconds'),
      start: document.getElementById('stdStart'),
      pause: document.getElementById('stdPause'),
      reset: document.getElementById('stdReset')
    };

    this.circumference = 2 * Math.PI * 54;
    this.els.progress.style.strokeDasharray = `${this.circumference} ${this.circumference}`;

    this.bindEvents();
  }

  bindEvents() {
    this.els.start.addEventListener('click', () => this.start());
    this.els.pause.addEventListener('click', () => this.pause());
    this.els.reset.addEventListener('click', () => this.reset());

    [this.els.hours, this.els.minutes, this.els.seconds].forEach(el => {
      el.addEventListener('change', () => {
        if (!this.isRunning) this.updateDisplayFromInputs();
      });
      el.addEventListener('input', () => {
        if (!this.isRunning) this.updateDisplayFromInputs();
      });
    });
  }

  updateDisplayFromInputs() {
    const h = parseInt(this.els.hours.value) || 0;
    const m = parseInt(this.els.minutes.value) || 0;
    const s = parseInt(this.els.seconds.value) || 0;
    this.remaining = h * 3600 + m * 60 + s;
    this.totalSeconds = this.remaining;
    this.updateDisplay();
    this.updateProgress();
  }

  start() {
    if (this.remaining <= 0) this.updateDisplayFromInputs();
    if (this.remaining <= 0) return;

    this.isRunning = true;
    this.els.start.disabled = true;
    this.els.pause.disabled = false;
    [this.els.hours, this.els.minutes, this.els.seconds].forEach(el => el.disabled = true);

    this.interval = setInterval(() => this.tick(), 1000);
  }

  tick() {
    this.remaining--;
    this.updateDisplay();
    this.updateProgress();

    if (this.remaining <= 0) {
      this.complete();
    }
  }

  pause() {
    this.isRunning = false;
    clearInterval(this.interval);
    this.els.start.disabled = false;
    this.els.pause.disabled = true;
  }

  reset() {
    this.pause();
    [this.els.hours, this.els.minutes, this.els.seconds].forEach(el => el.disabled = false);
    this.updateDisplayFromInputs();
  }

  complete() {
    this.pause();
    [this.els.hours, this.els.minutes, this.els.seconds].forEach(el => el.disabled = false);
    this.els.start.disabled = false;
    this.audio.play();
    this.onComplete?.('Standard Timer finished!');
  }

  updateDisplay() {
    const h = Math.floor(this.remaining / 3600);
    const m = Math.floor((this.remaining % 3600) / 60);
    const s = this.remaining % 60;
    this.els.display.textContent =
      `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  updateProgress() {
    const pct = this.totalSeconds > 0 ? this.remaining / this.totalSeconds : 0;
    const offset = this.circumference - pct * this.circumference;
    this.els.progress.style.strokeDashoffset = offset;
  }

  loadSettings(settings) {
    this.els.hours.value = settings.hours ?? 0;
    this.els.minutes.value = settings.minutes ?? 5;
    this.els.seconds.value = settings.seconds ?? 0;
    this.updateDisplayFromInputs();
  }
}

// ============================================
// Pomodoro Timer
// ============================================
class PomodoroTimer {
  constructor(audioManager, onComplete) {
    this.audio = audioManager;
    this.onComplete = onComplete;
    this.workTime = 25;
    this.shortBreak = 5;
    this.longBreak = 15;
    this.sessionCount = 0;
    this.maxSessions = 4;
    this.currentPhase = 'work'; // work, short, long
    this.remaining = 0;
    this.totalForPhase = 0;
    this.interval = null;
    this.isRunning = false;

    this.els = {
      display: document.getElementById('pomodoroDisplay'),
      progress: document.getElementById('pomodoroProgress'),
      status: document.getElementById('pomodoroStatus'),
      dots: document.querySelectorAll('#sessionDots .dot'),
      work: document.getElementById('pomoWork'),
      short: document.getElementById('pomoShort'),
      long: document.getElementById('pomoLong'),
      start: document.getElementById('pomoStart'),
      pause: document.getElementById('pomoPause'),
      reset: document.getElementById('pomoReset')
    };

    this.circumference = 2 * Math.PI * 54;
    this.els.progress.style.strokeDasharray = `${this.circumference} ${this.circumference}`;

    this.bindEvents();
    this.reset();
  }

  bindEvents() {
    this.els.start.addEventListener('click', () => this.start());
    this.els.pause.addEventListener('click', () => this.pause());
    this.els.reset.addEventListener('click', () => this.reset());

    [this.els.work, this.els.short, this.els.long].forEach(el => {
      el.addEventListener('change', () => {
        if (!this.isRunning) this.applyConfig();
      });
    });
  }

  applyConfig() {
    this.workTime = parseInt(this.els.work.value) || 25;
    this.shortBreak = parseInt(this.els.short.value) || 5;
    this.longBreak = parseInt(this.els.long.value) || 15;
    if (!this.isRunning) {
      this.currentPhase = 'work';
      this.setPhase('work');
    }
  }

  setPhase(phase) {
    this.currentPhase = phase;
    const mins = phase === 'work' ? this.workTime : (phase === 'short' ? this.shortBreak : this.longBreak);
    this.remaining = mins * 60;
    this.totalForPhase = this.remaining;
    this.updateDisplay();
    this.updateProgress();
    this.updateStatus();
  }

  updateStatus() {
    const labels = {
      work: 'Focus Time',
      short: 'Short Break',
      long: 'Long Break'
    };
    this.els.status.textContent = labels[this.currentPhase];

    this.els.dots.forEach((dot, i) => {
      dot.className = 'dot';
      if (i < this.sessionCount) dot.classList.add('completed');
      if (this.currentPhase === 'work' && i === this.sessionCount) dot.classList.add('active');
    });
  }

  start() {
    if (this.remaining <= 0) this.setPhase(this.currentPhase);
    this.isRunning = true;
    this.els.start.disabled = true;
    this.els.pause.disabled = false;
    [this.els.work, this.els.short, this.els.long].forEach(el => el.disabled = true);
    this.interval = setInterval(() => this.tick(), 1000);
  }

  tick() {
    this.remaining--;
    this.updateDisplay();
    this.updateProgress();

    if (this.remaining <= 0) {
      this.phaseComplete();
    }
  }

  phaseComplete() {
    this.pause();
    this.audio.play();

    if (this.currentPhase === 'work') {
      this.sessionCount++;
      if (this.sessionCount >= this.maxSessions) {
        this.setPhase('long');
        this.onComplete?.('All 4 work sessions complete! Enjoy your long break.');
        setTimeout(() => this.start(), 1500);
        return;
      }
      this.setPhase('short');
      this.onComplete?.(`Work session ${this.sessionCount} complete! Take a short break.`);
      setTimeout(() => this.start(), 1500);
    } else if (this.currentPhase === 'short') {
      this.setPhase('work');
      this.onComplete?.('Break over! Time to focus.');
      setTimeout(() => this.start(), 1500);
    } else if (this.currentPhase === 'long') {
      this.onComplete?.('Long break complete! Starting new cycle.');
      this.sessionCount = 0;
      this.setPhase('work');
      setTimeout(() => this.start(), 1500);
    }
  }

  pause() {
    this.isRunning = false;
    clearInterval(this.interval);
    this.els.start.disabled = false;
    this.els.pause.disabled = true;
  }

  reset() {
    this.pause();
    this.sessionCount = 0;
    this.currentPhase = 'work';
    [this.els.work, this.els.short, this.els.long].forEach(el => el.disabled = false);
    this.applyConfig();
    this.updateStatus();
  }

  updateDisplay() {
    const m = Math.floor(this.remaining / 60);
    const s = this.remaining % 60;
    this.els.display.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  updateProgress() {
    const pct = this.totalForPhase > 0 ? this.remaining / this.totalForPhase : 0;
    const offset = this.circumference - pct * this.circumference;
    this.els.progress.style.strokeDashoffset = offset;
  }

  loadSettings(settings) {
    this.els.work.value = settings.work ?? 25;
    this.els.short.value = settings.short ?? 5;
    this.els.long.value = settings.long ?? 15;
    this.applyConfig();
  }
}

// ============================================
// Countdown Timer
// ============================================
class CountdownTimer {
  constructor(audioManager, onComplete) {
    this.audio = audioManager;
    this.onComplete = onComplete;
    this.targetDate = null;
    this.interval = null;
    this.isRunning = false;

    this.els = {
      name: document.getElementById('cdName'),
      target: document.getElementById('cdTarget'),
      days: document.getElementById('cdDays'),
      hours: document.getElementById('cdHours'),
      minutes: document.getElementById('cdMinutes'),
      seconds: document.getElementById('cdSeconds'),
      message: document.getElementById('countdownMessage'),
      start: document.getElementById('cdStart'),
      pause: document.getElementById('cdPause'),
      reset: document.getElementById('cdReset')
    };

    this.bindEvents();
  }

  bindEvents() {
    this.els.start.addEventListener('click', () => this.start());
    this.els.pause.addEventListener('click', () => this.pause());
    this.els.reset.addEventListener('click', () => this.reset());
  }

  start() {
    const val = this.els.target.value;
    if (!val) {
      this.els.message.textContent = 'Please select a target date and time.';
      return;
    }
    this.targetDate = new Date(val);
    if (this.targetDate <= new Date()) {
      this.els.message.textContent = 'Target time must be in the future.';
      return;
    }

    this.isRunning = true;
    this.els.start.disabled = true;
    this.els.pause.disabled = false;
    this.els.message.textContent = '';
    this.tick();
    this.interval = setInterval(() => this.tick(), 1000);
  }

  tick() {
    const now = new Date();
    const diff = this.targetDate - now;

    if (diff <= 0) {
      this.complete();
      return;
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    this.els.days.textContent = String(days).padStart(2, '0');
    this.els.hours.textContent = String(hours).padStart(2, '0');
    this.els.minutes.textContent = String(minutes).padStart(2, '0');
    this.els.seconds.textContent = String(seconds).padStart(2, '0');
  }

  pause() {
    this.isRunning = false;
    clearInterval(this.interval);
    this.els.start.disabled = false;
    this.els.pause.disabled = true;
  }

  reset() {
    this.pause();
    this.targetDate = null;
    this.els.days.textContent = '00';
    this.els.hours.textContent = '00';
    this.els.minutes.textContent = '00';
    this.els.seconds.textContent = '00';
    this.els.message.textContent = '';
  }

  complete() {
    this.pause();
    this.els.days.textContent = '00';
    this.els.hours.textContent = '00';
    this.els.minutes.textContent = '00';
    this.els.seconds.textContent = '00';
    const name = this.els.name.value || 'Your event';
    this.els.message.textContent = `${name} is here!`;
    this.audio.play();
    this.onComplete?.(`Countdown finished: ${name}!`);
  }

  loadSettings(settings) {
    this.els.name.value = settings.name ?? 'My Event';
    if (settings.target) {
      // Format for datetime-local: YYYY-MM-DDTHH:MM
      const d = new Date(settings.target);
      const pad = n => String(n).padStart(2, '0');
      this.els.target.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
  }
}

// ============================================
// UI Manager
// ============================================
class UIManager {
  constructor(app) {
    this.app = app;
    this.currentMode = 'standard';

    this.els = {
      themeToggle: document.getElementById('themeToggle'),
      settingsToggle: document.getElementById('settingsToggle'),
      closeSettings: document.getElementById('closeSettings'),
      settingsPanel: document.getElementById('settingsPanel'),
      settingsBackdrop: document.getElementById('settingsBackdrop'),
      bgLayer: document.getElementById('bgLayer'),
      overlayLayer: document.getElementById('overlayLayer'),
      soundSelect: document.getElementById('soundSelect'),
      customSoundWrap: document.getElementById('customSoundWrap'),
      soundUpload: document.getElementById('soundUpload'),
      soundDropZone: document.getElementById('soundDropZone'),
      soundFileName: document.getElementById('soundFileName'),
      volumeSlider: document.getElementById('volumeSlider'),
      volumeValue: document.getElementById('volumeValue'),
      previewSound: document.getElementById('previewSound'),
      blurToggle: document.getElementById('blurToggle'),
      overlayToggle: document.getElementById('overlayToggle'),
      notifToggle: document.getElementById('notifToggle'),
      bgOptions: document.querySelectorAll('.bg-option'),
      customBgWrap: document.getElementById('customBgWrap'),
      bgUpload: document.getElementById('bgUpload'),
      bgDropZone: document.getElementById('bgDropZone'),
      bgFileName: document.getElementById('bgFileName'),
      modeTabs: document.querySelectorAll('.mode-tab'),
      sections: document.querySelectorAll('.timer-section')
    };

    this.bindEvents();
    this.applyTheme(StorageManager.load().theme);
  }

  bindEvents() {
    // Theme
    this.els.themeToggle.addEventListener('click', () => this.toggleTheme());

    // Settings panel
    this.els.settingsToggle.addEventListener('click', () => this.openSettings());
    this.els.closeSettings.addEventListener('click', () => this.closeSettings());
    this.els.settingsBackdrop.addEventListener('click', () => this.closeSettings());

    // Mode tabs
    this.els.modeTabs.forEach(tab => {
      tab.addEventListener('click', () => this.switchMode(tab.dataset.mode));
    });

    // Sound
    this.els.soundSelect.addEventListener('change', e => {
      const val = e.target.value;
      this.app.audio.currentSound = val;
      this.els.customSoundWrap.style.display = val === 'custom' ? 'flex' : 'none';
      StorageManager.update({ sound: val });
    });

    this.els.volumeSlider.addEventListener('input', e => {
      const val = parseInt(e.target.value) / 100;
      this.els.volumeValue.textContent = `${e.target.value}%`;
      this.app.audio.setVolume(val);
      StorageManager.update({ volume: val });
    });

    this.els.previewSound.addEventListener('click', () => {
      this.app.audio.play();
    });

    // Sound upload (drag & drop + click)
    this.setupDropZone(this.els.soundDropZone, this.els.soundUpload, file => {
      if (!file.type.startsWith('audio/')) return;
      this.app.audio.loadCustomSound(file).then(name => {
        this.els.soundFileName.textContent = name;
        StorageManager.update({ customSound: name });
      });
    });

    // Background
    this.els.bgOptions.forEach(opt => {
      opt.addEventListener('click', () => this.setBackground(opt.dataset.bg));
    });

    this.setupDropZone(this.els.bgDropZone, this.els.bgUpload, file => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = e => {
        this.app.customBackgroundData = e.target.result;
        this.setBackground('custom');
        this.els.bgFileName.textContent = file.name;
        StorageManager.update({ customBackground: e.target.result });
      };
      reader.readAsDataURL(file);
    });

    // Toggles
    this.els.blurToggle.addEventListener('change', e => {
      this.els.bgLayer.classList.toggle('blur', e.target.checked);
      StorageManager.update({ blurBg: e.target.checked });
    });

    this.els.overlayToggle.addEventListener('change', e => {
      this.els.overlayLayer.style.background = e.target.checked
        ? (document.documentElement.getAttribute('data-theme') === 'light' ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.35)')
        : 'transparent';
      StorageManager.update({ darkOverlay: e.target.checked });
    });

    this.els.notifToggle.addEventListener('change', async e => {
      if (e.target.checked) {
        const granted = await NotificationManager.requestPermission();
        e.target.checked = granted;
      }
      StorageManager.update({ notifications: e.target.checked });
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.app.toggleCurrentTimer();
      }
      if (e.code === 'Escape') {
        this.app.resetCurrentTimer();
      }
    });
  }

  setupDropZone(zone, input, handler) {
    zone.addEventListener('dragover', e => {
      e.preventDefault();
      zone.classList.add('drag-over');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file) handler(file);
    });
    input.addEventListener('change', e => {
      const file = e.target.files[0];
      if (file) handler(file);
    });
  }

  switchMode(mode) {
    this.currentMode = mode;
    this.els.modeTabs.forEach(t => t.classList.toggle('active', t.dataset.mode === mode));
    this.els.sections.forEach(s => s.classList.toggle('active', s.id === `${mode}Section`));
    StorageManager.update({ mode });
  }

  toggleTheme() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const newTheme = isDark ? 'light' : 'dark';
    this.applyTheme(newTheme);
    StorageManager.update({ theme: newTheme });
  }

  applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const moon = this.els.themeToggle.querySelector('.moon');
    const sun = this.els.themeToggle.querySelector('.sun');
    if (moon) moon.style.display = theme === 'dark' ? 'block' : 'none';
    if (sun) sun.style.display = theme === 'dark' ? 'none' : 'block';
  }

  openSettings() {
    this.els.settingsPanel.classList.add('open');
    this.els.settingsBackdrop.classList.add('open');
  }

  closeSettings() {
    this.els.settingsPanel.classList.remove('open');
    this.els.settingsBackdrop.classList.remove('open');
  }

  setBackground(type) {
    this.els.bgOptions.forEach(opt => opt.classList.toggle('active', opt.dataset.bg === type));
    this.els.customBgWrap.style.display = type === 'custom' ? 'flex' : 'none';

    const presets = {
      gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      nature: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
      abstract: 'linear-gradient(135deg, #fc466b 0%, #3f5efb 100%)'
    };

    if (type === 'custom' && this.app.customBackgroundData) {
      this.els.bgLayer.style.backgroundImage = `url(${this.app.customBackgroundData})`;
      this.els.bgLayer.style.background = '';
    } else {
      this.els.bgLayer.style.backgroundImage = '';
      this.els.bgLayer.style.background = presets[type] || presets.gradient;
    }

    StorageManager.update({ background: type });
  }

  loadSettings(settings) {
    this.switchMode(settings.mode || 'standard');
    this.applyTheme(settings.theme || 'dark');

    this.els.soundSelect.value = settings.sound || 'beep';
    this.app.audio.currentSound = settings.sound || 'beep';
    this.els.customSoundWrap.style.display = settings.sound === 'custom' ? 'flex' : 'none';

    const vol = Math.round((settings.volume ?? 0.8) * 100);
    this.els.volumeSlider.value = vol;
    this.els.volumeValue.textContent = `${vol}%`;
    this.app.audio.setVolume(settings.volume ?? 0.8);

    this.els.blurToggle.checked = settings.blurBg || false;
    this.els.bgLayer.classList.toggle('blur', settings.blurBg);

    this.els.overlayToggle.checked = settings.darkOverlay !== false;
    this.els.overlayLayer.style.background = settings.darkOverlay !== false
      ? (settings.theme === 'light' ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.35)')
      : 'transparent';

    this.els.notifToggle.checked = settings.notifications || false;

    this.setBackground(settings.background || 'gradient');
  }
}

// ============================================
// Main Application
// ============================================
class FocusTimerApp {
  constructor() {
    this.audio = new AudioManager();
    this.customBackgroundData = null;

    this.ui = new UIManager(this);
    this.standard = new StandardTimer(this.audio, msg => this.onTimerComplete(msg));
    this.pomodoro = new PomodoroTimer(this.audio, msg => this.onTimerComplete(msg));
    this.countdown = new CountdownTimer(this.audio, msg => this.onTimerComplete(msg));

    this.init();
  }

  async init() {
    const settings = StorageManager.load();

    // Restore custom background if saved
    if (settings.customBackground) {
      this.customBackgroundData = settings.customBackground;
    }

    this.ui.loadSettings(settings);
    this.standard.loadSettings(settings.standard);
    this.pomodoro.loadSettings(settings.pomodoro);
    this.countdown.loadSettings(settings.countdown);

    // Restore custom sound name only (can't restore actual audio data from localStorage)
    if (settings.customSound) {
      document.getElementById('soundFileName').textContent = settings.customSound;
    }

    console.log('FocusTimer initialized successfully');
  }

  onTimerComplete(message) {
    const settings = StorageManager.load();
    if (settings.notifications) {
      NotificationManager.send('FocusTimer', message);
    }
  }

  toggleCurrentTimer() {
    switch (this.ui.currentMode) {
      case 'standard':
        this.standard.isRunning ? this.standard.pause() : this.standard.start();
        break;
      case 'pomodoro':
        this.pomodoro.isRunning ? this.pomodoro.pause() : this.pomodoro.start();
        break;
      case 'countdown':
        this.countdown.isRunning ? this.countdown.pause() : this.countdown.start();
        break;
    }
  }

  resetCurrentTimer() {
    switch (this.ui.currentMode) {
      case 'standard': this.standard.reset(); break;
      case 'pomodoro': this.pomodoro.reset(); break;
      case 'countdown': this.countdown.reset(); break;
    }
  }
}

// ============================================
// Bootstrap
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  window.focusTimerApp = new FocusTimerApp();
});

