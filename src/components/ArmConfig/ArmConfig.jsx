import { useRef, useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import './ArmConfig.css';
import { connectSerial, sendHardwareCommand } from '../../utils/serial';

const ArmConfig = () => {
  const [isExpanded, setIsExpanded] = useState(false);
  const armJoints = useAppStore(state => state.armJoints);
  const updateArmJoint = useAppStore(state => state.updateArmJoint);

  const handleMinChange = (id, e) => {
    let val = parseInt(e.target.value, 10);
    if (isNaN(val)) val = 0;
    updateArmJoint(id, 'min', val);
  };

  const handleMaxChange = (id, e) => {
    let val = parseInt(e.target.value, 10);
    if (isNaN(val)) val = 180;
    updateArmJoint(id, 'max', val);
  };

  const lastSendTimeRef = useRef(0);
  const pendingUpdateRef = useRef(null);

  const handleHardwareCommand = (id, val) => {
    sendHardwareCommand('joint', { jointId: id, angle: val });
  };

  const handleCurrentChange = (id, e) => {
    let val = parseInt(e.target.value, 10);
    if (isNaN(val)) val = 90;
    
    // Constrain to min and max
    const joint = armJoints.find(j => j.id === id);
    if (val < joint.min) val = joint.min;
    if (val > joint.max) val = joint.max;
    
    updateArmJoint(id, 'current', val);

    // Throttle: 最多每 50 毫秒發送一次 (即每秒 20 次)，避免塞爆後端
    const now = Date.now();
    if (now - lastSendTimeRef.current > 50) {
      lastSendTimeRef.current = now;
      handleHardwareCommand(id, val);
    } else {
      if (pendingUpdateRef.current) clearTimeout(pendingUpdateRef.current);
      pendingUpdateRef.current = setTimeout(() => {
        lastSendTimeRef.current = Date.now();
        handleHardwareCommand(id, val);
      }, 50);
    }
  };

  const executeMacro = (macro) => {
    if (macro === 'C') {
      armJoints.forEach(joint => {
        // Joint 2 回歸 25 度，Joint 3 回歸 0 度，其餘 90 度
        const target = (joint.id === 2) ? 25 : ((joint.id === 3) ? 0 : 90);
        updateArmJoint(joint.id, 'current', target);
      });
    }

    sendHardwareCommand('macro', { macro });
  };

  const isArmHeadTracking = useAppStore(state => state.isArmHeadTracking);
  const setIsArmHeadTracking = useAppStore(state => state.setIsArmHeadTracking);
  const isSerialConnected = useAppStore(state => state.isSerialConnected);

  return (
    <div className="control-card arm-config-card">
      <div 
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: isExpanded ? '1rem' : '0', cursor: 'pointer' }}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <h3 style={{ margin: 0 }}>6DOF Arm Configuration</h3>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {isExpanded && (
            <>
              <button 
                style={{ padding: '0.2rem 0.5rem', background: isArmHeadTracking ? '#ef4444' : '#f59e0b', border: 'none', borderRadius: '4px', color: 'white', cursor: 'pointer' }} 
                onClick={(e) => { e.stopPropagation(); setIsArmHeadTracking(!isArmHeadTracking); }}
              >
                {isArmHeadTracking ? 'Stop Head Track' : 'Start Head Track'}
              </button>
              <button 
                style={{ padding: '0.2rem 0.5rem', background: isSerialConnected ? '#10b981' : '#6366f1', border: 'none', borderRadius: '4px', color: 'white', cursor: 'pointer' }} 
                onClick={(e) => { 
                  e.stopPropagation(); 
                  if (!isSerialConnected) connectSerial(); 
                }}
              >
                {isSerialConnected ? 'USB Connected' : 'Connect USB'}
              </button>
              <button style={{ padding: '0.2rem 0.5rem', background: '#3b82f6', border: 'none', borderRadius: '4px', color: 'white', cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); executeMacro('C'); }}>Center All</button>
              <button style={{ padding: '0.2rem 0.5rem', background: '#10b981', border: 'none', borderRadius: '4px', color: 'white', cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); executeMacro('W'); }}>Wave Demo</button>
            </>
          )}
          <span>{isExpanded ? '▼' : '▲'}</span>
        </div>
      </div>
      {isExpanded && (
        <div className="arm-config-table-container">
          <table className="arm-config-table">
          <thead>
            <tr>
              <th>Joint</th>
              <th>Min (deg)</th>
              <th>Max (deg)</th>
              <th>Current Angle</th>
            </tr>
          </thead>
          <tbody>
            {armJoints.map(joint => (
              <tr key={joint.id}>
                <td className="joint-name">{joint.name}</td>
                <td>
                  <input 
                    type="number" 
                    className="angle-input" 
                    value={joint.min} 
                    onChange={(e) => handleMinChange(joint.id, e)} 
                  />
                </td>
                <td>
                  <input 
                    type="number" 
                    className="angle-input" 
                    value={joint.max} 
                    onChange={(e) => handleMaxChange(joint.id, e)} 
                  />
                </td>
                <td className="current-cell">
                  <input 
                    type="range" 
                    className="angle-slider" 
                    min={joint.min} 
                    max={joint.max} 
                    value={joint.current} 
                    onChange={(e) => handleCurrentChange(joint.id, e)} 
                  />
                  <input 
                    type="number" 
                    className="angle-input current-input" 
                    value={joint.current} 
                    onChange={(e) => handleCurrentChange(joint.id, e)} 
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
};

export default ArmConfig;
