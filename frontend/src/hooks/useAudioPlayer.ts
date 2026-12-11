import { useCallback, useEffect, useRef, useState } from 'react';

export type PlaybackSpeed = 1.0 | 1.25 | 1.5;

export function useAudioPlayer() {
  const isTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1.0);
  const [progress, setProgress] = useState(0);

  const scriptRef = useRef<string>('');
  const durationRef = useRef<number>(45);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    clearTimer();
    if (isTtsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setIsPlaying(false);
    setIsPaused(false);
    setActiveId(null);
    setProgress(0);
    elapsedRef.current = 0;
  }, [clearTimer, isTtsSupported]);

  const startProgressTicker = useCallback(
    (rate: PlaybackSpeed, totalSec: number) => {
      clearTimer();
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 0.25 * rate;
        const pct = Math.min(100, (elapsedRef.current / Math.max(8, totalSec)) * 100);
        setProgress(pct);
        if (pct >= 100) {
          clearTimer();
          setIsPlaying(false);
          setIsPaused(false);
        }
      }, 250);
    },
    [clearTimer]
  );

  const play = useCallback(
    (id: string, text: string, durationSec = 45, overrideSpeed?: PlaybackSpeed) => {
      const rate = overrideSpeed ?? speed;
      clearTimer();
      if (isTtsSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }

      scriptRef.current = text;
      durationRef.current = durationSec;
      elapsedRef.current = 0;
      setActiveId(id);
      setIsPlaying(true);
      setIsPaused(false);
      setProgress(2);

      if (isTtsSupported) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = rate;
        utterance.lang = 'en-US';
        utterance.onend = () => {
          clearTimer();
          setIsPlaying(false);
          setIsPaused(false);
          setProgress(100);
        };
        utterance.onerror = () => {
          clearTimer();
          setIsPlaying(false);
          setIsPaused(false);
        };
        try {
          window.speechSynthesis.speak(utterance);
        } catch {
          // Fall back to visual timer simulation if speech blocked in headless Chromium
        }
      }

      startProgressTicker(rate, durationSec);
    },
    [clearTimer, isTtsSupported, speed, startProgressTicker]
  );

  const pause = useCallback(() => {
    clearTimer();
    if (isTtsSupported) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // Ignore
      }
    }
    setIsPlaying(false);
    setIsPaused(true);
  }, [clearTimer, isTtsSupported]);

  const resume = useCallback(() => {
    if (!activeId) return;
    if (isTtsSupported) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
    }
    setIsPlaying(true);
    setIsPaused(false);
    startProgressTicker(speed, durationRef.current);
  }, [activeId, isTtsSupported, speed, startProgressTicker]);

  const replay = useCallback(() => {
    if (!activeId || !scriptRef.current) return;
    play(activeId, scriptRef.current, durationRef.current, speed);
  }, [activeId, play, speed]);

  const changeSpeed = useCallback(
    (nextSpeed: PlaybackSpeed) => {
      setSpeed(nextSpeed);
      if (activeId && isPlaying && scriptRef.current) {
        play(activeId, scriptRef.current, durationRef.current, nextSpeed);
      }
    },
    [activeId, isPlaying, play]
  );

  useEffect(() => {
    return () => {
      clearTimer();
      if (isTtsSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, [clearTimer, isTtsSupported]);

  return {
    isTtsSupported,
    activeId,
    isPlaying,
    isPaused,
    speed,
    progress,
    play,
    pause,
    resume,
    replay,
    stop,
    changeSpeed,
  };
}
