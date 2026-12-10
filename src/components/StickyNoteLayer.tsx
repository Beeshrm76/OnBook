import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FilePlus2,
  GripHorizontal,
  Mic,
  Square,
  StickyNote as StickyNoteIcon,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  StickyNote,
  StickyNoteColor,
  VoiceRecordingControls,
} from '../types/models';
import {
  blobToDataUrl,
  formatVoiceDuration,
  MAX_VOICE_UPLOAD_BYTES,
  measureAudioDuration,
} from '../utils/voiceAudio';
import { VoiceAudioPlayer } from './VoiceAudioPlayer';

const NOTE_COLORS: { id: StickyNoteColor; label: string; dot: string }[] = [
  { id: 'butter', label: 'Butter', dot: '#E8CC68' },
  { id: 'sage', label: 'Sage', dot: '#8CC490' },
  { id: 'peach', label: 'Peach', dot: '#E8A587' },
  { id: 'sky', label: 'Sky', dot: '#8BBCE5' },
  { id: 'lilac', label: 'Lilac', dot: '#B6A2E5' },
];

interface StickyNoteLayerProps {
  notes: StickyNote[];
  containerRef: React.RefObject<HTMLDivElement | null>;
  activeNoteId?: string | null;
  voiceRecording?: VoiceRecordingControls;
  onUpdateNote: (note: StickyNote) => void;
  onDeleteNote: (noteId: string) => void;
  onSendToSummary: (text: string, pageNumber: number) => void;
}

export const StickyNoteLayer: React.FC<StickyNoteLayerProps> = ({
  notes,
  containerRef,
  activeNoteId,
  voiceRecording,
  onUpdateNote,
  onDeleteNote,
  onSendToSummary,
}) => {
  return (
    <div className="sticky-notes-layer">
      {notes.map((note) => (
        <StickyNoteItem
          key={note.id}
          note={note}
          containerRef={containerRef}
          isHighlighted={activeNoteId === note.id}
          voiceRecording={voiceRecording}
          onUpdateNote={onUpdateNote}
          onDeleteNote={onDeleteNote}
          onSendToSummary={onSendToSummary}
        />
      ))}
    </div>
  );
};

interface StickyNoteItemProps {
  note: StickyNote;
  containerRef: React.RefObject<HTMLDivElement | null>;
  isHighlighted: boolean;
  voiceRecording?: VoiceRecordingControls;
  onUpdateNote: (note: StickyNote) => void;
  onDeleteNote: (noteId: string) => void;
  onSendToSummary: (text: string, pageNumber: number) => void;
}

