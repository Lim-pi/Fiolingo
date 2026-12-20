import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

const MAX_SECONDS = 60;
// Preference order; the first one this browser can record wins (Safari ends up on mp4).
const CANDIDATE_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

type AudioRecorderProps = {
  disabled?: boolean;
  onRecorded: (file: File) => void;
  onError: (message: string) => void;
};

/** Records a short clip from the microphone and hands it back as a File. */
export function AudioRecorder({ disabled, onRecorded, onError }: AudioRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const supported =
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined";

  const cleanup = () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  // Release the microphone if the form is closed mid-recording.
  useEffect(() => () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }
    cleanup();
  }, []);

  if (!supported) return null;

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = CANDIDATE_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        const type = (recorder.mimeType || mimeType || "audio/webm").split(";")[0]!.toLowerCase();
        const blob = new Blob(chunks, { type });
        cleanup();
        setRecording(false);
        if (blob.size === 0) {
          onError("Nothing was recorded.");
          return;
        }
        const ext = type === "audio/mp4" ? "m4a" : type === "audio/ogg" ? "ogg" : "webm";
        onRecorded(new File([blob], `recording.${ext}`, { type }));
      };
      recorderRef.current = recorder;
      recorder.start();
      setSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setSeconds((current) => {
          if (current + 1 >= MAX_SECONDS) recorder.state !== "inactive" && recorder.stop();
          return current + 1;
        });
      }, 1000);
    } catch (error) {
      cleanup();
      setRecording(false);
      const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
      onError(denied
        ? "Microphone access was blocked. Allow it in your browser's site settings and try again."
        : "Could not start recording.");
    }
  };

  const stop = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  };

  return recording ? (
    <Button type="button" variant="destructive" onClick={stop}>
      <Square className="mr-2 h-4 w-4 fill-current" />
      Stop ({seconds}s / {MAX_SECONDS}s)
    </Button>
  ) : (
    <Button type="button" variant="outline" onClick={start} disabled={disabled}>
      <Mic className="mr-2 h-4 w-4" />
      Record
    </Button>
  );
}
