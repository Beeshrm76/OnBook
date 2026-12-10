import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceMemoData, VoiceRecordingControls } from '../types/models';
import {
  blobToDataUrl,
  describeMicrophoneError,
  MAX_VOICE_NOTE_SECONDS,
  pickSupportedAudioMimeType,
} from '../utils/voiceAudio';

interface MinimalSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface MinimalSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: MinimalSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => MinimalSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface UseVoiceRecorderOptions {
  onSaveVoiceMemo: (noteId: string, memo: VoiceMemoData) => void | Promise<void>;
  onAppendTranscript?: (noteId: string, text: string) => void;
  onNotify: (msg: string) => void;
}

export function useVoiceRecorder({
  onSaveVoiceMemo,
  onAppendTranscript,
  onNotify,
}: UseVoiceRecorderOptions): VoiceRecordingControls {
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [level, setLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorNoteId, setErrorNoteId] = useState<string | null>(null);
  const [transcribeEnabled, setTranscribeEnabled] = useState<boolean>(
    () => Boolean(getSpeechRecognitionCtor())
  );

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  const callbacksRef = useRef({
    onSaveVoiceMemo,
    onAppendTranscript,
    onNotify,
  });
  callbacksRef.current = { onSaveVoiceMemo, onAppendTranscript, onNotify };

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const targetNoteIdRef = useRef<string | null>(null);
  const startTimeRef = useRef<number>(0);
  const cancelledRef = useRef<boolean>(false);
  const tickTimerRef = useRef<number | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recognitionRef = useRef<MinimalSpeechRecognition | null>(null);
  const transcribeEnabledRef = useRef<boolean>(transcribeEnabled);
  transcribeEnabledRef.current = transcribeEnabled;

  const stopSpeechRecognition = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore already-stopped recognition
      }
    }
  }, []);

  const cleanupMedia = useCallback(() => {
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    stopSpeechRecognition();
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore close errors
      }
      audioCtxRef.current = null;
    }
    setLevel(0);
  }, [stopSpeechRecognition]);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') {
      cleanupMedia();
      setActiveNoteId(null);
      return;
    }
    cancelledRef.current = false;
    try {
      rec.stop();
    } catch {
      cleanupMedia();
      setActiveNoteId(null);
    }
  }, [cleanupMedia]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Handled cleanly in cleanup below
      }
    } else {
      cleanupMedia();
    }
    recorderRef.current = null;
    chunksRef.current = [];
    targetNoteIdRef.current = null;
    setActiveNoteId(null);
    setElapsedSec(0);
  }, [cleanupMedia]);

  const startSpeechRecognition = useCallback((noteId: string) => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !transcribeEnabledRef.current) return;
    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = navigator.language || 'en-US';
      recognition.onresult = (event) => {
        if (!targetNoteIdRef.current || targetNoteIdRef.current !== noteId) return;
        let appended = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          if (item?.isFinal && item[0]?.transcript) {
            appended += `${item[0].transcript.trim()} `;
          }
        }
        const cleaned = appended.trim();
        if (cleaned) {
          callbacksRef.current.onAppendTranscript?.(noteId, cleaned);
        }
      };
      recognition.onerror = () => {
        // Offline/file:// SpeechRecognition can fail harmlessly; keep audio recording active
        stopSpeechRecognition();
      };
      recognition.onend = () => {
        if (
          recorderRef.current?.state === 'recording' &&
          transcribeEnabledRef.current &&
          targetNoteIdRef.current === noteId &&
          recognitionRef.current === recognition
        ) {
          try {
            recognition.start();
          } catch {
            stopSpeechRecognition();
          }
        }
      };
      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      stopSpeechRecognition();
    }
  }, [stopSpeechRecognition]);

  const startRecording = useCallback(
    async (noteId: string) => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        stopRecording();
      }
      setErrorMsg(null);
      setErrorNoteId(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        const msg =
          'Voice recording requires microphone API support — you can upload an audio file instead.';
        setErrorMsg(msg);
        setErrorNoteId(noteId);
        callbacksRef.current.onNotify(msg);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        const preferredMime = pickSupportedAudioMimeType();
        let recorder: MediaRecorder;
        try {
          recorder = preferredMime
            ? new MediaRecorder(stream, {
                mimeType: preferredMime,
                audioBitsPerSecond: 32000,
              })
            : new MediaRecorder(stream);
        } catch {
          recorder = new MediaRecorder(stream);
        }

        recorderRef.current = recorder;
        chunksRef.current = [];
        targetNoteIdRef.current = noteId;
        cancelledRef.current = false;
        startTimeRef.current = Date.now();
        setElapsedSec(0);
        setActiveNoteId(noteId);

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };

        recorder.onerror = () => {
          const msg = 'Recording interrupted unexpectedly.';
          setErrorMsg(msg);
          setErrorNoteId(noteId);
          cleanupMedia();
          setActiveNoteId(null);
          callbacksRef.current.onNotify(msg);
        };

        recorder.onstop = async () => {
          const wasCancelled = cancelledRef.current;
          const recordedNoteId = targetNoteIdRef.current;
          const recordedChunks = chunksRef.current;
          const elapsedMs = Date.now() - startTimeRef.current;
          const actualMime =
            recorder.mimeType || preferredMime || recordedChunks[0]?.type || 'audio/webm';

          cleanupMedia();
          recorderRef.current = null;
          chunksRef.current = [];
          targetNoteIdRef.current = null;
          setActiveNoteId(null);
          setElapsedSec(0);

          if (wasCancelled || !recordedNoteId || recordedChunks.length === 0) {
            return;
          }

          try {
            const blob = new Blob(recordedChunks, { type: actualMime });
            if (blob.size === 0) return;
            const dataUrl = await blobToDataUrl(blob);
            const durationSec = Math.max(1, Math.round(elapsedMs / 1000));
            await callbacksRef.current.onSaveVoiceMemo(recordedNoteId, {
              dataUrl,
              mimeType: actualMime,
              durationSec,
              recordedAt: Date.now(),
            });
          } catch (saveErr) {
            const msg =
              saveErr instanceof Error
                ? saveErr.message
                : 'Failed to save voice recording.';
            setErrorMsg(msg);
            setErrorNoteId(recordedNoteId);
            callbacksRef.current.onNotify(msg);
          }
        };

        // Live audio level meter (best-effort; skipped cleanly if AudioContext unavailable)
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            audioCtxRef.current = ctx;
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 128;
            src.connect(analyser);
            const buf = new Uint8Array(analyser.fftSize);
            let lastSampleAt = 0;

            const sampleLevel = (ts: number) => {
              if (recorderRef.current?.state !== 'recording') return;
              if (ts - lastSampleAt >= 85) {
                lastSampleAt = ts;
                analyser.getByteTimeDomainData(buf);
                let sumSq = 0;
                for (let i = 0; i < buf.length; i++) {
                  const norm = (buf[i] - 128) / 128;
                  sumSq += norm * norm;
                }
                const rms = Math.sqrt(sumSq / buf.length);
                setLevel(Math.min(1, rms * 3.2));
              }
              levelRafRef.current = window.requestAnimationFrame(sampleLevel);
            };
            levelRafRef.current = window.requestAnimationFrame(sampleLevel);
          }
        } catch {
          // Ignore AudioContext visualizer errors
        }

        recorder.start(250);
        startSpeechRecognition(noteId);

        tickTimerRef.current = window.setInterval(() => {
          const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
          setElapsedSec(secs);
          if (secs >= MAX_VOICE_NOTE_SECONDS) {
            callbacksRef.current.onNotify(
              'Reached 5-minute voice note limit — saving clip'
            );
            stopRecording();
          }
        }, 250);
      } catch (err) {
        cleanupMedia();
        setActiveNoteId(null);
        const msg = describeMicrophoneError(err);
        setErrorMsg(msg);
        setErrorNoteId(noteId);
        callbacksRef.current.onNotify(msg);
      }
    },
    [cleanupMedia, startSpeechRecognition, stopRecording]
  );

  const toggleTranscribe = useCallback(() => {
    setTranscribeEnabled((prev) => {
      const next = !prev;
      transcribeEnabledRef.current = next;
      if (!next) {
        stopSpeechRecognition();
      } else if (
        recorderRef.current?.state === 'recording' &&
        targetNoteIdRef.current
      ) {
        startSpeechRecognition(targetNoteIdRef.current);
      }
      return next;
    });
  }, [startSpeechRecognition, stopSpeechRecognition]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore unmount stop error
        }
      }
      cleanupMedia();
    };
  }, [cleanupMedia]);

  return {
    activeNoteId,
    elapsedSec,
    level,
    errorMsg,
    errorNoteId,
    speechSupported,
    transcribeEnabled,
    onToggleTranscribe: toggleTranscribe,
    onStartRecording: startRecording,
    onStopRecording: stopRecording,
    onCancelRecording: cancelRecording,
  };
}