const StickyNoteItem: React.FC<StickyNoteItemProps> = ({
  note,
  containerRef,
  isHighlighted,
  voiceRecording,
  onUpdateNote,
  onDeleteNote,
  onSendToSummary,
}) => {
  const [dragging, setDragging] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const isRecordingThisNote = voiceRecording?.activeNoteId === note.id;
  const isRecordingOtherNote = Boolean(
    voiceRecording?.activeNoteId && voiceRecording.activeNoteId !== note.id
  );
  const recorderErrorForNote =
    voiceRecording?.errorNoteId === note.id ? voiceRecording.errorMsg : null;

  useEffect(() => {
    if (
      isHighlighted &&
      !note.collapsed &&
      !note.content &&
      !isRecordingThisNote &&
      !note.voiceMemo
    ) {
      textareaRef.current?.focus();
    }
  }, [
    isHighlighted,
    note.collapsed,
    note.content,
    note.voiceMemo,
    isRecordingThisNote,
  ]);
  const dragOrigin = useRef<{
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const posX = dragPos ? dragPos.x : note.x;
  const posY = dragPos ? dragPos.y : note.y;

  const clampPosition = (nextX: number, nextY: number, isCollapsed: boolean) => {
    const el = containerRef.current;
    const width = el?.clientWidth || 720;
    const height = el?.clientHeight || 900;
    const cardW = isCollapsed ? 170 : 248;
    const cardH = isCollapsed ? 38 : note.voiceMemo || isRecordingThisNote ? 228 : 190;
    const maxX = Math.max(0.05, 1 - cardW / width);
    const maxY = Math.max(0.05, 1 - cardH / height);
    return {
      x: Math.min(Math.max(0.015, nextX), maxX),
      y: Math.min(Math.max(0.015, nextY), maxY),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input')) return;
    e.preventDefault();
    e.stopPropagation();

    const el = containerRef.current;
    if (!el) return;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
    dragOrigin.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: note.x,
      startY: note.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragging || !dragOrigin.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragOrigin.current.startClientX) / Math.max(rect.width, 1);
    const dy = (e.clientY - dragOrigin.current.startClientY) / Math.max(rect.height, 1);
    const clamped = clampPosition(
      dragOrigin.current.startX + dx,
      dragOrigin.current.startY + dy,
      note.collapsed
    );
    setDragPos(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragging) return;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
    setDragging(false);
    if (dragPos) {
      onUpdateNote({
        ...note,
        x: dragPos.x,
        y: dragPos.y,
        updatedAt: Date.now(),
      });
    }
    setDragPos(null);
    dragOrigin.current = null;
  };

  const handleAudioFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    if (file.size > MAX_VOICE_UPLOAD_BYTES) {
      setUploadError('Audio file exceeds 12 MB size limit.');
      return;
    }
    try {
      setUploadError(null);
      const dataUrl = await blobToDataUrl(file);
      const measured = await measureAudioDuration(dataUrl);
      onUpdateNote({
        ...note,
        title: note.title || 'Voice Note',
        voiceMemo: {
          dataUrl,
          mimeType: file.type || 'audio/mpeg',
          durationSec: measured || 1,
          recordedAt: Date.now(),
        },
        updatedAt: Date.now(),
      });
    } catch {
      setUploadError('Could not read the selected audio file.');
    }
  };

  if (note.collapsed) {
    const pinLabel = isRecordingThisNote
      ? `REC ${formatVoiceDuration(voiceRecording?.elapsedSec || 0)}`
      : note.title ||
        (note.voiceMemo
          ? `Voice (${formatVoiceDuration(note.voiceMemo.durationSec)})`
          : note.content || 'Sticky note');

    return (
      <div
        className={`sticky-pin-pill ${isRecordingThisNote ? 'recording' : ''}`}
        data-color={note.color}
        data-note-id={note.id}
        style={{
          left: `${posX * 100}%`,
          top: `${posY * 100}%`,
          outline: isHighlighted ? '2px solid var(--accent)' : undefined,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={(e) => {
          e.stopPropagation();
          if (!dragging) {
            onUpdateNote({ ...note, collapsed: false, updatedAt: Date.now() });
          }
        }}
        title={`${note.title || (note.voiceMemo ? 'Voice sticky note' : 'Sticky note')} — click to expand or drag to move`}
      >
        {isRecordingThisNote || note.voiceMemo ? (
          <Mic size={13} />
        ) : (
          <StickyNoteIcon size={13} />
        )}
        <span className="sticky-pin-text">{pinLabel}</span>
        <ChevronDown size={13} />
      </div>
    );
  }

  return (
    <div
      className={`sticky-note-card ${dragging ? 'dragging' : ''}`}
      data-color={note.color}
      data-note-id={note.id}
      style={{
        left: `${posX * 100}%`,
        top: `${posY * 100}%`,
        outline: isHighlighted ? '2px solid var(--accent)' : undefined,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="sticky-note-header"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        title="Drag to move sticky note"
      >
        <GripHorizontal size={14} style={{ opacity: 0.65, flexShrink: 0 }} />
        <input
          className="sticky-note-title-input"
          value={note.title}
          placeholder="Note title..."
          onChange={(e) =>
            onUpdateNote({ ...note, title: e.target.value, updatedAt: Date.now() })
          }
        />
        <button
          type="button"
          className="note-mini-btn"
          title="Collapse to pin"
          onClick={() =>
            onUpdateNote({ ...note, collapsed: true, updatedAt: Date.now() })
          }
        >
          <ChevronUp size={14} />
        </button>
      </div>

      {note.linkedQuote && (
        <div className="sticky-note-quote" title={note.linkedQuote}>
          “{note.linkedQuote}”
        </div>
      )}

      {isRecordingThisNote && voiceRecording && (
        <div className="sticky-voice-rec-bar">
          <div className="sticky-voice-rec-status">
            <span className="sticky-rec-dot" />
            <span>REC {formatVoiceDuration(voiceRecording.elapsedSec)}</span>
          </div>

          <div className="sticky-voice-bars" aria-hidden="true">
            {[0.45, 0.85, 1, 0.72, 0.5].map((scale, i) => {
              const pct = Math.round(
                22 + Math.min(1, voiceRecording.level * scale * 1.25) * 78
              );
              return <span key={i} style={{ height: `${pct}%` }} />;
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {voiceRecording.speechSupported && (
              <button
                type="button"
                className={`voice-cc-btn ${
                  voiceRecording.transcribeEnabled ? 'active' : ''
                }`}
                title={
                  voiceRecording.transcribeEnabled
                    ? 'Speech-to-text transcription ON'
                    : 'Enable live speech-to-text transcription'
                }
                onClick={voiceRecording.onToggleTranscribe}
              >
                CC
              </button>
            )}
            <button
              type="button"
              className="sticky-rec-save-btn"
              title="Stop and save voice note"
              onClick={voiceRecording.onStopRecording}
            >
              <Square size={9} fill="currentColor" />
              <span>Save</span>
            </button>
            <button
              type="button"
              className="note-mini-btn"
              title="Cancel recording"
              onClick={voiceRecording.onCancelRecording}
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {!isRecordingThisNote && note.voiceMemo && (
        <div className="sticky-voice-player-wrap">
          <VoiceAudioPlayer
            memo={note.voiceMemo}
            onRemove={() =>
              onUpdateNote({
                ...note,
                voiceMemo: undefined,
                updatedAt: Date.now(),
              })
            }
          />
        </div>
      )}

      {!isRecordingThisNote && !note.voiceMemo && note.title.toLowerCase().includes('voice') && (
        <div className="sticky-voice-ready-bar">
          <button
            type="button"
            className="sticky-voice-start-btn"
            disabled={isRecordingOtherNote}
            onClick={() => {
              setUploadError(null);
              void voiceRecording?.onStartRecording(note.id);
            }}
          >
            <Mic size={13} />
            <span>Start Recording</span>
          </button>
          <button
            type="button"
            className="sticky-voice-upload-btn"
            onClick={() => audioInputRef.current?.click()}
          >
            <Upload size={13} />
            <span>Upload Audio</span>
          </button>
        </div>
      )}

      {(recorderErrorForNote || uploadError) && !isRecordingThisNote && (
        <div className="sticky-voice-error">
          <span>{uploadError || recorderErrorForNote}</span>
          <button
            type="button"
            className="sticky-voice-attach-link"
            onClick={() => audioInputRef.current?.click()}
          >
            Attach file
          </button>
        </div>
      )}

      <textarea
        ref={textareaRef}
        className={`sticky-note-textarea ${
          note.voiceMemo || isRecordingThisNote ? 'with-voice' : ''
        }`}
        placeholder={
          note.voiceMemo || isRecordingThisNote
            ? 'Optional text note or voice transcript...'
            : 'Jot down your thought, question, or takeaway...'
        }
        value={note.content}
        onChange={(e) =>
          onUpdateNote({ ...note, content: e.target.value, updatedAt: Date.now() })
        }
      />

      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        style={{ display: 'none' }}
        onChange={handleAudioFileChange}
      />

      <div className="sticky-note-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {NOTE_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-label={`Set sticky note color ${c.label}`}
              onClick={() =>
                onUpdateNote({ ...note, color: c.id, updatedAt: Date.now() })
              }
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                border:
                  note.color === c.id
                    ? '1.5px solid currentColor'
                    : '1px solid rgba(0,0,0,0.2)',
                background: c.dot,
                cursor: 'pointer',
                padding: 0,
              }}
            />
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <button
            type="button"
            className={`note-mini-btn ${isRecordingThisNote ? 'recording-active' : ''}`}
            title={
              isRecordingThisNote
                ? 'Stop and save voice memo'
                : note.voiceMemo
                  ? 'Re-record voice memo'
                  : 'Record voice memo'
            }
            onClick={() => {
              setUploadError(null);
              if (isRecordingThisNote) {
                voiceRecording?.onStopRecording();
              } else {
                void voiceRecording?.onStartRecording(note.id);
              }
            }}
          >
            {isRecordingThisNote ? (
              <Square size={12} fill="currentColor" />
            ) : (
              <Mic size={13} />
            )}
          </button>
          <button
            type="button"
            className="note-mini-btn"
            title="Attach audio file (.mp3, .wav, .m4a)"
            onClick={() => audioInputRef.current?.click()}
          >
            <Upload size={12} />
          </button>
          <button
            type="button"
            className="note-mini-btn"
            title="Send note to Summary Studio"
            onClick={() => {
              const voiceSummaryTag = note.voiceMemo
                ? `[Voice memo · ${formatVoiceDuration(note.voiceMemo.durationSec)}]`
                : '';
              const body = [note.content.trim(), voiceSummaryTag]
                .filter(Boolean)
                .join(' ');
              const snippet = note.title ? `**${note.title}**: ${body}` : body;
              if (snippet.trim()) {
                onSendToSummary(snippet.trim(), note.pageNumber);
              }
            }}
          >
            <FilePlus2 size={13} />
          </button>
          <button
            type="button"
            className="note-mini-btn"
            title="Delete sticky note"
            onClick={() => {
              if (isRecordingThisNote) {
                voiceRecording?.onCancelRecording();
              }
              onDeleteNote(note.id);
            }}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
