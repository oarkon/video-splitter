import { FFmpeg } from '/vendor/ffmpeg/index.js';

const els = {
  engineStatus: document.getElementById('engineStatus'),
  engineStatusText: document.getElementById('engineStatusText'),
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  pickFileBtn: document.getElementById('pickFileBtn'),
  workspace: document.getElementById('workspace'),
  fileName: document.getElementById('fileName'),
  fileSizeChip: document.getElementById('fileSizeChip'),
  fileDurationChip: document.getElementById('fileDurationChip'),
  fileResolutionChip: document.getElementById('fileResolutionChip'),
  changeFileBtn: document.getElementById('changeFileBtn'),
  videoPreview: document.getElementById('videoPreview'),
  currentTimeLabel: document.getElementById('currentTimeLabel'),
  splitAtCurrentBtn: document.getElementById('splitAtCurrentBtn'),
  splitHalfBtn: document.getElementById('splitHalfBtn'),
  barPart1: document.getElementById('barPart1'),
  barPart2: document.getElementById('barPart2'),
  splitSlider: document.getElementById('splitSlider'),
  splitTimeInput: document.getElementById('splitTimeInput'),
  splitPercentLabel: document.getElementById('splitPercentLabel'),
  part1Range: document.getElementById('part1Range'),
  part2Range: document.getElementById('part2Range'),
  part1Stats: document.getElementById('part1Stats'),
  part2Stats: document.getElementById('part2Stats'),
  splitBtn: document.getElementById('splitBtn'),
  progressPanel: document.getElementById('progressPanel'),
  progressStepText: document.getElementById('progressStepText'),
  progressPercentText: document.getElementById('progressPercentText'),
  progressFill: document.getElementById('progressFill'),
  errorBanner: document.getElementById('errorBanner'),
  logOutput: document.getElementById('logOutput'),
  resultsCard: document.getElementById('resultsCard'),
  resultsTimingNote: document.getElementById('resultsTimingNote'),
  downloadBothBtn: document.getElementById('downloadBothBtn'),
  result1Video: document.getElementById('result1Video'),
  result2Video: document.getElementById('result2Video'),
  result1Meta: document.getElementById('result1Meta'),
  result2Meta: document.getElementById('result2Meta'),
  result1Name: document.getElementById('result1Name'),
  result2Name: document.getElementById('result2Name'),
  download1Btn: document.getElementById('download1Btn'),
  download2Btn: document.getElementById('download2Btn'),
};

