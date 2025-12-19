import React from 'react';
import { AnalysisResult } from '../types';
import { Sparkles, Pickaxe, AlertTriangle, CheckCircle } from 'lucide-react';

interface AnalysisPanelProps {
  result: AnalysisResult | null;
  loading: boolean;
  onAnalyze: () => void;
  canAnalyze: boolean;
}

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ result, loading, onAnalyze, canAnalyze }) => {
  return (
    <div className="mt-6 bg-gray-900 border border-gray-800 rounded-xl p-4 w-full max-w-md shadow-lg shadow-cyan-900/10">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-cyan-400 font-bold flex items-center gap-2">
          <Sparkles className="w-5 h-5" />
          AI Signal Analyst
        </h3>
        <button
          onClick={onAnalyze}
          disabled={loading || !canAnalyze}
          className={`px-4 py-2 rounded-lg font-semibold text-sm transition-all duration-300 flex items-center gap-2
            ${loading 
              ? 'bg-gray-700 text-gray-400 cursor-not-allowed' 
              : !canAnalyze 
                ? 'bg-gray-800 text-gray-500 cursor-not-allowed opacity-50'
                : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-[0_0_15px_rgba(8,145,178,0.5)]'
            }`}
        >
          {loading ? 'Analyzing...' : 'Analyze Signal'}
        </button>
      </div>

      {!result && !loading && (
        <div className="text-gray-500 text-sm italic p-4 text-center border-t border-gray-800/50">
          Hold device steady over target and click Analyze to identify potential objects using Gemini AI.
        </div>
      )}

      {result && !loading && (
        <div className="animate-fade-in space-y-3">
          <div className="flex items-center justify-between border-b border-gray-800 pb-2">
            <span className="text-xl font-bold text-white">{result.title}</span>
            <span className={`px-2 py-0.5 rounded text-xs font-mono border ${
              result.probability === 'High' ? 'border-green-500 text-green-500' :
              result.probability === 'Medium' ? 'border-yellow-500 text-yellow-500' :
              'border-gray-500 text-gray-500'
            }`}>
              {result.probability} CONFIDENCE
            </span>
          </div>
          
          <div className="p-3 bg-gray-950 rounded-lg border border-gray-800">
            <p className="text-gray-300 text-sm leading-relaxed">{result.description}</p>
          </div>

          <div className="flex items-start gap-3 mt-2 text-sm text-cyan-200 bg-cyan-950/30 p-3 rounded-lg border border-cyan-900/50">
            <Pickaxe className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>{result.advice}</span>
          </div>
        </div>
      )}
    </div>
  );
};