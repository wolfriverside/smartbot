import { useCallback, useEffect, useRef, useState } from 'react';
import { FaceLandmarker, HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { useAppStore } from '../store/useAppStore';

const nowMs = () => performance.now();

export const useCameraTrack = () => {
  const setEyeCoordinates = useAppStore(state => state.setEyeCoordinates);
  const setEyesClosed = useAppStore(state => state.setEyesClosed);
  const setCameraMetrics = useAppStore(state => state.setCameraMetrics);
  const setIsCameraActive = useAppStore(state => state.setIsCameraActive);

  const faceLandmarkerRef = useRef(null);
  const handLandmarkerRef = useRef(null);
  const streamRef = useRef(null);
  const requestRef = useRef(null);
  const lastVideoTimeRef = useRef(-1);
  const wristHistoryRef = useRef({ left: [], right: [] });
  const lastWaveStateRef = useRef({ left: false, right: false }); // Add this
  const fpsFrameCountRef = useRef(0);
  const lastCoveredTimeRef = useRef(0);
  const lastFpsTimeRef = useRef(0);
  const lastArmHeadTrackTimeRef = useRef(0); // For head tracking throttle
  const canvasRef = useRef(document.createElement('canvas')); // For brightness
  const hiddenVideoRef = useRef(null);

  const [stream, setStream] = useState(null);

  useEffect(() => {
    const initializeModels = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );
        // Face Landmarker (for bounding box, gaze, and expressions)
        if (!faceLandmarkerRef.current) {
          faceLandmarkerRef.current = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
              delegate: "CPU"
            },
            outputFaceBlendshapes: true,
            runningMode: "VIDEO",
            numFaces: 1
          });
        }
        handLandmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 2
        });
      } catch (err) {
        console.error("Failed to initialize MediaPipe models:", err);
      }
    };
    initializeModels();
  }, []);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: true 
      });
      streamRef.current = mediaStream;
      setStream(mediaStream);

      const video = document.createElement("video");
      video.muted = true; // Crucial for programmatic autoplay without user gesture scope
      video.setAttribute('playsinline', '');
      video.srcObject = mediaStream;
      video.playsInline = true;
      video.autoplay = true;
      
      await new Promise((resolve) => {
        video.onloadedmetadata = () => {
          resolve();
        };
      });
      await video.play();

      hiddenVideoRef.current = video;
      lastFpsTimeRef.current = nowMs();
      lastDetectTimeRef.current = 0;
      setIsCameraActive(true);
      useAppStore.getState().setCameraError(null);
      
      requestRef.current = requestAnimationFrame(detectLoop);
    } catch (err) {
      console.error("Camera access denied or failed to initialize:", err);
      useAppStore.getState().setCameraError(err.message || String(err));
      setIsCameraActive(false);
    }
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    cancelAnimationFrame(requestRef.current);
    requestRef.current = null;
    
    if (hiddenVideoRef.current) {
      hiddenVideoRef.current.pause();
      hiddenVideoRef.current.srcObject = null;
      hiddenVideoRef.current = null;
    }

    setIsCameraActive(false);
    setStream(null);
    setEyeCoordinates({ x: 0, y: 0 });
    setEyesClosed(false);
    useAppStore.getState().setLeftWaveAmount(0);
    useAppStore.getState().setRightWaveAmount(0);
    setCameraMetrics(0, 0);
  }, [setCameraMetrics, setEyeCoordinates, setEyesClosed, setIsCameraActive]);

  const lastDetectTimeRef = useRef(0);

  const calculateMetrics = (video) => {
    // ... calculateMetrics content remains same
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = 64;
    canvas.height = 48;
    ctx.drawImage(video, 0, 0, 64, 48);
    const imageData = ctx.getImageData(0, 0, 64, 48);
    const data = imageData.data;
    const pixelCount = 64 * 48;

    let rSum = 0, gSum = 0, bSum = 0;
    for (let i = 0; i < data.length; i += 4) {
      rSum += data[i];
      gSum += data[i+1];
      bSum += data[i+2];
    }
    const rAvg = rSum / pixelCount;
    const gAvg = gSum / pixelCount;
    const bAvg = bSum / pixelCount;
    const brightness = (rAvg + gAvg + bAvg) / 3;

    let similarCount = 0;
    let sqSum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const rDist = data[i] - rAvg;
      const gDist = data[i+1] - gAvg;
      const bDist = data[i+2] - bAvg;
      const distSq = rDist*rDist + gDist*gDist + bDist*bDist;
      
      // If color is very close to the average (distance < roughly 35)
      if (distSq < 1200) {
        similarCount++;
      }
      
      const luma = (data[i] + data[i+1] + data[i+2]) / 3;
      const diff = luma - brightness;
      sqSum += diff * diff;
    }

    const variance = sqSum / pixelCount;
    const contrast = Math.sqrt(Math.max(0, variance));
    const uniformity = Math.round((similarCount / pixelCount) * 100);
    
    return { brightness, contrast, uniformity };
  };

  const detectLoop = () => {
    try {
      const video = hiddenVideoRef.current;
      if (!video || video.readyState < 2 || !faceLandmarkerRef.current || !handLandmarkerRef.current || !useAppStore.getState().isCameraActive) {
        if (useAppStore.getState().isCameraActive) requestRef.current = requestAnimationFrame(detectLoop);
        return;
      }

      // Browsers might aggressive-pause detached videos
      if (video.paused) {
        video.play().catch(e => console.error("Resume play error:", e));
      }

      const now = nowMs();
      
      // THROTTLE: Limit detection to ~15 FPS to prevent main thread blocking!
      // This is crucial because MediaPipe is running synchronously in the main JS thread.
      // Even on an RTX 5060, JS runs on a single CPU core, and running detection at 60 FPS
      // will starve the React UI thread, causing the virtual cat animation to stutter.
      if (now - lastDetectTimeRef.current < 66) {
        if (useAppStore.getState().isCameraActive) requestRef.current = requestAnimationFrame(detectLoop);
        return;
      }
      lastDetectTimeRef.current = now;

      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;
      
      const frameUpdates = {};
      
      // Calculate FPS
      fpsFrameCountRef.current++;
      if (now - lastFpsTimeRef.current >= 1000) {
        const fps = Math.round((fpsFrameCountRef.current * 1000) / (now - lastFpsTimeRef.current));
        frameUpdates.cameraFPS = fps;
        fpsFrameCountRef.current = 0;
        lastFpsTimeRef.current = now;
      }

      // Metrics (Eyelids logic)
      const { brightness, contrast, uniformity } = calculateMetrics(video);
      const normalizedBrightness = (brightness / 255) * 100;
      frameUpdates.cameraBrightness = Math.round(normalizedBrightness);
      frameUpdates.cameraContrast = Math.round(contrast);
      frameUpdates.cameraUniformity = uniformity;
      
      // Covered condition: Extremely dark OR (mostly uniform color block AND low contrast)
      // Tightened thresholds to prevent motion blur from fast waving hands from accidentally triggering it!
      const isCoveredRaw = normalizedBrightness < 10 || (uniformity > 80 && contrast < 10);
      
      if (isCoveredRaw) {
        lastCoveredTimeRef.current = now;
      }
      
      // Debounce: keep eyes closed for 500ms after the cover is removed 
      // to prevent flickering and allow face tracking to stabilize before opening eyes.
      const isRecentlyCovered = (now - lastCoveredTimeRef.current < 500);
      
      let detectedFaces = [];
      if (isCoveredRaw) {
        frameUpdates.eyesClosed = true;
        const currentSmile = useAppStore.getState().smileAmount;
        const targetSmile = 0.0;
        // Face is covered, decay very slowly to hold expression (factor 0.005 ~ 2.3s)
        const factor = targetSmile > currentSmile ? 0.15 : 0.005;
        frameUpdates.smileAmount = currentSmile + (targetSmile - currentSmile) * factor;
      } else {
        frameUpdates.eyesClosed = isRecentlyCovered;
        
        // Face Detection (Eyes following & Smile)
        const faceResults = faceLandmarkerRef.current.detectForVideo(video, now);
        if (faceResults.faceLandmarks && faceResults.faceLandmarks.length > 0) {
          const landmarks = faceResults.faceLandmarks[0];
          
          let minX = 1, minY = 1, maxX = 0, maxY = 0;
          landmarks.forEach(lm => {
            if (lm.x < minX) minX = lm.x;
            if (lm.x > maxX) maxX = lm.x;
            if (lm.y < minY) minY = lm.y;
            if (lm.y > maxY) maxY = lm.y;
          });
          
          detectedFaces.push({
            originX: minX * video.videoWidth,
            originY: minY * video.videoHeight,
            width: (maxX - minX) * video.videoWidth,
            height: (maxY - minY) * video.videoHeight
          });

          const nose = landmarks[1];
          const normalizedX = (nose.x) * 2 - 1;
          const normalizedY = (nose.y) * 2 - 1;
          setEyeCoordinates({ x: -normalizedX, y: normalizedY });

          // Smile Detection via Blendshapes with Smooth LERP
          if (faceResults.faceBlendshapes && faceResults.faceBlendshapes.length > 0) {
            const blendshapes = faceResults.faceBlendshapes[0].categories;
            const smileLeft = blendshapes.find(b => b.categoryName === "mouthSmileLeft")?.score || 0;
            const smileRight = blendshapes.find(b => b.categoryName === "mouthSmileRight")?.score || 0;
            
            const rawSmileScore = (smileLeft + smileRight) / 2;
            const targetSmile = Math.max(0, Math.min(1, (rawSmileScore - 0.2) / 0.4));
            
            const currentSmile = useAppStore.getState().smileAmount;
            // Face is visible. If smiling stops intentionally, decay gracefully (factor 0.12)
            const factor = targetSmile > currentSmile ? 0.15 : 0.12; 
            const newSmile = currentSmile + (targetSmile - currentSmile) * factor;
            frameUpdates.smileAmount = newSmile;
          }
        } else {
          const prev = useAppStore.getState().eyeCoordinates;
          // Slowly reset eye coordinates
          frameUpdates.eyeCoordinates = { x: prev.x * 0.9, y: prev.y * 0.9 };
          
          const currentSmile = useAppStore.getState().smileAmount;
          const targetSmile = 0.0;
          // Face detection lost, decay very slowly to bridge gaps (factor 0.005 ~ 2.3s)
          const factor = targetSmile > currentSmile ? 0.15 : 0.005;
          frameUpdates.smileAmount = currentSmile + (targetSmile - currentSmile) * factor;
        }
      }

      // Hand Detection (Waving logic)
      const handResults = handLandmarkerRef.current.detectForVideo(video, now);
      let detectedHands = [];

      if (handResults.landmarks && handResults.landmarks.length > 0) {
        let leftX = null;
        let rightX = null;

        const isFingerExtended = (hand, tipIdx, pipIdx) => {
          const wrist = hand[0];
          const tip = hand[tipIdx];
          const pip = hand[pipIdx];
          const distTip = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
          const distPip = Math.hypot(pip.x - wrist.x, pip.y - wrist.y);
          return distTip > distPip * 1.2;
        };

        const isOpenPalm = (hand) => {
          let extendedCount = 0;
          if (isFingerExtended(hand, 8, 6)) extendedCount++;
          if (isFingerExtended(hand, 12, 10)) extendedCount++;
          if (isFingerExtended(hand, 16, 14)) extendedCount++;
          if (isFingerExtended(hand, 20, 18)) extendedCount++;
          return extendedCount >= 3;
        };

        const isFist = (hand) => {
          // A fist means all 4 fingers (Index, Middle, Ring, Pinky) are NOT extended
          const indexExt = isFingerExtended(hand, 8, 6);
          const middleExt = isFingerExtended(hand, 12, 10);
          const ringExt = isFingerExtended(hand, 16, 14);
          const pinkyExt = isFingerExtended(hand, 20, 18);
          return !indexExt && !middleExt && !ringExt && !pinkyExt;
        };

        handResults.landmarks.forEach(hand => {
          let minX = 1, minY = 1, maxX = 0, maxY = 0;
          hand.forEach(lm => {
            if (lm.x < minX) minX = lm.x;
            if (lm.x > maxX) maxX = lm.x;
            if (lm.y < minY) minY = lm.y;
            if (lm.y > maxY) maxY = lm.y;
          });
          detectedHands.push({
            originX: minX * video.videoWidth,
            originY: minY * video.videoHeight,
            width: (maxX - minX) * video.videoWidth,
            height: (maxY - minY) * video.videoHeight
          });

          // Only process movement if it's an open palm
          if (isOpenPalm(hand)) {
            const wristX = hand[0].x;
            if (wristX < 0.5) leftX = wristX; // User's right hand (left side)
            else rightX = wristX; // User's left hand (right side)
          }

          // --- ARM FIST TRACKING LOGIC ---
          if (useAppStore.getState().isArmHeadTracking && isFist(hand)) {
             const trackTime = nowMs();
             // Throttle to 100ms (10 FPS) to prevent serial flooding
             if (trackTime - lastArmHeadTrackTimeRef.current > 100) {
               lastArmHeadTrackTimeRef.current = trackTime;
               
               // wrist.x is 0 (left of image) to 1 (right of image)
               // x = 0 -> Base should turn left (e.g. 120)
               // x = 1 -> Base should turn right (e.g. 60)
               const panAngle = Math.round(120 - hand[0].x * 60);
               const clampedPan = Math.max(60, Math.min(120, panAngle));
               
               // wrist.y is 0 (top of image) to 1 (bottom of image)
               // y = 0 -> Wrist Pitch up (e.g. 10)
               // y = 1 -> Wrist Pitch down (e.g. 110)
               const pitchAngle = Math.round(10 + hand[0].y * 100);
               const clampedPitch = Math.max(10, Math.min(110, pitchAngle));

               // Send Pan and Pitch via unified hardware command
               import('../utils/serial').then(({ sendHardwareCommand }) => {
                 sendHardwareCommand('joint', { jointId: 1, angle: clampedPan });
                 // Delay slightly to avoid blocking serial
                 setTimeout(() => {
                   sendHardwareCommand('joint', { jointId: 4, angle: clampedPitch });
                 }, 20);
               }).catch(e => console.error("Fist track command fail:", e));
             }
          }
          // -------------------------------
        });

        const checkWaving = (side, currentX) => {
          const history = wristHistoryRef.current[side];
          const now = nowMs();
          
          if (currentX !== null) {
            history.push({ x: currentX, time: now });
          }
          
          // Remove points older than 1200ms
          while (history.length > 0 && now - history[0].time > 1200) {
            history.shift();
          }
          
          if (history.length > 3) {
            let directionChanges = 0;
            let lastDirection = 0;
            let lastMovementTime = 0;
            
            for (let i = 1; i < history.length; i++) {
              const diff = history[i].x - history[i-1].x;
              if (Math.abs(diff) > 0.03) { // 3% screen width threshold (increased from 1.5% to ignore jitters)
                lastMovementTime = history[i].time;
                const currentDirection = Math.sign(diff);
                if (lastDirection !== 0 && currentDirection !== lastDirection) {
                  directionChanges++;
                }
                lastDirection = currentDirection;
              }
            }
            
            // If the hand hasn't moved significantly in the last 600ms, they stopped waving!
            if (now - lastMovementTime > 600) {
              return false;
            }
            
            // Requires at least 2 direction changes (back and forth) to prevent false triggers on raising hand
            return directionChanges >= 2;
          }
          
          return false;
        };

        const isLeftWaving = checkWaving('left', leftX);
        const isRightWaving = checkWaving('right', rightX);

        // --- Edge detection for hardware triggering ---
        // We trigger the hardware macro exactly once when the user STARTS waving,
        // and we use triggerAction to ensure the virtual cat stays waving for the full
        // duration of the hardware macro, guaranteeing perfect sync!
        if (isLeftWaving && !lastWaveStateRef.current.left) {
          useAppStore.getState().triggerAction('wave_left');
        }
        if (isRightWaving && !lastWaveStateRef.current.right) {
          useAppStore.getState().triggerAction('wave_right');
        }
        lastWaveStateRef.current = { left: isLeftWaving, right: isRightWaving };
        // ----------------------------------------------

        const currentLeft = useAppStore.getState().leftWaveAmount;
        const targetLeft = isLeftWaving ? 1.0 : 0.0;
        // Pose visible, decay/rise extremely fast (factor 0.4) to fight FPS drops
        const factorLeft = targetLeft > currentLeft ? 0.4 : 0.2;
        frameUpdates.leftWaveAmount = currentLeft + (targetLeft - currentLeft) * factorLeft;

        const currentRight = useAppStore.getState().rightWaveAmount;
        const targetRight = isRightWaving ? 1.0 : 0.0;
        const factorRight = targetRight > currentRight ? 0.4 : 0.2;
        frameUpdates.rightWaveAmount = currentRight + (targetRight - currentRight) * factorRight;
      } else {
        // DO NOT clear wristHistoryRef here! 
        // Fast motion blur causes 1-2 frame tracking drops. 
        // By keeping the history, it naturally expires after 1.5s, 
        // allowing the logic to bridge the gap and recognize the wave!
        
        const currentLeft = useAppStore.getState().leftWaveAmount;
        const targetLeft = 0.0;
        // Pose lost, decay fast (factor 0.2)
        const factorLeft = targetLeft > currentLeft ? 0.4 : 0.2;
        frameUpdates.leftWaveAmount = currentLeft + (targetLeft - currentLeft) * factorLeft;
        
        const currentRight = useAppStore.getState().rightWaveAmount;
        const targetRight = 0.0;
        const factorRight = targetRight > currentRight ? 0.4 : 0.2;
        frameUpdates.rightWaveAmount = currentRight + (targetRight - currentRight) * factorRight;
      }

        frameUpdates.visionDetections = { faces: detectedFaces, hands: detectedHands };
        
        // Batch apply all updates to store once per frame
        useAppStore.setState(frameUpdates);
      }

    } catch (e) {
      console.error("Detect loop crashed:", e);
      useAppStore.getState().setCameraError("Loop Error: " + e.message);
    }

    if (useAppStore.getState().isCameraActive) {
      requestRef.current = requestAnimationFrame(detectLoop);
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return { startCamera, stopCamera, stream };
};