const state = {
  file: null,
  previewUrl: null,
  duration: 0,
  splitTime: 0,
  isSplitting: false,
  ffmpeg: null,
  ffmpegLoaded: false,
  currentPartIndex: 0,
  currentPartDuration: 0,
  resultUrls: [],
  logs: [],
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function formatTime(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '00:00.0';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const secStr = secs.toFixed(1).padStart(4, '0');
  const minStr = String(mins).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${minStr}:${secStr}`;
  }
  return `${minStr}:${secStr}`;
}

function parseTimeInput(raw) {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }
  const parts = trimmed.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return null;
}

function clampSplitTime(value) {
  if (state.duration <= 0) return 0;
  const margin = Math.min(0.5, state.duration * 0.1);
  return Math.min(state.duration - margin, Math.max(margin, value));
}

function appendLog(line) {
  state.logs.push(line);
  if (state.logs.length > 200) {
    state.logs.shift();
  }
  els.logOutput.textContent = state.logs.join('\n');
  els.logOutput.scrollTop = els.logOutput.scrollHeight;
}

function setEngineStatus(status, text) {
  els.engineStatus.dataset.state = status;
  els.engineStatusText.textContent = text;
}

function showError(msg) {
  els.errorBanner.textContent = msg;
  els.errorBanner.classList.remove('hidden');
}

function clearError() {
  els.errorBanner.textContent = '';
  els.errorBanner.classList.add('hidden');
}

function revokeResultUrls() {
  for (const url of state.resultUrls) {
    URL.revokeObjectURL(url);
  }
  state.resultUrls = [];
  els.result1Video.removeAttribute('src');
  els.result2Video.removeAttribute('src');
}

function updateSplitUI({ syncInput = true } = {}) {
  if (!state.duration) return;
  const t = clampSplitTime(state.splitTime);
  state.splitTime = t;

  const pct = (t / state.duration) * 100;
  els.barPart1.style.width = `${pct}%`;
  els.barPart2.style.width = `${100 - pct}%`;
  els.splitSlider.value = t.toFixed(1);
  els.splitPercentLabel.textContent = `%${Math.round(pct)}`;

  if (syncInput) {
    els.splitTimeInput.value = formatTime(t);
  }

  const dur1 = t;
  const dur2 = state.duration - t;
  const est1 = state.file ? state.file.size * (dur1 / state.duration) : 0;
  const est2 = state.file ? state.file.size - est1 : 0;

  els.part1Range.textContent = `${formatTime(0)} → ${formatTime(t)}`;
  els.part2Range.textContent = `${formatTime(t)} → ${formatTime(state.duration)}`;
  els.part1Stats.textContent = `Süre: ${formatTime(dur1)} · Tahmini: ${formatBytes(est1)}`;
  els.part2Stats.textContent = `Süre: ${formatTime(dur2)} · Tahmini: ${formatBytes(est2)}`;
}

function setSplitTime(seconds, { seekVideo = false, syncInput = true } = {}) {
  state.splitTime = clampSplitTime(seconds);
  updateSplitUI({ syncInput });
  if (seekVideo && Number.isFinite(state.splitTime)) {
    els.videoPreview.currentTime = state.splitTime;
  }
}

function loadVideoFile(file) {
  if (!file) return;
  clearError();
  revokeResultUrls();
  els.resultsCard.classList.add('hidden');
  els.progressPanel.classList.add('hidden');

  if (state.previewUrl) {
    URL.revokeObjectURL(state.previewUrl);
  }

  state.file = file;
  state.duration = 0;
  state.previewUrl = URL.createObjectURL(file);

  els.fileName.textContent = file.name;
  els.fileSizeChip.textContent = formatBytes(file.size);
  els.fileDurationChip.textContent = 'Yükleniyor...';
  els.fileResolutionChip.textContent = '—';
  els.splitBtn.disabled = true;

  els.dropZone.classList.add('hidden');
  els.workspace.classList.remove('hidden');
  els.videoPreview.src = state.previewUrl;
}

async function ensureFFmpegLoaded() {
  if (state.ffmpegLoaded && state.ffmpeg) {
    return state.ffmpeg;
  }

  const ffmpeg = new FFmpeg();
  ffmpeg.on('log', ({ message }) => {
    if (message) appendLog(message);
  });

  ffmpeg.on('progress', ({ progress, time }) => {
    if (!state.isSplitting) return;
    let partRatio = 0;
    if (Number.isFinite(time) && time > 0 && state.currentPartDuration > 0) {
      partRatio = Math.min(1, time / 1_000_000 / state.currentPartDuration);
    } else if (Number.isFinite(progress) && progress >= 0) {
      partRatio = Math.min(1, progress);
    }

    const overall =
      state.currentPartIndex === 1
        ? 10 + partRatio * 45
        : 55 + partRatio * 45;
    setProgress(overall, `${state.currentPartIndex}. parça işleniyor...`);
  });

  setEngineStatus('loading', 'FFmpeg WASM motoru yükleniyor...');
  setProgress(5, 'FFmpeg motoru hazırlanıyor...');

  const origin = window.location.origin;
  await ffmpeg.load({
    coreURL: `${origin}/vendor/core/ffmpeg-core.js`,
    wasmURL: `${origin}/vendor/core/ffmpeg-core.wasm`,
  });

  state.ffmpeg = ffmpeg;
  state.ffmpegLoaded = true;
  setEngineStatus('ready', 'FFmpeg motoru hazır');
  return ffmpeg;
}

function setProgress(percent, text) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  els.progressPanel.classList.remove('hidden');
  els.progressStepText.textContent = text;
  els.progressPercentText.textContent = `${clamped}%`;
  els.progressFill.style.width = `${clamped}%`;
}

async function safeDelete(ffmpeg, filePath) {
  try {
    await ffmpeg.deleteFile(filePath);
  } catch {
    // ignore cleanup failures
  }
}

async function runSplit() {
  if (!state.file || !state.duration || state.isSplitting) return;

  clearError();
  revokeResultUrls();
  els.resultsCard.classList.add('hidden');
  state.logs = [];
  els.logOutput.textContent = '';

  const splitMode = document.querySelector('input[name="splitMode"]:checked')?.value || 'copy';
  const splitSec = clampSplitTime(state.splitTime);
  const splitStr = splitSec.toFixed(3);
  const dur1 = splitSec;
  const dur2 = Math.max(0.1, state.duration - splitSec);

  const dotIdx = state.file.name.lastIndexOf('.');
  const baseName = dotIdx > 0 ? state.file.name.slice(0, dotIdx) : state.file.name;
  const outName1 = `${baseName}_parca1.mp4`;
  const outName2 = `${baseName}_parca2.mp4`;
  const tempOut1 = 'out_part1.mp4';
  const tempOut2 = 'out_part2.mp4';
  const mountDir = '/input_mount';

  state.isSplitting = true;
  els.splitBtn.disabled = true;
  els.changeFileBtn.disabled = true;

  const startedAt = performance.now();
  let ffmpeg = null;
  let mounted = false;
  let fallbackInput = '';

  try {
    ffmpeg = await ensureFFmpegLoaded();
    await safeDelete(ffmpeg, tempOut1);
    await safeDelete(ffmpeg, tempOut2);

    try {
      await ffmpeg.createDir(mountDir);
    } catch {
      // directory already exists
    }

    let inputPath = '';
    try {
      mounted = await ffmpeg.mount('WORKERFS', { files: [state.file] }, mountDir);
      if (mounted) {
        inputPath = `${mountDir}/${state.file.name}`;
      }
    } catch {
      mounted = false;
    }

    if (!mounted) {
      setProgress(8, 'Video belleğe alınıyor...');
      fallbackInput = 'input_fallback.mp4';
      const bytes = new Uint8Array(await state.file.arrayBuffer());
      await ffmpeg.writeFile(fallbackInput, bytes);
      inputPath = fallbackInput;
    }

    const commonMap = ['-map', '0:v?', '-map', '0:a?'];
    const codecArgs =
      splitMode === 'reencode'
        ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-c:a', 'aac', '-b:a', '192k']
        : ['-c', 'copy', '-avoid_negative_ts', 'make_zero'];

    // Part 1
    state.currentPartIndex = 1;
    state.currentPartDuration = dur1;
    setProgress(12, '1. parça oluşturuluyor...');
    const code1 = await ffmpeg.exec([
      '-i',
      inputPath,
      '-t',
      splitStr,
      ...commonMap,
      ...codecArgs,
      '-movflags',
      '+faststart',
      tempOut1,
    ]);
    if (code1 !== 0) {
      throw new Error(`1. parça kesilirken FFmpeg hata kodu döndürdü (${code1}).`);
    }

    // Part 2
    state.currentPartIndex = 2;
    state.currentPartDuration = dur2;
    setProgress(56, '2. parça oluşturuluyor...');
    const code2 = await ffmpeg.exec([
      '-ss',
      splitStr,
      '-i',
      inputPath,
      ...commonMap,
      ...codecArgs,
      '-movflags',
      '+faststart',
      tempOut2,
    ]);
    if (code2 !== 0) {
      throw new Error(`2. parça kesilirken FFmpeg hata kodu döndürdü (${code2}).`);
    }

    setProgress(98, 'Çıktı dosyaları hazırlanıyor...');
    const data1 = await ffmpeg.readFile(tempOut1);
    const data2 = await ffmpeg.readFile(tempOut2);

    const blob1 = new Blob([data1], { type: 'video/mp4' });
    const blob2 = new Blob([data2], { type: 'video/mp4' });
    const url1 = URL.createObjectURL(blob1);
    const url2 = URL.createObjectURL(blob2);
    state.resultUrls.push(url1, url2);

    const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(1);
    els.resultsTimingNote.textContent = `${elapsedSec} saniyede tamamlandı (${splitMode === 'copy' ? 'Kayıpsız hızlı kesim' : 'Tam kare hassasiyeti'}).`;

    els.result1Video.src = url1;
    els.result2Video.src = url2;
    els.result1Name.textContent = outName1;
    els.result2Name.textContent = outName2;
    els.result1Meta.textContent = `${formatTime(dur1)} · ${formatBytes(blob1.size)}`;
    els.result2Meta.textContent = `${formatTime(dur2)} · ${formatBytes(blob2.size)}`;

    const syncActualDuration = (videoEl, metaEl, blobSize, expectedDur, otherVideoEl, otherExpectedDur) => {
      videoEl.addEventListener(
        'loadedmetadata',
        () => {
          if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
            metaEl.textContent = `${formatTime(videoEl.duration)} · ${formatBytes(blobSize)}`;
          }
          if (
            splitMode === 'copy' &&
            Number.isFinite(otherVideoEl.duration) &&
            otherVideoEl.duration > 0 &&
            (Math.abs(videoEl.duration - expectedDur) > 1.2 ||
              Math.abs(otherVideoEl.duration - otherExpectedDur) > 1.2)
          ) {
            els.resultsTimingNote.textContent = `${elapsedSec} saniyede tamamlandı. Kayıpsız mod en yakın ana kareye (keyframe) hizalandı; tam saniye kesimi için "Tam Kare Hassasiyeti" modunu kullanabilirsiniz.`;
          }
        },
        { once: true }
      );
    };

    syncActualDuration(els.result1Video, els.result1Meta, blob1.size, dur1, els.result2Video, dur2);
    syncActualDuration(els.result2Video, els.result2Meta, blob2.size, dur2, els.result1Video, dur1);

    els.download1Btn.href = url1;
    els.download1Btn.download = outName1;
    els.download2Btn.href = url2;
    els.download2Btn.download = outName2;

    setProgress(100, 'Tamamlandı!');
    els.resultsCard.classList.remove('hidden');
    els.resultsCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    console.error(err);
    showError(
      err?.message ||
        'Video bölünürken beklenmeyen bir hata oluştu. Teknik işlem kaydını kontrol edin.'
    );
    els.logsDetails.open = true;
  } finally {
    if (ffmpeg) {
      if (mounted) {
        try {
          await ffmpeg.unmount(mountDir);
        } catch {
          // ignore
        }
      }
      if (fallbackInput) await safeDelete(ffmpeg, fallbackInput);
      await safeDelete(ffmpeg, tempOut1);
      await safeDelete(ffmpeg, tempOut2);
    }
    state.isSplitting = false;
    els.splitBtn.disabled = false;
    els.changeFileBtn.disabled = false;
  }
}

// Drag & Drop + File Picker
els.pickFileBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  els.fileInput.click();
});

els.dropZone.addEventListener('click', () => els.fileInput.click());
els.dropZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    els.fileInput.click();
  }
});

els.fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) loadVideoFile(file);
});

els.dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  els.dropZone.classList.add('dragover');
});

els.dropZone.addEventListener('dragleave', () => {
  els.dropZone.classList.remove('dragover');
});

els.dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  els.dropZone.classList.remove('dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) loadVideoFile(file);
});

els.changeFileBtn.addEventListener('click', () => {
  if (state.isSplitting) return;
  els.fileInput.value = '';
  els.fileInput.click();
});

// Video Metadata & Playback Sync
els.videoPreview.addEventListener('loadedmetadata', () => {
  const dur = els.videoPreview.duration;
  if (!Number.isFinite(dur) || dur <= 0.2) {
    showError('Video süresi okunamadı veya video çok kısa.');
    return;
  }
  state.duration = dur;
  els.fileDurationChip.textContent = formatTime(dur);
  if (els.videoPreview.videoWidth && els.videoPreview.videoHeight) {
    els.fileResolutionChip.textContent = `${els.videoPreview.videoWidth}×${els.videoPreview.videoHeight}`;
  }
  els.splitSlider.min = '0';
  els.splitSlider.max = dur.toFixed(1);
  els.splitSlider.step = dur > 30 ? '0.5' : '0.1';
  els.splitBtn.disabled = false;
  setSplitTime(dur / 2, { seekVideo: false, syncInput: true });
});

els.videoPreview.addEventListener('error', () => {
  showError('Bu video tarayıcı tarafından önizlenemedi. Yine de farklı bir MP4 dosyası deneyebilirsiniz.');
});

els.videoPreview.addEventListener('timeupdate', () => {
  els.currentTimeLabel.textContent = formatTime(els.videoPreview.currentTime);
});

document.querySelectorAll('[data-seek]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const delta = Number(btn.dataset.seek);
    if (!Number.isFinite(delta) || !state.duration) return;
    els.videoPreview.currentTime = Math.max(0, Math.min(state.duration, els.videoPreview.currentTime + delta));
  });
});

els.splitAtCurrentBtn.addEventListener('click', () => {
  setSplitTime(els.videoPreview.currentTime, { seekVideo: false, syncInput: true });
});

els.splitHalfBtn.addEventListener('click', () => {
  setSplitTime(state.duration / 2, { seekVideo: true, syncInput: true });
});

els.splitSlider.addEventListener('input', () => {
  setSplitTime(Number(els.splitSlider.value), { seekVideo: false, syncInput: true });
});

els.splitSlider.addEventListener('change', () => {
  setSplitTime(Number(els.splitSlider.value), { seekVideo: true, syncInput: true });
});

els.splitTimeInput.addEventListener('change', () => {
  const parsed = parseTimeInput(els.splitTimeInput.value);
  if (parsed === null) {
    updateSplitUI({ syncInput: true });
    return;
  }
  setSplitTime(parsed, { seekVideo: true, syncInput: true });
});

els.splitBtn.addEventListener('click', runSplit);

els.downloadBothBtn.addEventListener('click', () => {
  els.download1Btn.click();
  setTimeout(() => els.download2Btn.click(), 350);
});
