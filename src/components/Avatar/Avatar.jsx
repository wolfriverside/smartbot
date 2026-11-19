import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import './Avatar.css';

const Avatar = () => {
  const mouthOpenness = useAppStore(state => state.mouthOpenness);
  const eyeCoordinates = useAppStore(state => state.eyeCoordinates);
  const eyesClosed = useAppStore(state => state.eyesClosed);
  const smileAmountRaw = useAppStore(state => state.smileAmount);
  const leftWaveAmountRaw = useAppStore(state => state.leftWaveAmount);
  const rightWaveAmountRaw = useAppStore(state => state.rightWaveAmount);
  
  const commandSmileAmount = useAppStore(state => state.commandSmileAmount);
  const commandLeftWaveAmount = useAppStore(state => state.commandLeftWaveAmount);
  const commandRightWaveAmount = useAppStore(state => state.commandRightWaveAmount);
  const triggerAction = useAppStore(state => state.triggerAction);

  // Merge Sensor and Command logic
  const smileAmount = Math.max(smileAmountRaw, commandSmileAmount);
  const leftWaveAmount = Math.max(leftWaveAmountRaw, commandLeftWaveAmount);
  const rightWaveAmount = Math.max(rightWaveAmountRaw, commandRightWaveAmount);

  const [time, setTime] = useState(0);
  const isWavingActive = leftWaveAmount > 0.01 || rightWaveAmount > 0.01;
  const phaseRef = useRef(0);
  const lastTimeRef = useRef(0);
  const [isBlinking, setIsBlinking] = useState(false);

  // Idle Blinking Logic
  useEffect(() => {
    let timeoutId;
    const scheduleNextBlink = () => {
      timeoutId = setTimeout(() => {
        setIsBlinking(true);
        setTimeout(() => {
          setIsBlinking(false);
          scheduleNextBlink();
        }, 150); // Blink duration 150ms
      }, Math.random() * 3000 + 12000); // Interval between 12 to 15 seconds
    };
    scheduleNextBlink();
    return () => clearTimeout(timeoutId);
  }, []);

  // Calculate Blink from Smile
  // Eyelid closes fully when smileAmount reaches 0.33.
  const smileBlink = Math.min(1, smileAmount * 3);
  const combinedEyesClosed = eyesClosed || isBlinking;
  const eyelidScaleY = Math.max(combinedEyesClosed ? 1 : 0, smileBlink);
  // Laughing > < eyes trigger when smileAmount reaches 0.5.
  const showLaughing = smileAmount >= 0.5;

  useEffect(() => {
    if (!isWavingActive) return;
    
    let frameId;
    lastTimeRef.current = performance.now();
    
    const tick = (now) => {
      const dt = Math.min(now - lastTimeRef.current, 100); // Cap dt to 100ms (10 FPS) instead of 50ms to prevent slow-motion on heavy loads
      lastTimeRef.current = now;
      
      // Speed up waving when smiling
      const currentSmileRaw = useAppStore.getState().smileAmount;
      const currentSmileCommand = useAppStore.getState().commandSmileAmount;
      const currentSmile = Math.max(currentSmileRaw, currentSmileCommand);
      const speedMultiplier = 1 + (currentSmile * 1.5); // Up to 2.5x speed when fully smiling
      
      phaseRef.current += (dt / 150) * speedMultiplier;
      setTime(phaseRef.current);
      
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isWavingActive]);

  // Restrict pupil movement to stay within the eyeball
  // Eyeball r=25, Pupil r=12. Max distance = 25 - 12 = 13.
  const maxPupilDist = 13;
  let pupilOffsetX = eyeCoordinates.x * 15;
  let pupilOffsetY = eyeCoordinates.y * 15;
  const pupilDist = Math.sqrt(pupilOffsetX * pupilOffsetX + pupilOffsetY * pupilOffsetY);
  if (pupilDist > maxPupilDist) {
    pupilOffsetX = (pupilOffsetX / pupilDist) * maxPupilDist;
    pupilOffsetY = (pupilOffsetY / pupilDist) * maxPupilDist;
  }
  
  // -- Morph Calculations --
  
  // Mouth bezier control points
  // Base Y is 160. Smile lifts corners higher to 145 to keep the mouth centered.
  const mouthY = 160 - (smileAmount * 15);
  
  // When smiling, speaking mainly affects the UPPER lip, not dragging the chin down!
  const normalOpenOffset = mouthOpenness * 15;
  const smileOpenOffset = mouthOpenness * 5; // Much smaller bottom expansion when smiling
  const openOffset = (1 - smileAmount) * (5 + normalOpenOffset) + (smileAmount * smileOpenOffset);
  
  // Upper lip curve: 160 -> 145 (curves UPWARDS when smiling and speaking)
  const upperQY = 160 - (smileAmount * 15) - (mouthOpenness * (5 + smileAmount * 10)); 
  
  // Lower lip curve: 165 -> 195 (less deep than before to leave chin space)
  const baseLowerQY = 165 + (smileAmount * 30); 
  const lowerQY = baseLowerQY + openOffset; 

  const mouthPathD = `M 90 ${mouthY} Q 120 ${upperQY} 150 ${mouthY} Q 120 ${lowerQY} 90 ${mouthY}`;

  // 3. Procedural Hand Animation (Continuous waving)
  // Replaced with Articulated Arms (Rendered in SVG)
  
  // Wobble damping: use a power curve so wobble fades out smoothly when dropping,
  // without creating a rigid dead-zone that makes the initial wave feel unresponsive.
  const leftWobbleAmount = Math.pow(leftWaveAmount, 1.5);
  const rightWobbleAmount = Math.pow(rightWaveAmount, 1.5);
  const leftBaseAngle = leftWaveAmount * 130;
  const rightBaseAngle = -rightWaveAmount * 130;

  const handleAvatarClick = () => {
    // Randomly choose between smiling and waving
    if (Math.random() > 0.5) {
      triggerAction('smile', 2500);
    } else {
      triggerAction('wave', 3100);
    }
  };

  return (
    <div className="avatar-container">
      <svg 
        className="avatar-svg" 
        viewBox="-20 -20 280 280" 
        xmlns="http://www.w3.org/2000/svg"
      >
        <g onClick={handleAvatarClick} style={{ cursor: 'pointer' }}>
          {/* --- Left Hand Group --- */}
        {/* Left Hand Trajectory (Waving) */}
        {leftWaveAmount > 0.1 && (
          [1, 2, 3, 4].map(i => (
            <g key={`left-ghost-${i}`} style={{ 
              transform: `translate(40px, 110px) rotate(${leftBaseAngle + Math.sin(time - i * 0.8) * 30 * leftWobbleAmount}deg)`, 
              transformOrigin: '0px 0px',
              opacity: 0.5 - i * 0.1 // Fades out: 0.4, 0.3, 0.2, 0.1
            }}>
              <circle cx="0" cy="50" r={20 - i * 3} fill="#4A5568" />
            </g>
          ))
        )}
        
        {/* Left Hand (Main) */}
        <g style={{ 
          transform: `translate(40px, 110px) rotate(${leftBaseAngle + Math.sin(time) * 20 * leftWobbleAmount}deg)`, 
          transformOrigin: '0px 0px' 
        }}>
          <circle cx="0" cy="50" r="20" fill="#2D3748" />
        </g>
        
        {/* --- Right Hand Group --- */}
        {/* Right Hand Trajectory (Waving) */}
        {rightWaveAmount > 0.1 && (
          [1, 2, 3, 4].map(i => (
            <g key={`right-ghost-${i}`} style={{ 
              transform: `translate(200px, 110px) rotate(${rightBaseAngle + Math.sin(time - i * 0.8) * 30 * rightWobbleAmount}deg)`, 
              transformOrigin: '0px 0px',
              opacity: 0.5 - i * 0.1
            }}>
              <circle cx="0" cy="50" r={20 - i * 3} fill="#4A5568" />
            </g>
          ))
        )}
        
        {/* Right Hand (Main) */}
        <g style={{ 
          transform: `translate(200px, 110px) rotate(${rightBaseAngle + Math.sin(time) * 20 * rightWobbleAmount}deg)`, 
          transformOrigin: '0px 0px' 
        }}>
          <circle cx="0" cy="50" r="20" fill="#2D3748" />
        </g>

        {/* Head */}
        <rect x="40" y="40" width="160" height="160" rx="40" fill="#2D3748" />

        {/* --- Left Eye --- */}
        <g>
          {/* Normal Eye (Hidden when eyelidScaleY is 1) */}
          <circle cx="90" cy="100" r="25" fill="#E2E8F0" />
          <circle 
            cx="90" cy="100" r="12" fill="#1A202C" 
            style={{ 
              transform: `translate(${pupilOffsetX}px, ${pupilOffsetY}px)`, 
              transformOrigin: '90px 100px',
              transition: 'transform 0.1s ease-out'
            }}
          />

          {/* Eyelid (Closes first) */}
          <rect 
            className="eyelid"
            x="60" y="70" width="60" height="60" fill="#2D3748" 
            style={{ 
              transform: `scaleY(${eyelidScaleY})`, 
              transformOrigin: '90px 70px',
              transition: 'transform 0.05s ease-out'
            }}
          />

          {/* Laughing Eye: > (Fades in on top of closed eyelid) */}
          <g style={{ 
            opacity: showLaughing ? 1 : 0,
            transition: 'opacity 0.1s ease-in-out'
          }}>
            <path 
              d="M 78 85 L 102 100 L 78 115" 
              fill="none" 
              stroke="#1A202C" 
              strokeWidth="8" 
              strokeLinecap="round" 
              strokeLinejoin="round" 
            />
          </g>
        </g>

        {/* --- Right Eye --- */}
        <g>
          {/* Normal Eye (Hidden when eyelidScaleY is 1) */}
          <circle cx="150" cy="100" r="25" fill="#E2E8F0" />
          <circle 
            cx="150" cy="100" r="12" fill="#1A202C" 
            style={{ 
              transform: `translate(${pupilOffsetX}px, ${pupilOffsetY}px)`, 
              transformOrigin: '150px 100px',
              transition: 'transform 0.1s ease-out'
            }}
          />

          {/* Eyelid (Closes first) */}
          <rect 
            className="eyelid"
            x="120" y="70" width="60" height="60" fill="#2D3748" 
            style={{ 
              transform: `scaleY(${eyelidScaleY})`, 
              transformOrigin: '150px 70px',
              transition: 'transform 0.05s ease-out'
            }}
          />

          {/* Laughing Eye: < (Fades in on top of closed eyelid) */}
          <g style={{ 
            opacity: showLaughing ? 1 : 0,
            transition: 'opacity 0.1s ease-in-out'
          }}>
            <path 
              d="M 162 85 L 138 100 L 162 115" 
              fill="none" 
              stroke="#1A202C" 
              strokeWidth="8" 
              strokeLinecap="round" 
              strokeLinejoin="round" 
            />
          </g>
        </g>

        {/* --- Mouth --- */}
        {/* We use a single continuous bezier path that morphs shapes */}
        <path 
          d={mouthPathD}
          fill="#FC8181" 
          stroke="#1A202C"
          strokeWidth="3"
        />
        </g>
      </svg>
    </div>
  );
};

export default Avatar;
