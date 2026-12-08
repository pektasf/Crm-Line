import { useEffect, useRef, useState } from "react";

import { formatSeconds } from "../../domain/format";
import { Icon } from "../ui/Icon";

const TICK_MS = 100;

export function AudioMessage({ seconds }: { seconds: number }) {
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setPosition((previous) => {
        const next = previous + TICK_MS / 1000;
        if (next >= seconds) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [playing, seconds]);

  const ratio = seconds > 0 ? Math.min(1, position / seconds) : 0;

  function seekTo(clientX: number) {
    const track = trackRef.current;
    if (!track || seconds === 0) return;
    const rect = track.getBoundingClientRect();
    const nextRatio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setPosition(nextRatio * seconds);
  }

  return (
    <div className="audio">
      <button
        type="button"
        className="audio__play"
        onClick={() => setPlaying((value) => !value)}
        aria-label={playing ? "Ses kaydını duraklat" : "Ses kaydını oynat"}
        aria-pressed={playing}
      >
        <Icon name={playing ? "pause" : "play"} />
      </button>

      <div
        ref={trackRef}
        className="audio__track"
        role="slider"
        tabIndex={0}
        aria-label="Ses kaydı konumu"
        aria-valuemin={0}
        aria-valuemax={seconds}
        aria-valuenow={Math.round(position)}
        aria-valuetext={`${formatSeconds(position)} / ${formatSeconds(seconds)}`}
        onClick={(event) => seekTo(event.clientX)}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") setPosition((value) => Math.min(seconds, value + 1));
          if (event.key === "ArrowLeft") setPosition((value) => Math.max(0, value - 1));
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            setPlaying((value) => !value);
          }
        }}
      >
        <span className="audio__fill" style={{ width: `${ratio * 100}%` }} />
        <span className="audio__knob" style={{ left: `${ratio * 100}%` }} />
      </div>

      <span className="audio__time">
        {formatSeconds(position)} / {formatSeconds(seconds)}
      </span>
    </div>
  );
}
