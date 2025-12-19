import React, { useState, useCallback } from 'react';
import { MetalDetector } from './components/MetalDetector';
import { SignalChart } from './components/SignalChart';
import { AnalysisPanel } from './components/AnalysisPanel';
import { MagnetometerReading, AnalysisResult } from './types';
import { MAX_HISTORY_POINTS, BASELINE_FIELD_STRENGTH } from './constants';
import { analyzeSignal } from './services/geminiService';
import { Compass, Menu } from 'lucide-react';

const App: React.FC = () => {
  const [history, setHistory] = useState<MagnetometerReading[]>([]);
  const [currentReading, setCurrentReading] = useState<MagnetometerReading | null>(null);
  const [baseline, setBaseline] = useState<number>(BASELINE_FIELD_STRENGTH);
  
  // Analysis State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);

  // Callback from MetalDetector component
  const handleNewReading = useCallback((reading: MagnetometerReading) => {
    setCurrentReading(reading);
    setHistory(prev => {
      const newHistory = [...prev, reading];
      if (newHistory.length > MAX_HISTORY_POINTS) {
        return newHistory.slice(newHistory.length - MAX_HISTORY_POINTS);
      }
      return newHistory;
    });
  }, []);

  const handleCalibration = useCallback((val: number) => {
    setBaseline(val);
    setHistory([]); // Clear history on recalibrate for clean chart
    setAnalysisResult(null);
  }, []);

  const runAnalysis = async () => {
    if (!currentReading) return;
    
    setIsAnalyzing(true);
    
    // Calculate simple volatility (std deviation of last 20 pts)
    const recent = history.slice(-20).map(h => h.magnitude);
    const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
    const variance = recent.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / recent.length;
    const volatility = Math.sqrt(variance);

    const result = await analyzeSignal(currentReading.magnitude, baseline, volatility);
    setAnalysisResult(result);
    setIsAnalyzing(false);
  };

  const canAnalyze = !!currentReading && Math.abs(currentReading.magnitude - baseline) > 2;

  return (
    <div className="min-h-screen bg-[#050505] text-gray-200 selection:bg-cyan-500/30 flex flex-col items-center">
      
      {/* Header */}
      <header className="w-full p-4 border-b border-gray-800 flex justify-between items-center bg-[#0a0a0a]/80 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="bg-gradient-to-tr from-cyan-600 to-emerald-500 p-2 rounded-lg">
            <Compass className="w-6 h-6 text-black" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white leading-none">FerroFind <span className="text-cyan-400">Pro</span></h1>
            <p className="text-[10px] text-gray-500 font-mono tracking-wider">MAG SENSOR SUITE</p>
          </div>
        </div>
        <button className="p-2 text-gray-400 hover:text-white transition-colors">
          <Menu className="w-6 h-6" />
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-3xl p-4 flex flex-col items-center gap-6">
        
        <div className="w-full text-center mt-4">
           <h2 className="text-gray-400 text-sm font-mono uppercase tracking-widest mb-1">Status</h2>
           <div className="flex items-center justify-center gap-2">
             <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
             <span className="text-xs font-bold text-emerald-500">SYSTEM ACTIVE</span>
           </div>
        </div>

        {/* Detector Interface */}
        <MetalDetector 
          onNewReading={handleNewReading} 
          onCalibrationNeed={handleCalibration}
        />

        {/* Real-time Graph */}
        <SignalChart data={history} baseline={baseline} />

        {/* AI Analysis */}
        <AnalysisPanel 
          result={analysisResult} 
          loading={isAnalyzing} 
          onAnalyze={runAnalysis}
          canAnalyze={canAnalyze}
        />

        {/* Footer/Disclaimer */}
        <div className="mt-8 text-center px-4 pb-8">
           <p className="text-[10px] text-gray-600 max-w-sm mx-auto">
             Note: Real metal detection requires a device with a Magnetometer sensor (e.g., Android Phones). iOS Safari does not support the raw Magnetometer API.
           </p>
        </div>

      </main>
    </div>
  );
};

export default App;