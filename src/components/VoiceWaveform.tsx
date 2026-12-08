import { useEffect, useRef, type MutableRefObject } from 'react';
import type { AvatarState } from '../types/dpc';

interface VoiceWaveformProps {
  state: AvatarState;
  accentHex: string;
  audioLevelRef: MutableRefObject<number>;
  bars?: number;
  className?: string;
}

export function VoiceWaveform({
  state,
  accentHex,
  audioLevelRef,
  bars = 20,
  className = '',
}: VoiceWaveformProps) {
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const t = (now - start) * 0.001;
      const liveLevel = audioLevelRef.current;

      for (let i = 0; i < bars; i += 1) {
        const el = barRefs.current[i];
        if (!el) continue;
        const centerDist = Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2);
        const envelope = 1 - centerDist * centerDist * 0.72;

        let h = 0.14;
        if (state === 'speaking') {
          const synthetic =
            0.35 +
            0.3 * Math.sin(t * 9.5 + i * 0.72) +
            0.22 * Math.cos(t * 14.2 - i * 1.15);
          const amp = liveLevel > 0.02 ? Math.min(1, liveLevel * 2.4 + synthetic * 0.38) : synthetic;
          h = Math.max(0.16, Math.min(1, amp * envelope));
        } else if (state === 'listening') {
          h = Math.max(
            0.16,
            (0.28 + 0.25 * Math.sin(t * 5.2 + i * 0.45)) * envelope
          );
        } else if (state === 'thinking' || state === 'acting') {
          const wave = Math.sin(t * 4.4 - i * 0.5);
          h = Math.max(0.14, (0.22 + (wave * 0.5 + 0.5) * 0.34) * envelope);
        } else {
          h = 0.12 + 0.08 * (Math.sin(t * 1.6 + i * 0.35) * 0.5 + 0.5) * envelope;
        }

        el.style.transform = `scaleY(${h.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [state, bars, audioLevelRef]);

  return (
    <div
      aria-hidden="true"
      className={`flex h-5 items-center gap-[2px] ${className}`}
    >
      {Array.from({ length: bars }).map((_, idx) => (
        <span
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          className="h-full w-[2px] origin-center rounded-full transition-colors duration-300"
          style={{
            backgroundColor:
              state === 'speaking'
                ? accentHex
                : state === 'listening'
                  ? '#D4A359'
                  : 'rgba(236, 239, 244, 0.35)',
            transform: 'scaleY(0.16)',
          }}
        />
      ))}
    </div>
  );
}
