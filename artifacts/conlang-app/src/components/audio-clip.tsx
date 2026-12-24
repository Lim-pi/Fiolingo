import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Volume1, Volume2, VolumeX } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

type AudioClipProps = {
  src: string;
  label?: string;
  className?: string;
  /** Try to start playing as soon as the clip is ready (browsers may block it). */
  autoPlay?: boolean;
  /** Small play button for lists: just play and speed. */
  compact?: boolean;
};

const SPEEDS = [1, 0.75, 0.5];
const VOLUME_KEY = "fiolingo-audio-volume";

function loadVolume(): number {
  try {
    const stored = Number(localStorage.getItem(VOLUME_KEY));
    if (localStorage.getItem(VOLUME_KEY) !== null && stored >= 0 && stored <= 1) return stored;
  } catch {
    // Storage can be unavailable; fall back to full volume.
  }
  return 1;
}

/**
 * Round play button with a progress ring, slow-down speeds and a volume slider.
 * Slower playback keeps the pitch, which helps when learning pronunciation.
 */
export function AudioClip({ src, label = "Question audio", className, autoPlay = false, compact = false }: AudioClipProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(0);
  const [volume, setVolume] = useState(loadVolume);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.playbackRate = SPEEDS[speedIndex]!;
  }, [speedIndex]);

  // A different clip starts from a clean state.
  useEffect(() => {
    setPlaying(false);
    setEnded(false);
    setProgress(0);
    setFailed(false);
  }, [src]);

  useEffect(() => {
    if (!autoPlay) return;
    // Autoplay can be refused before the learner has interacted; they can still press play.
    audioRef.current?.play().catch(() => undefined);
  }, [autoPlay, src]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      if (ended) audio.currentTime = 0;
      audio.playbackRate = SPEEDS[speedIndex]!;
      audio.play().catch(() => setFailed(true));
    } else {
      audio.pause();
    }
  };

  const changeVolume = (value: number) => {
    setVolume(value);
    try {
      localStorage.setItem(VOLUME_KEY, String(value));
    } catch {
      // Not critical.
    }
  };

  const R = 26;
  const C = 2 * Math.PI * R;
  const VolumeIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const speed = SPEEDS[speedIndex]!;

  return (
    <div className={cn("inline-flex items-center", compact ? "gap-1.5" : "gap-3", className)}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => { setPlaying(true); setEnded(false); }}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setEnded(true); setProgress(1); }}
        onTimeUpdate={(e) => {
          const { currentTime, duration } = e.currentTarget;
          if (duration > 0) setProgress(currentTime / duration);
        }}
        onError={() => setFailed(true)}
      />

      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? `Pause ${label}` : ended ? `Replay ${label}` : `Play ${label}`}
        className={cn("group relative cursor-pointer shrink-0 rounded-full bg-primary text-primary-foreground transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95", compact ? "h-8 w-8 shadow-sm" : "h-14 w-14 shadow-md hover:shadow-lg")}
      >
        <svg viewBox="0 0 60 60" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="30" cy="30" r={R} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
          <circle
            cx="30"
            cy="30"
            r={R}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-150 ease-linear"
          />
        </svg>
        <span className="relative flex h-full w-full items-center justify-center">
          {playing ? (
            <Pause className={compact ? "h-3.5 w-3.5 fill-current" : "h-5 w-5 fill-current"} />
          ) : ended ? (
            <RotateCcw className={compact ? "h-3.5 w-3.5" : "h-5 w-5"} />
          ) : (
            <Play className={cn("ml-0.5 fill-current", compact ? "h-3.5 w-3.5" : "h-5 w-5")} />
          )}
        </span>
      </button>

      <div className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSpeedIndex((i) => (i + 1) % SPEEDS.length)}
            aria-label={`Playback speed ${speed}×. Click to change.`}
            className={cn("cursor-pointer rounded-full border border-border bg-background font-medium text-muted-foreground transition hover:border-primary/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", compact ? "px-1.5 py-0.5 text-[10px]" : "min-w-[3.25rem] px-2.5 py-1 text-xs")}
          >
            {speed}×
          </button>
          {!compact && <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Volume"
                className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition hover:border-primary/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <VolumeIcon className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" className="w-44 p-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={volume === 0 ? "Unmute" : "Mute"}
                  onClick={() => changeVolume(volume === 0 ? 1 : 0)}
                  className="cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <VolumeIcon className="h-4 w-4" />
                </button>
                <Slider
                  value={[Math.round(volume * 100)]}
                  min={0}
                  max={100}
                  step={5}
                  aria-label="Volume"
                  onValueChange={([v]) => changeVolume((v ?? 100) / 100)}
                />
              </div>
            </PopoverContent>
          </Popover>}
        </div>
        {failed && <span className="text-xs text-destructive">Audio could not be played.</span>}
      </div>
    </div>
  );
}
