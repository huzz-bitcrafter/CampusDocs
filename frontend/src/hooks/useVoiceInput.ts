import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceState } from '../types/api';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface UseVoiceInputOptions {
  isThinking: boolean;
  isSpeaking: boolean;
  onInterruptSpeech: () => void;
  onFinalTranscript: (transcript: string) => void;
  onInterimTranscript?: (transcript: string) => void;
}

export function useVoiceInput({
  isThinking,
  isSpeaking,
  onInterruptSpeech,
  onFinalTranscript,
  onInterimTranscript,
}: UseVoiceInputOptions) {
  const ctor = getSpeechRecognitionCtor();
  const isSupported = Boolean(ctor);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const startTimerRef = useRef<number | null>(null);
  const finalTranscriptRef = useRef('');

  const voiceState: VoiceState = !isSupported
    ? 'unsupported'
    : isListening
      ? 'listening'
      : isThinking
        ? 'thinking'
        : isSpeaking
          ? 'speaking'
          : 'idle';

  const stopListening = useCallback(() => {
    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore already stopped
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  const startListening = useCallback(() => {
    const Recognition = getSpeechRecognitionCtor();
    if (!Recognition) {
      setErrorMessage('Voice input is unsupported in this browser; please use text input.');
      return;
    }

    // Immediately interrupt any active TTS playback before opening microphone
    const wasSpeakingOrPending =
      isSpeaking ||
      (typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending));
    onInterruptSpeech();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }

    setErrorMessage(null);
    finalTranscriptRef.current = '';

    const recognition = new Recognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      let finalChunk = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += text;
        } else {
          interim += text;
        }
      }
      const combined = (finalChunk || interim).trim();
      setInterimText(combined);
      onInterimTranscript?.(combined);
      if (finalChunk.trim()) {
        finalTranscriptRef.current = finalChunk.trim();
      }
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed') {
        setErrorMessage('Microphone permission denied. Allow microphone access or type your question.');
      } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
        setErrorMessage('Could not capture speech clearly. Try again or type your question.');
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      const submitted = finalTranscriptRef.current.trim();
      if (submitted) {
        finalTranscriptRef.current = '';
        setInterimText('');
        onFinalTranscript(submitted);
      }
    };

    recognitionRef.current = recognition;
    const beginCapture = () => {
      if (recognitionRef.current !== recognition) return;
      try {
        recognition.start();
      } catch {
        setIsListening(false);
        setErrorMessage('Could not start voice capture.');
      }
    };
    if (wasSpeakingOrPending) {
      startTimerRef.current = window.setTimeout(() => {
        startTimerRef.current = null;
        beginCapture();
      }, 90);
    } else {
      beginCapture();
    }
  }, [isSpeaking, onFinalTranscript, onInterimTranscript, onInterruptSpeech]);

  const toggleListening = useCallback(() => {
    if (isListening || startTimerRef.current !== null) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  useEffect(() => {
    return () => {
      if (startTimerRef.current !== null) {
        window.clearTimeout(startTimerRef.current);
        startTimerRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  return {
    isSupported,
    voiceState,
    isListening,
    interimText,
    errorMessage,
    startListening,
    stopListening,
    toggleListening,
  };
}
