import { useCallback, useEffect, useRef, useState } from 'react';
import type { SourceSegment } from '../types/api';

interface Player {
  getCurrentTime(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  destroy(): void;
}
interface IframeAPI {
  Player: new (iframe: HTMLIFrameElement, options: { events: {
    onReady(event: { target: Player }): void;
    onError(): void;
  } }) => Player;
}

let apiPromise: Promise<IframeAPI> | undefined;

// Load the official API only after a video has been opened. Reuse it across viewers.
function loadYouTubeAPI() {
  const host = window as Window & { YT?: IframeAPI; onYouTubeIframeAPIReady?: () => void };
  if (host.YT?.Player) return Promise.resolve(host.YT);
  if (!apiPromise) {
    apiPromise = new Promise<IframeAPI>((resolve, reject) => {
      const previous = host.onYouTubeIframeAPIReady;
      const script = document.createElement('script');
      const fail = () => {
        window.clearTimeout(timeout);
        host.onYouTubeIframeAPIReady = previous;
        script.remove();
        apiPromise = undefined;
        reject(new Error('The YouTube player API is unavailable.'));
      };
      const timeout = window.setTimeout(fail, 15000);
      host.onYouTubeIframeAPIReady = () => {
        window.clearTimeout(timeout);
        host.onYouTubeIframeAPIReady = previous;
        if (host.YT?.Player) resolve(host.YT);
        else fail();
        previous?.();
      };
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = fail;
      document.head.appendChild(script);
    });
  }
  return apiPromise;
}

// Captions can overlap, so the most recently started active line wins.
export function activeSegment(segments: SourceSegment[], time: number) {
  for (let index = segments.length - 1; index >= 0; index--) {
    const row = segments[index];
    if (row.start_sec <= time && time < row.end_sec) return row.id;
  }
  return null;
}

export function useYouTubeSync(segments: SourceSegment[]) {
  const frame = useRef<HTMLIFrameElement>(null);
  const player = useRef<Player | null>(null);
  const queuedSeek = useRef<number | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'blocked'>('loading');
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const iframe = frame.current;
    if (!iframe) return;
    let disposed = false;
    let instance: Player | undefined;
    const timeout = window.setTimeout(() => setStatus('unavailable'), 20000);
    loadYouTubeAPI().then(api => {
      if (disposed) return;
      instance = new api.Player(iframe, {
        events: {
          onReady: ({ target }) => {
            if (disposed) return;
            window.clearTimeout(timeout);
            player.current = target;
            setStatus('ready');
            if (queuedSeek.current !== null) {
              target.seekTo(queuedSeek.current, true);
              queuedSeek.current = null;
            }
          },
          onError: () => {
            if (disposed) return;
            window.clearTimeout(timeout);
            player.current = null;
            setStatus('blocked');
          },
        },
      });
    }).catch(() => {
      window.clearTimeout(timeout);
      if (!disposed) setStatus('unavailable');
    });
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      player.current = null;
      instance?.destroy();
    };
  }, []);

  useEffect(() => {
    if (status !== 'ready' || !segments.length) return;
    const tick = () => {
      if (player.current) setActiveId(activeSegment(segments, player.current.getCurrentTime()));
    };
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [segments, status]);

  const seek = useCallback((row: SourceSegment) => {
    setActiveId(row.id);
    if (player.current) player.current.seekTo(row.start_sec, true);
    else queuedSeek.current = row.start_sec;
  }, []);

  return { frame, status, seek, activeId };
}
