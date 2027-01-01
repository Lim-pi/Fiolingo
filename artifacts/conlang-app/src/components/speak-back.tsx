import { useEffect, useState } from "react";
import { AudioRecorder } from "@/components/audio-recorder";
import { Illustration } from "@/components/illustration";
import { AudioClip } from "@/components/audio-clip";

/**
 * "Say it yourself": record your own attempt and listen to it next to the original clip.
 * The recording stays in this browser tab and is never uploaded.
 */
export function SpeakBack() {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-dashed p-3 text-sm">
      <Illustration name="mic" compact className="h-12 w-12 shrink-0" />
      <span className="text-muted-foreground">Say it yourself, then compare:</span>
      <AudioRecorder
        onRecorded={(file) => { setError(null); setUrl((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(file); }); }}
        onError={setError}
      />
      {url && <AudioClip src={url} label="Your recording" />}
      {error && <p role="alert" className="w-full text-center text-xs text-destructive">{error}</p>}
    </div>
  );
}
