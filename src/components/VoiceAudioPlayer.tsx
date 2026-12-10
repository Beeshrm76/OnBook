import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, X } from 'lucide-react';
import type { VoiceMemoData } from '../types/models';
import { formatVoiceDuration } from '../utils/voiceAudio';

interface VoiceAudioPlayerProps {
  memo: VoiceMemoData;
  compact?: boolean;
  onRemove?: () => void;
}

const SPEED_OPTIONS = [1, 1.5, 2] as const;

export const VoiceAudioPlayer: React.FC<VoiceAudioPlayerProps> = ({
  memo,
  compact = false,
  onRemove,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(memo.durationSec || 1);
  const [speedIdx, setSpeedIdx] = useState(0);

  useEffect(() => {
    setPlaying(false);
    setCurrentSec(0);
    setDurationSec(memo.durationSec || 1);
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
      el.playbackRate = SPEED_OPTIONS[speedIdx];
    }
  }, [memo.dataUrl, memo.durationSec]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEED_OPTIONS[speedIdx];
    }
  }, [speedIdx]);

  useEffect(() => {
    return () => {
      const el = audioRef.current;
      if (el) {
        el.pause();
      }
    };
  }, []);

  const togglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    try {
      el.playbackRate = SPEED_OPTIONS[speedIdx];
      await el.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const val = Number(e.target.value);
    setCurrentSec(val);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
  };

  const maxSec = Math.max(durationSec, memo.durationSec || 1, 1);

  return (
    <div
      className={`voice-player ${compact ? 'compact' : ''}`}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <audio
        ref={audioRef}
        src={memo.dataUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDurationSec(d);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentSec(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentSec(0);
        }}
      />

      <button
        type="button"
        className="voice-play-btn"
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        title={playing ? 'Pause voice note' : 'Play voice note'}
        onClick={togglePlay}
      >
        {playing ? <Pause size={12} /> : <Play size={12} style={{ marginLeft: 1 }} />}
      </button>

      <input
        type="range"
        className="voice-scrub-range"
        min={0}
        max={maxSec}
        step={0.1}
        value={Math.min(currentSec, maxSec)}
        aria-label="Voice note playback progress"
        onChange={handleSeek}
      />

      <span className="voice-time-label">
        {formatVoiceDuration(playing || currentSec > 0 ? currentSec : maxSec)}
      </span>

      <button
        type="button"
        className="voice-speed-btn"
        title="Playback speed"
        onClick={(e) => {
          e.stopPropagation();
          setSpeedIdx((prev) => (prev + 1) % SPEED_OPTIONS.length);
        }}
      >
        {SPEED_OPTIONS[speedIdx]}x
      </button>

      {onRemove && (
        <button
          type="button"
          className="note-mini-btn"
          title="Remove audio clip from note"
          aria-label="Remove voice recording"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          <X size={12} />
        </button>
      )}
    </div>
  );
};
