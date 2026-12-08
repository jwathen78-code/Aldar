import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { AVATAR_URL, CUSTOM_AVATAR_VIDEO_URL } from '../data/dpcPresets';
import type { AvatarState, DpcSystemState } from '../types/dpc';

interface HecateAvatarProps {
  state: AvatarState;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'stage';
  accentHex?: string;
  model?: DpcSystemState['avatarModel'];
  paused?: boolean;
  customImageUrl?: string | null;
  customVideoUrl?: string | null;
  interactive?: boolean;
}

const SIZE_MAP = {
  xs: { box: 'h-12 w-12', imgInset: 'inset-[6px]' },
  sm: { box: 'h-20 w-20', imgInset: 'inset-[10px]' },
  md: { box: 'h-36 w-36', imgInset: 'inset-[16px]' },
  lg: { box: 'h-48 w-48 sm:h-52 sm:w-52', imgInset: 'inset-[22px]' },
  stage: { box: 'w-full aspect-video', imgInset: 'inset-0' },
};

const TIMING_MAP: Record<
  AvatarState,
  {
    outer: string;
    inner: string;
    breathe: string;
    playbackRate: number;
    ringColor?: string;
    label: string;
  }
> = {
  idle: { outer: '20s', inner: '14s', breathe: '3.6s', playbackRate: 0.72, label: 'Standby' },
  listening: { outer: '7s', inner: '5s', breathe: '1.3s', playbackRate: 1.0, label: 'Listening' },
  thinking: { outer: '3.2s', inner: '2.4s', breathe: '1s', playbackRate: 1.25, label: 'Reasoning' },
  acting: {
    outer: '2.4s',
    inner: '1.8s',
    breathe: '0.85s',
    playbackRate: 1.45,
    ringColor: '#34D399',
    label: 'Queuing proposal',
  },
  speaking: { outer: '5.5s', inner: '4.1s', breathe: '1.2s', playbackRate: 1.08, label: 'Responding' },
};

