import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAppStore = create(persist((set) => ({
  // Core Avatar State
  mouthOpenness: 0,
  eyeCoordinates: { x: 0, y: 0 },
  leftWaveAmount: 0.0,
  rightWaveAmount: 0.0,
  eyesClosed: false,
  smileAmount: 0.0, // Continuous value from 0.0 to 1.0
  isBotSpeaking: false, // For future TTS/voice output

  // Command State (Parallel logic from chat/UI)
  commandSmileAmount: 0.0,
  commandLeftWaveAmount: 0.0,
  commandRightWaveAmount: 0.0,

  // Sensor & Device State
  micVolume: 0,
  micFrequencyData: new Uint8Array(0),
  isMicActive: false,
  
  cameraFPS: 0,
  cameraBrightness: 100, // 0-100
  cameraContrast: 50,
  cameraUniformity: 0,
  visionDetections: { faces: [], hands: [] },
  isCameraActive: false,
  isArmHeadTracking: false,
  cameraError: null,

  // UI State for city selection
  selectedCity: '',
  setSelectedCity: (city) => set({ selectedCity: city }),

  // 6DOF Arm Configuration State
  armJoints: [
    { id: 1, name: 'Joint 1 (Base)', min: 0, max: 180, current: 90 },
    { id: 2, name: 'Joint 2 (Shoulder)', min: 0, max: 180, current: 90 },
    { id: 3, name: 'Joint 3 (Elbow)', min: 0, max: 180, current: 90 },
    { id: 4, name: 'Joint 4 (Wrist Pitch)', min: 0, max: 180, current: 90 },
    { id: 5, name: 'Joint 5 (Wrist Roll)', min: 0, max: 180, current: 90 },
    { id: 6, name: 'Joint 6 (Wrist Yaw)', min: 0, max: 180, current: 90 },
  ],


  // Conversation & Weather State
  chatHistory: [],
  weatherData: null,

  // Actions
  setMouthOpenness: (val) => set({ mouthOpenness: val }),
  setEyeCoordinates: (coords) => set({ eyeCoordinates: coords }),
  setLeftWaveAmount: (val) => set({ leftWaveAmount: val }),
  setRightWaveAmount: (val) => set({ rightWaveAmount: val }),
  setEyesClosed: (val) => set({ eyesClosed: val }),
  setSmileAmount: (val) => set({ smileAmount: val }),
  setIsBotSpeaking: (val) => set({ isBotSpeaking: val }),
  setIsArmHeadTracking: (val) => set({ isArmHeadTracking: val }),
  setVisionDetections: (data) => set({ visionDetections: data }),
  setCameraError: (err) => set({ cameraError: err }),
  
  setMicData: (volume, freqData) => set({ micVolume: volume, micFrequencyData: freqData }),
  setIsMicActive: (val) => set({ isMicActive: val }),
  
  setCameraMetrics: (fps, brightness) => set({ cameraFPS: fps, cameraBrightness: brightness }),
  setIsCameraActive: (val) => set({ isCameraActive: val }),
  
  toggleDevUI: () => set((state) => ({ showDevUI: !state.showDevUI })),

  // Hardware Connection State
  isSerialConnected: false,
  setIsSerialConnected: (val) => set({ isSerialConnected: val }),

  // Trigger Action Command
  triggerAction: (action, durationMs = 3000) => {
    if (action === 'smile') {
      set({ commandSmileAmount: 1.0 });
      setTimeout(() => set({ commandSmileAmount: 0.0 }), durationMs);
    } else if (action === 'wave' || action === 'wave_left' || action === 'wave_right') {
      const waveDuration = 3100; // Force sync with the shortened (3.1s) Arduino macro
      if (action === 'wave_left') {
        set({ commandLeftWaveAmount: 1.0 });
        setTimeout(() => set({ commandLeftWaveAmount: 0.0 }), waveDuration);
      } else {
        set({ commandRightWaveAmount: 1.0 });
        setTimeout(() => set({ commandRightWaveAmount: 0.0 }), waveDuration);
      }
      
      // 同步觸發實體機器手臂的揮手動作 (W)
      import('../utils/serial').then(({ sendHardwareCommand }) => {
        sendHardwareCommand('macro', { macro: 'W' });
      }).catch(err => console.error("同步硬體揮手失敗:", err));
    }
  },

  // Conversation Actions
  addChatMessage: (message) => set((state) => ({ chatHistory: [...state.chatHistory, message] })),
  setWeatherData: (data) => set({ weatherData: data }),
  
  // Update Arm Joint
  updateArmJoint: (id, field, value) => set((state) => ({
    armJoints: state.armJoints.map(joint => 
      joint.id === id ? { ...joint, [field]: value } : joint
    )
  })),
}), {
  name: 'smartbot-arm-storage', // name of the item in localStorage
  partialize: (state) => ({ armJoints: state.armJoints }), // only save armJoints
}));
