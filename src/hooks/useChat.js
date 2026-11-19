import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppStore } from '../store/useAppStore';

const ACTION_TAGS = {
  smile: /\[(smile|微笑)\]|\*(smile|微笑)\*/gi,
  wave: /\[(wave|揮手).*?\]|\*(wave|揮手).*?\*/gi,
};

export const useChat = () => {
  const addChatMessage = useAppStore(state => state.addChatMessage);
  const setIsBotSpeaking = useAppStore(state => state.setIsBotSpeaking);
  const setMouthOpenness = useAppStore(state => state.setMouthOpenness);

  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');

  const recognitionRef = useRef(null);
  const synthRef = useRef(window.speechSynthesis);
  const mouthIntervalRef = useRef(null);
  const handleSendRef = useRef(null);

  const stopMouthAnimation = useCallback(() => {
    setIsBotSpeaking(false);
    clearInterval(mouthIntervalRef.current);
    mouthIntervalRef.current = null;
    setMouthOpenness(0);
  }, [setIsBotSpeaking, setMouthOpenness]);

  const speak = useCallback((text) => {
    if (synthRef.current.speaking) {
      synthRef.current.cancel();
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-TW';

    const voices = synthRef.current.getVoices();
    const zhVoice =
      voices.find(v => v.lang.includes('zh-TW') || v.lang.includes('zh-HK') || v.lang.includes('zh-CN')) ||
      voices.find(v => v.lang.includes('zh')) ||
      voices[0];

    if (zhVoice) {
      utterance.voice = zhVoice;
    }

    utterance.volume = 1;
    utterance.rate = 1;

    utterance.onstart = () => {
      setIsBotSpeaking(true);
      clearInterval(mouthIntervalRef.current);
      mouthIntervalRef.current = setInterval(() => {
        setMouthOpenness(0.1 + Math.random() * 0.7);
      }, 100);
    };

    utterance.onend = stopMouthAnimation;
    utterance.onerror = stopMouthAnimation;

    synthRef.current.speak(utterance);
  }, [setIsBotSpeaking, setMouthOpenness, stopMouthAnimation]);

  const handleSend = useCallback(async (text) => {
    const trimmedText = text.trim();
    if (!trimmedText) return;

    const lowerText = trimmedText.toLowerCase();
    if (lowerText === '/smile' || trimmedText === '微笑') {
      addChatMessage({ role: 'user', content: text });
      useAppStore.getState().triggerAction('smile', 3000);
      return;
    }

    if (lowerText === '/wave' || trimmedText === '揮手') {
      addChatMessage({ role: 'user', content: text });
      useAppStore.getState().triggerAction('wave', 3000);
      return;
    }

    addChatMessage({ role: 'user', content: text });

    try {
      const { weatherData, selectedCity } = useAppStore.getState();
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          weatherInfo: weatherData,
          selectedCity,
        }),
      });

      if (!response.ok) {
        throw new Error(`Chat API returned ${response.status}`);
      }

      const data = await response.json();
      let botReply = data.reply || '抱歉，我暫時沒有收到有效回覆。';

      if (ACTION_TAGS.smile.test(botReply)) {
        useAppStore.getState().triggerAction('smile', 3000);
        botReply = botReply.replace(ACTION_TAGS.smile, '').trim();
      }

      if (ACTION_TAGS.wave.test(botReply)) {
        useAppStore.getState().triggerAction('wave', 3000);
        botReply = botReply.replace(ACTION_TAGS.wave, '').trim();
      }

      ACTION_TAGS.smile.lastIndex = 0;
      ACTION_TAGS.wave.lastIndex = 0;

      if (!botReply) return;

      addChatMessage({ role: 'bot', content: botReply });
      speak(botReply);
    } catch (error) {
      console.error('Chat API Error:', error);
      const fallback = '後端服務暫時沒有回應，請稍後再試。';
      addChatMessage({ role: 'bot', content: fallback });
      speak(fallback);
    }
  }, [addChatMessage, speak]);

  useEffect(() => {
    handleSendRef.current = handleSend;
  }, [handleSend]);

  const startListening = useCallback(() => {
    if (!window.SpeechRecognition && !window.webkitSpeechRecognition) {
      addChatMessage({ role: 'bot', content: '[系統] 目前瀏覽器不支援語音辨識，建議使用 Google Chrome。' });
      return;
    }

    if (!recognitionRef.current || isListening) return;

    try {
      recognitionRef.current.start();
    } catch (error) {
      console.error('Speech recognition start failed:', error);
      addChatMessage({ role: 'bot', content: `[系統] 語音辨識啟動失敗：${error.message}` });
    }
  }, [addChatMessage, isListening]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop();
    }
  }, [isListening]);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('This browser does not support Web Speech API.');
      return undefined;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'zh-TW';

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      addChatMessage({ role: 'bot', content: `[系統] 語音辨識發生錯誤：${event.error}` });
      setIsListening(false);
    };
    recognition.onresult = (event) => {
      let finalText = '';
      let interimText = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalText += event.results[i][0].transcript;
        } else {
          interimText += event.results[i][0].transcript;
        }
      }

      if (interimText) {
        console.log('[Speech interim]:', interimText);
      }

      if (finalText.trim()) {
        setTranscript(finalText);
        handleSendRef.current?.(finalText);
      }
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.stop();
      clearInterval(mouthIntervalRef.current);
    };
  }, [addChatMessage]);

  return {
    isListening,
    startListening,
    stopListening,
    handleSend,
    transcript,
  };
};