export function HecateAvatar({
  state,
  size = 'lg',
  accentHex = '#34D399',
  model = 'portrait_bust',
  paused = false,
  customImageUrl = null,
  customVideoUrl = null,
  interactive = true,
}: HecateAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const timing = TIMING_MAP[state];
  const strokeColor = timing.ringColor ?? accentHex;
  const dims = SIZE_MAP[size];
  const activeVideoSrc = customVideoUrl || CUSTOM_AVATAR_VIDEO_URL;
  const activeImageSrc = customImageUrl || AVATAR_URL;
  const useVideo = model === 'custom_video' && !videoError;

  useEffect(() => {
    setImgError(false);
  }, [activeImageSrc]);

  useEffect(() => {
    setVideoError(false);
  }, [activeVideoSrc]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !useVideo) return;
    try {
      vid.playbackRate = timing.playbackRate;
      if (paused) {
        vid.pause();
      } else {
        const playPromise = vid.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Autoplay fallback handled by browser policy
          });
        }
      }
    } catch {
      // Ignore unsupported media playbackRate adjustments
    }
  }, [timing.playbackRate, paused, useVideo, activeVideoSrc]);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!interactive || size === 'xs') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    const maxAngle = size === 'stage' ? 4.5 : 9;
    setTilt({ rx: -ny * maxAngle, ry: nx * maxAngle });
  };

  const handleMouseLeave = () => {
    if (tilt.rx !== 0 || tilt.ry !== 0) {
      setTilt({ rx: 0, ry: 0 });
    }
  };

  const cssVars = {
    '--orbit-duration': timing.outer,
    '--orbit-inner-duration': timing.inner,
    '--breathe-duration': timing.breathe,
    transform: `perspective(720px) rotateX(${tilt.rx.toFixed(1)}deg) rotateY(${tilt.ry.toFixed(1)}deg)`,
    transition:
      tilt.rx === 0 && tilt.ry === 0
        ? 'transform 380ms cubic-bezier(0.16,1,0.3,1)'
        : 'transform 60ms linear',
  } as CSSProperties;

  // Full-frame 16:9 stage presentation for viewing the animated video model
  if (size === 'stage') {
    return (
      <div
        className="relative w-full aspect-video overflow-hidden rounded-xl border border-white/15 bg-[#050608] select-none"
        style={{
          ...cssVars,
          boxShadow: `0 0 36px -14px ${strokeColor}66`,
        }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        aria-label={`Alder AI avatar — ${timing.label}`}
        data-avatar-state={state}
        data-avatar-model={model}
      >
        {useVideo ? (
          <video
            ref={videoRef}
            src={activeVideoSrc}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            onError={() => setVideoError(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : !imgError ? (
          <img
            src={activeImageSrc}
            alt="Alder AI agent avatar portrait"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover object-[50%_18%]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#090B0E] text-xs text-[#64748B]">
            Avatar unavailable
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, rgba(5,6,8,0.68) 0%, transparent 34%, rgba(5,6,8,0.18) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset"
          style={{ borderColor: `${strokeColor}55` }}
        />
        <div className="pointer-events-none absolute bottom-2.5 left-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#ECEFF4]/90">
          <span style={{ color: strokeColor }}>{timing.label}</span>
          {useVideo && (
            <>
              <span className="text-white/30">·</span>
              <span className="tabular-nums text-[#CBD5E1]">
                {paused ? 'Paused' : `${timing.playbackRate.toFixed(2)}x`}
              </span>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative inline-flex shrink-0 select-none items-center justify-center ${dims.box}`}
      style={cssVars}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      aria-label={`Hecate AI avatar — ${timing.label}`}
      data-avatar-state={state}
      data-avatar-model={model}
    >
      {/* Breathing ambient radial halo */}
      <div
        aria-hidden="true"
        className="hecate-breathe pointer-events-none absolute inset-0 rounded-full"
        style={{
          background: `radial-gradient(circle, ${strokeColor}38 0%, ${strokeColor}10 48%, transparent 72%)`,
        }}
      />

      {/* Outer clockwise astrolabe arcs */}
      <svg
        viewBox="0 0 200 200"
        aria-hidden="true"
        className="hecate-orbit-cw pointer-events-none absolute inset-0 h-full w-full"
      >
        <circle
          cx="100"
          cy="100"
          r="94"
          fill="none"
          stroke={strokeColor}
          strokeOpacity="0.18"
          strokeWidth="1"
        />
        <path
          d="M 100 6 A 94 94 0 0 1 187 64"
          fill="none"
          stroke={strokeColor}
          strokeOpacity="0.88"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M 100 194 A 94 94 0 0 1 18 145"
          fill="none"
          stroke={strokeColor}
          strokeOpacity="0.45"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="100" cy="6" r="2.6" fill={strokeColor} />
        <circle cx="100" cy="194" r="1.8" fill={strokeColor} fillOpacity="0.6" />
      </svg>

      {/* Inner counter-rotating calibration ring */}
      <svg
        viewBox="0 0 200 200"
        aria-hidden="true"
        className="hecate-orbit-ccw pointer-events-none absolute inset-0 h-full w-full"
      >
        <circle
          cx="100"
          cy="100"
          r="84"
          fill="none"
          stroke="#ECEFF4"
          strokeOpacity="0.16"
          strokeWidth="1"
          strokeDasharray="6 10"
        />
        <path
          d="M 30 56 A 84 84 0 0 1 162 46"
          fill="none"
          stroke={strokeColor}
          strokeOpacity="0.55"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>

      {/* Animated avatar portrait inside circular vignette */}
      <div
        className={`hecate-float absolute ${dims.imgInset} overflow-hidden rounded-full border border-white/15 bg-[#050608]`}
      >
        {useVideo ? (
          <video
            ref={videoRef}
            src={activeVideoSrc}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            onError={() => setVideoError(true)}
            className="h-full w-full scale-[1.06] object-cover object-top"
          />
        ) : !imgError ? (
          <img
            src={activeImageSrc}
            alt="Alder AI agent avatar bust"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={
              customImageUrl
                ? 'h-full w-full scale-[1.08] object-cover object-[50%_20%]'
                : 'h-full w-full scale-[1.48] object-cover object-[50%_11%]'
            }
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#171B22] to-[#050608]">
            <svg width="40%" height="40%" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9" stroke={strokeColor} strokeWidth="1.4" />
              <path
                d="M14.5 6.5A6 6 0 0 0 14.5 17.5A4.8 4.8 0 0 1 14.5 6.5Z"
                fill={strokeColor}
              />
            </svg>
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/10"
          style={{
            background:
              'radial-gradient(circle at center, transparent 58%, rgba(5,6,8,0.65) 100%)',
          }}
        />
      </div>
    </div>
  );
}
