export interface MagnetometerReading {
  x: number;
  y: number;
  z: number;
  magnitude: number;
  timestamp: number;
}

export interface AnalysisResult {
  title: string;
  probability: string;
  description: string;
  advice: string;
}

// Extend Window interface for Generic Sensor API
declare global {
  interface Window {
    Magnetometer?: any;
  }
}
