export const MAX_VOICE_NOTE_SECONDS = 300;
export const MAX_VOICE_UPLOAD_BYTES = 12 * 1024 * 1024;

const PREFERRED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
  for (const mime of PREFERRED_AUDIO_MIME_TYPES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore probe error and test next codec
    }
  }
  return '';
}

export function formatVoiceDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const rounded = Math.floor(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not convert recorded audio to Data URL.'));
      }
    };
    reader.onerror = () =>
      reject(reader.error || new Error('Failed reading recorded audio blob.'));
    reader.readAsDataURL(blob);
  });
}

export function measureAudioDuration(dataUrl: string): Promise<number> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined') {
      resolve(0);
      return;
    }
    const audio = new Audio();
    let settled = false;
    const finish = (secs: number) => {
      if (settled) return;
      settled = true;
      audio.src = '';
      resolve(Number.isFinite(secs) && secs > 0 ? Math.max(1, Math.round(secs)) : 0);
    };
    const timer = window.setTimeout(() => finish(0), 2500);
    audio.addEventListener('loadedmetadata', () => {
      window.clearTimeout(timer);
      finish(audio.duration);
    });
    audio.addEventListener('error', () => {
      window.clearTimeout(timer);
      finish(0);
    });
    audio.src = dataUrl;
  });
}

export function describeMicrophoneError(err: unknown): string {
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name: string }).name);
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'Microphone permission blocked — allow mic access or attach an audio file.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'No microphone detected — attach an audio file (.mp3, .wav, .m4a) instead.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Microphone is in use by another app.';
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Could not start voice recording in this browser.';
}
