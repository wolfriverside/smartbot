import { useCallback, useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';

export const useMicrophone = () => {
  const setMicData = useAppStore(state => state.setMicData);
  const setIsMicActive = useAppStore(state => state.setIsMicActive);
  const setMouthOpenness = useAppStore(state => state.setMouthOpenness);
  const addChatMessage = useAppStore(state => state.addChatMessage);

  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const streamRef = useRef(null);
  const requestRef = useRef(null);

  const analyzeAudio = useCallback(function tick() {
    if (!analyserRef.current) return;

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(dataArray);

    const sum = dataArray.reduce((total, value) => total + value, 0);
    const average = sum / dataArray.length;
    const normalizedVolume = Math.min(average / 100, 1.0);

    setMicData(normalizedVolume, dataArray);

    if (!useAppStore.getState().isBotSpeaking) {
      const currentMouth = useAppStore.getState().mouthOpenness;
      setMouthOpenness(currentMouth * 0.5 + normalizedVolume * 0.5);
    }

    requestRef.current = requestAnimationFrame(tick);
  }, [setMicData, setMouthOpenness]);

  const startMicrophone = useCallback(async () => {
    try {
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
      }

      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioContextRef.current = audioContext;

      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      setIsMicActive(true);
      analyzeAudio();
      addChatMessage({ role: 'bot', content: '[系統] 麥克風已啟動。' });
    } catch (error) {
      console.error('Microphone access denied:', error);
      addChatMessage({ role: 'bot', content: `[系統] 麥克風啟動失敗 (${error.name}): ${error.message}` });
      setIsMicActive(false);
    }
  }, [addChatMessage, analyzeAudio, setIsMicActive]);

  const stopMicrophone = useCallback(() => {
    if (requestRef.current) {
      cancelAnimationFrame(requestRef.current);
      requestRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    analyserRef.current = null;
    setIsMicActive(false);
    setMicData(0, new Uint8Array(0));
    setMouthOpenness(0);
  }, [setIsMicActive, setMicData, setMouthOpenness]);

  useEffect(() => () => {
    stopMicrophone();
  }, [stopMicrophone]);

  return { startMicrophone, stopMicrophone };
};
