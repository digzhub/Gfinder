import React from 'react';
import { AreaChart, Area, YAxis, ResponsiveContainer } from 'recharts';
import { MagnetometerReading } from '../types';

interface SignalChartProps {
  data: MagnetometerReading[];
  baseline: number;
}

export const SignalChart: React.FC<SignalChartProps> = ({ data, baseline }) => {
  // Normalize data for display relative to baseline
  const chartData = data.map(d => ({
    ...d,
    displayVal: Math.abs(d.magnitude - baseline)
  }));

  return (
    <div className="h-32 w-full max-w-md bg-black/40 rounded-lg overflow-hidden border border-gray-800 relative">
      <div className="absolute top-2 left-2 text-xs text-gray-500 z-10 font-mono">SIGNAL HISTORY</div>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id="colorMag" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.8}/>
              <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <YAxis hide domain={['auto', 'auto']} />
          <Area 
            type="monotone" 
            dataKey="displayVal" 
            stroke="#06b6d4" 
            strokeWidth={2}
            fillOpacity={1} 
            fill="url(#colorMag)" 
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
      
      {/* Grid lines overlay */}
      <div className="absolute inset-0 pointer-events-none" 
           style={{
             backgroundImage: 'linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px)',
             backgroundSize: '20px 20px'
           }}>
      </div>
    </div>
  );
};