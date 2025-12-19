import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MagnetometerReading } from '../types';
import { SENSOR_FREQUENCY, BASELINE_FIELD_STRENGTH } from '../constants';
import { Volume2, VolumeX, RefreshCw, Info, Activity, Zap } from 'lucide-react';

interface MetalDetectorProps {
  onNewReading: (reading: MagnetometerReading) => void;
  onCalibrationNeed: (current: number) => void;
}

type AudioMode = 'off' | 'tone' | 'geiger';

export const MetalDetector: React.FC<MetalDetectorProps> = ({ onNewReading, onCalibrationNeed }) => {
  const [isSupported, setIsSupported] = useState<boolean>(true);
  const [isActive, setIsActive] = useState<boolean>(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  const [reading, setReading] = useState<number>(0);
  const [baseline, setBaseline] = useState<number>(0); // Start at 0, user must calibrate
  const [sensitivity, setSensitivity] = useState<number>(75); // Higher default
  const [threshold, setThreshold] = useState<number>(1.5); // Squelch noise (uT)
  const [audioMode, setAudioMode] = useState<AudioMode>('geiger');
  
  // Audio Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const nextClickTimeRef = useRef<number>(0);

  // Sensor Ref
  const sensorRef = useRef<any>(null);
  const demoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Initialize Audio Context
  const initAudio = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
  };

  // Tone Generator (Continuous)
  const updateTone = (intensity: number) => {
    if (!audioContextRef.current) return;

    if (!oscillatorRef.current) {
      const osc = audioContextRef.current.createOscillator();
      const gain = audioContextRef.current.createGain();
      osc.connect(gain);
      gain.connect(audioContextRef.current.destination);
      osc.start();
      oscillatorRef.current = osc;
      gainNodeRef.current = gain;
    }

    const maxFreq = 1200;
    const minFreq = 200;
    const freq = Math.min(minFreq + (intensity * 50), maxFreq);
    const vol = Math.min(intensity * 0.1, 0.5);

    oscillatorRef.current.frequency.setTargetAtTime(freq, audioContextRef.current.currentTime, 0.1);
    gainNodeRef.current!.gain.setTargetAtTime(vol, audioContextRef.current.currentTime, 0.1);
  };

  // Geiger Click Generator
  const updateGeiger = (intensity: number) => {
    // Stop continuous tone if running
    if (oscillatorRef.current) {
      oscillatorRef.current.stop();
      oscillatorRef.current.disconnect();
      oscillatorRef.current = null;
    }

    if (intensity < 0.1) return; // Silence if below threshold

    const ctx = audioContextRef.current;
    if (!ctx) return;

    // Calculate interval based on intensity. Higher intensity = lower interval (faster clicks)
    // Intensity is roughly uT deviation * sensitivity factor
    const clicksPerSecond = Math.max(1, intensity * 2); 
    const interval = 1 / clicksPerSecond;

    if (ctx.currentTime >= nextClickTimeRef.current) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      // Short high pitch click
      osc.frequency.value = 1200;
      osc.type = 'square';
      
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.05);
      
      nextClickTimeRef.current = ctx.currentTime + interval;
    }
  };

  const processReading = (magnitude: number, rawX: number, rawY: number, rawZ: number) => {
    setReading(magnitude);
    
    // Calculate deviation from baseline (tare value)
    // If baseline is 0 (not calibrated), use a default or just raw magnitude
    const effectiveBaseline = baseline === 0 ? BASELINE_FIELD_STRENGTH : baseline;
    const rawDeviation = Math.abs(magnitude - effectiveBaseline);
    
    // Apply Threshold (Squelch)
    const deviation = rawDeviation < threshold ? 0 : rawDeviation;
    
    // Calculate intensity for audio/visuals based on sensitivity
    // Sensitivity 1-100. 
    // At max sens (100), 1uT deviation = high signal.
    // At min sens (1), 100uT deviation = high signal.
    const sensFactor = sensitivity / 20; 
    const signalIntensity = deviation * sensFactor;

    if (isActive) {
      if (audioMode === 'tone') updateTone(signalIntensity);
      if (audioMode === 'geiger') updateGeiger(signalIntensity);
      if (audioMode === 'off' && oscillatorRef.current) {
         oscillatorRef.current.stop();
         oscillatorRef.current = null;
      }
    }

    onNewReading({
      x: rawX,
      y: rawY,
      z: rawZ,
      magnitude,
      timestamp: Date.now()
    });
  };

  // Start/Stop Sensor
  const toggleScan = async () => {
    if (isActive) {
      // STOP
      if (sensorRef.current) sensorRef.current.stop();
      if (demoIntervalRef.current) clearInterval(demoIntervalRef.current);
      if (oscillatorRef.current) {
        oscillatorRef.current.stop();
        oscillatorRef.current = null;
      }
      setIsActive(false);
      return;
    }

    // START
    initAudio();
    setErrorMsg(null);

    if (isDemoMode) {
      startDemo();
      setIsActive(true);
      return;
    }

    if (!('Magnetometer' in window)) {
      setIsSupported(false);
      setErrorMsg("Magnetometer API not supported on this device/browser.");
      return;
    }

    try {
      // Request permissions if needed (experimental)
      if (navigator.permissions) {
        try {
          const result = await navigator.permissions.query({ name: 'magnetometer' as any });
          if (result.state === 'denied') {
            setErrorMsg("Permission denied. Check browser settings.");
            return;
          }
        } catch (e) {
          // Ignore permission query error, just try to start
        }
      }

      const sensor = new window.Magnetometer({ 
        frequency: SENSOR_FREQUENCY, 
        referenceFrame: 'device' 
      });
      
      sensor.addEventListener('reading', () => {
        if (sensor.x == null) return;
        const mag = Math.hypot(sensor.x, sensor.y, sensor.z);
        processReading(mag, sensor.x, sensor.y, sensor.z);
      });

      sensor.addEventListener('error', (event: any) => {
        if (event.error.name === 'NotAllowedError') {
          setErrorMsg("Permission denied. Allow sensor access.");
        } else if (event.error.name === 'NotReadableError') {
          setErrorMsg("Sensor hardware error or not available.");
        } else {
          setErrorMsg(`Sensor Error: ${event.error.message}`);
        }
        setIsActive(false);
      });

      sensor.start();
      sensorRef.current = sensor;
      setIsActive(true);
      
      // Auto-tare on first start if baseline is 0
      if (baseline === 0) {
        setTimeout(() => {
             // We can't easily grab the reading here without ref, but user can press Zero
        }, 500);
      }

    } catch (e: any) {
      console.error(e);
      setErrorMsg(e.message || "Failed to start sensor");
      setIsSupported(false);
    }
  };

  const startDemo = () => {
    let demoVal = BASELINE_FIELD_STRENGTH;
    let t = 0;
    demoIntervalRef.current = setInterval(() => {
      t += 0.1;
      // Simulate walking over metal
      const signal = Math.sin(t) > 0.95 ? Math.random() * 30 : 0;
      const noise = (Math.random() - 0.5) * 0.5;
      demoVal = BASELINE_FIELD_STRENGTH + signal + noise;
      processReading(demoVal, 0, 0, 0);
    }, 1000 / 60);
  };

  const calibrate = () => {
    setBaseline(reading);
    onCalibrationNeed(reading);
  };

  const cycleAudio = () => {
    if (audioMode === 'off') setAudioMode('geiger');
    else if (audioMode === 'geiger') setAudioMode('tone');
    else setAudioMode('off');
  };

  // Calculate percentage for UI
  const deviation = Math.max(0, Math.abs(reading - (baseline || BASELINE_FIELD_STRENGTH)));
  // Max scale varies by sensitivity. High sens = small deviation fills bar.
  // Sens 100 => 20uT fills bar. Sens 1 => 200uT fills bar.
  const maxScale = 200 - (sensitivity * 1.8); 
  const percentage = Math.min((deviation / maxScale) * 100, 100);

  // Color logic
  let ringColor = "#10b981"; // Safe
  if (percentage > 30) ringColor = "#f59e0b"; // Warn
  if (percentage > 70) ringColor = "#ef4444"; // Danger

  return (
    <div className="flex flex-col items-center w-full max-w-md">
      
      {/* Sensor Status Banner */}
      {!isSupported && !isDemoMode && (
        <div className="w-full mb-6 p-4 bg-red-950/30 border border-red-900/50 rounded-lg flex flex-col gap-3">
          <div className="flex items-center gap-3 text-red-400">
            <Info className="w-5 h-5 flex-shrink-0" />
            <span className="font-bold text-sm">HARDWARE NOT DETECTED</span>
          </div>
          <p className="text-xs text-red-300/80 leading-relaxed">
            Your device does not report a Magnetometer via the Web Sensor API. 
            Real metal detection requires hardware support (common on Android Chrome).
          </p>
          <button 
            onClick={() => setIsDemoMode(true)}
            className="w-full py-2 bg-red-900/40 hover:bg-red-900/60 text-red-200 text-xs font-mono border border-red-800 rounded transition-colors"
          >
            ENABLE DEMO / SIMULATION MODE
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="w-full mb-4 p-3 bg-amber-950/40 border border-amber-900/50 rounded text-amber-500 text-xs text-center font-mono">
          {errorMsg}
        </div>
      )}

      {/* Main Display Unit */}
      <div className="relative w-72 h-72 mb-8 flex items-center justify-center">
        {/* Outer Tech Ring */}
        <div className="absolute inset-0 rounded-full border-2 border-gray-800/50"></div>
        <div className="absolute inset-2 rounded-full border border-gray-800/30 border-dashed animate-[spin_10s_linear_infinite]"></div>
        
        {/* Signal Ring */}
        <svg className="absolute inset-0 w-full h-full -rotate-90 drop-shadow-[0_0_15px_rgba(0,0,0,0.5)]">
          {/* Background Track */}
          <circle cx="50%" cy="50%" r="44%" fill="none" stroke="#1f2937" strokeWidth="16" />
          {/* Active Value */}
          <circle
            cx="50%"
            cy="50%"
            r="44%"
            fill="none"
            stroke={isActive ? ringColor : '#374151'}
            strokeWidth="16"
            strokeDasharray="310"
            strokeDashoffset={isActive ? 310 - (310 * percentage) / 100 : 310}
            strokeLinecap="butt"
            className="transition-all duration-75 ease-out"
          />
        </svg>

        {/* Central Readout */}
        <div className="absolute inset-16 bg-[#0a0a0a] rounded-full border border-gray-800 flex flex-col items-center justify-center shadow-[inset_0_2px_10px_rgba(0,0,0,1)] z-10">
          <div className="text-[10px] text-gray-600 font-mono tracking-widest mb-1">FIELD STRENGTH</div>
          <div className={`text-4xl font-mono font-bold tabular-nums tracking-tighter ${isActive ? 'text-white' : 'text-gray-600'}`}>
            {reading.toFixed(1)}
          </div>
          <div className="text-xs text-gray-500 font-bold">µT</div>
          
          <div className="mt-3 flex flex-col items-center">
            <span className="text-[9px] text-cyan-500 font-mono uppercase">Deviation</span>
            <span className={`text-lg font-mono font-bold ${percentage > 5 ? 'text-cyan-400' : 'text-gray-700'}`}>
              {deviation.toFixed(1)}
            </span>
          </div>
        </div>
      </div>

      {/* Control Deck */}
      <div className="w-full bg-gray-900/50 border border-gray-800 p-4 rounded-xl backdrop-blur-sm">
        
        {/* Primary Actions */}
        <div className="flex gap-3 mb-6">
          <button
            onClick={toggleScan}
            className={`flex-1 py-4 rounded-lg font-bold tracking-wider uppercase transition-all flex items-center justify-center gap-2 ${
              isActive 
              ? 'bg-red-500/10 text-red-500 border border-red-500/50 hover:bg-red-500/20 shadow-[0_0_20px_rgba(239,68,68,0.1)]' 
              : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
            }`}
          >
            <Activity className="w-5 h-5" />
            {isActive ? 'Stop Scanning' : 'Power On'}
          </button>
          
          <button
            onClick={calibrate}
            disabled={!isActive}
            className="w-16 rounded-lg bg-gray-800 border border-gray-700 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 flex flex-col items-center justify-center gap-1"
            title="Zero / Tare (Calibrate out Earth field)"
          >
            <RefreshCw className={`w-5 h-5 ${isActive ? 'text-cyan-400' : ''}`} />
            <span className="text-[9px] font-mono">ZERO</span>
          </button>
        </div>

        {/* Secondary Controls */}
        <div className="grid grid-cols-2 gap-4">
          
          {/* Audio Toggle */}
          <button 
            onClick={cycleAudio}
            className="flex items-center justify-between px-3 py-2 bg-black/40 border border-gray-800 rounded hover:border-gray-600 transition-colors"
          >
            <div className="flex items-center gap-2">
              {audioMode === 'off' ? <VolumeX className="w-4 h-4 text-gray-500" /> : <Volume2 className="w-4 h-4 text-cyan-400" />}
              <span className="text-xs font-mono text-gray-300">AUDIO</span>
            </div>
            <span className="text-[10px] font-bold text-cyan-500 bg-cyan-950/50 px-1.5 py-0.5 rounded border border-cyan-900">
              {audioMode.toUpperCase()}
            </span>
          </button>

          {/* Threshold Control */}
          <div className="flex flex-col justify-center px-3 py-2 bg-black/40 border border-gray-800 rounded">
            <div className="flex justify-between items-center mb-1">
              <span className="text-[10px] font-mono text-gray-400">THRESHOLD</span>
              <span className="text-[10px] text-cyan-500">{threshold.toFixed(1)} µT</span>
            </div>
            <input
              type="range"
              min="0"
              max="5"
              step="0.1"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
          </div>

          {/* Sensitivity Slider (Full Width) */}
          <div className="col-span-2 px-3 py-3 bg-black/40 border border-gray-800 rounded">
            <div className="flex justify-between items-end mb-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-yellow-500" />
                <span className="text-xs font-mono text-gray-300">SENSITIVITY GAIN</span>
              </div>
              <span className="text-xs font-bold text-yellow-500">{sensitivity}%</span>
            </div>
            <input
              type="range"
              min="1"
              max="100"
              value={sensitivity}
              onChange={(e) => setSensitivity(Number(e.target.value))}
              className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-yellow-500"
            />
          </div>
        </div>

      </div>
      
      {isDemoMode && (
        <div className="mt-4 text-amber-500 text-[10px] font-mono animate-pulse">
          // DEMO MODE ACTIVE - SIMULATED DATA
        </div>
      )}
    </div>
  );
};