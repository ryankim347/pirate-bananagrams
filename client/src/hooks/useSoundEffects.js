import { useCallback, useRef } from 'react';

const AudioContext = window.AudioContext || window.webkitAudioContext;

function useSoundEffects() {
  const ctxRef = useRef(null);
  const enabledRef = useRef(true);

  const getContext = () => {
    if (!ctxRef.current) {
      ctxRef.current = new AudioContext();
    }
    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume();
    }
    return ctxRef.current;
  };

  const playTone = useCallback((frequency, duration, type = 'sine', volume = 0.3) => {
    if (!enabledRef.current) return;
    try {
      const ctx = getContext();
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);

      gainNode.gain.setValueAtTime(volume, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);

      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);

      oscillator.start(ctx.currentTime);
      oscillator.stop(ctx.currentTime + duration);
    } catch (e) {
      // Audio not supported
    }
  }, []);

  const playFlip = useCallback(() => {
    playTone(800, 0.1, 'square', 0.15);
    setTimeout(() => playTone(1200, 0.08, 'square', 0.1), 50);
  }, [playTone]);

  const playClaim = useCallback(() => {
    playTone(523, 0.15, 'sine', 0.25);
    setTimeout(() => playTone(659, 0.15, 'sine', 0.25), 100);
    setTimeout(() => playTone(784, 0.2, 'sine', 0.25), 200);
  }, [playTone]);

  const playSnatch = useCallback(() => {
    playTone(200, 0.1, 'sawtooth', 0.2);
    setTimeout(() => playTone(300, 0.1, 'sawtooth', 0.2), 80);
    setTimeout(() => playTone(500, 0.15, 'sawtooth', 0.25), 160);
    setTimeout(() => playTone(800, 0.2, 'sawtooth', 0.2), 240);
  }, [playTone]);

  const playGameStart = useCallback(() => {
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      setTimeout(() => playTone(freq, 0.2, 'sine', 0.25), i * 150);
    });
  }, [playTone]);

  const playGameEnd = useCallback(() => {
    const notes = [784, 659, 523, 392];
    notes.forEach((freq, i) => {
      setTimeout(() => playTone(freq, 0.3, 'triangle', 0.25), i * 200);
    });
  }, [playTone]);

  const playChat = useCallback(() => {
    playTone(1000, 0.05, 'sine', 0.1);
  }, [playTone]);

  const playError = useCallback(() => {
    playTone(200, 0.2, 'square', 0.15);
    setTimeout(() => playTone(150, 0.3, 'square', 0.15), 150);
  }, [playTone]);

  const setEnabled = useCallback((enabled) => {
    enabledRef.current = enabled;
  }, []);

  return {
    playFlip,
    playClaim,
    playSnatch,
    playGameStart,
    playGameEnd,
    playChat,
    playError,
    setEnabled,
    isEnabled: () => enabledRef.current,
  };
}

export default useSoundEffects;
