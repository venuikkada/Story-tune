import { useEffect, useRef, useState } from "react";
import { LIMITS } from "../lib/media";
import { useT } from "../lib/i18n";
import { useMedia } from "./MediaContext";

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return undefined;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
}

function mmss(sec: number): string {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "Record a voice note" button + list of recorded notes for one text box. */
export function VoiceNotes({ voiceKey }: { voiceKey: string }) {
  const t = useT();
  const media = useMedia();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number>(0);
  const startedAt = useRef(0);

  const notes = media.bySection(`voice:${voiceKey}`);
  const busy = (media.pending[`voice:${voiceKey}`] ?? 0) > 0;

  useEffect(
    () => () => {
      window.clearInterval(timerRef.current);
      if (recRef.current?.state === "recording") recRef.current.stop();
    },
    [],
  );

  async function start() {
    setErr(null);
    if (!media.requireAccount()) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setErr(t("Voice recording is not supported in this browser. Please type instead, or open the site in Chrome."));
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setErr(t("Please allow microphone access to record a voice note."));
      return;
    }
    const mime = pickMime();
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      window.clearInterval(timerRef.current);
      setRecording(false);
      const duration = (Date.now() - startedAt.current) / 1000;
      const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
      if (duration >= 1 && blob.size > 0) media.addVoice(blob, duration, voiceKey);
    };
    recRef.current = rec;
    startedAt.current = Date.now();
    setSeconds(0);
    rec.start(1000);
    setRecording(true);
    timerRef.current = window.setInterval(() => {
      const s = (Date.now() - startedAt.current) / 1000;
      setSeconds(s);
      if (s >= LIMITS.voiceSeconds) rec.stop();
    }, 250);
  }

  function stop() {
    if (recRef.current?.state === "recording") recRef.current.stop();
  }

  return (
    <div className="voice">
      {recording ? (
        <button type="button" className="voice-btn recording" onClick={stop}>
          ■ {t("Stop")} · {mmss(seconds)} / {mmss(LIMITS.voiceSeconds)}
        </button>
      ) : (
        <button type="button" className="voice-btn" onClick={start} disabled={busy}>
          🎤 {busy ? t("Saving voice note…") : notes.length ? t("Record another voice note") : t("Or record a voice note")}
        </button>
      )}
      {err && <div className="hint" style={{ color: "var(--danger)", fontStyle: "normal" }}>{err}</div>}
      {notes.map((n) => (
        <div className="voice-item" key={n.id}>
          <audio controls preload="none" src={n.url} />
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => media.remove(n)} aria-label={t("Delete voice note")}>
            🗑
          </button>
        </div>
      ))}
    </div>
  );
}
