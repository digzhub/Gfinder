import { GoogleGenAI, Type, SchemaType } from "@google/genai";
import { GEMINI_MODEL } from '../constants';
import { AnalysisResult } from '../types';

// Initialize Gemini Client
// IMPORTANT: The API key must be available in process.env.API_KEY
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const analyzeSignal = async (
  peakStrength: number, 
  baseline: number, 
  volatility: number
): Promise<AnalysisResult> => {
  try {
    const deviation = peakStrength - baseline;
    
    const prompt = `
      You are an expert metal detectorist and geologist. 
      Analyze the following magnetic field data to suggest what object might be buried or nearby.
      
      Data:
      - Magnetic Field Strength: ${peakStrength.toFixed(2)} µT
      - Calibrated Baseline: ${baseline.toFixed(2)} µT
      - Deviation: ${deviation.toFixed(2)} µT
      - Volatility (Standard Deviation): ${volatility.toFixed(2)}
      
      The user is scanning with a mobile magnetometer.
      
      Provide a structured analysis. Be realistic but fun.
      Small deviations (< 5 µT) might be nails or small debris.
      Medium deviations (5-20 µT) could be coins, jewelry, or pipes.
      Large deviations (> 20 µT) are large iron objects, electronics, or magnetic interference.
    `;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Short title of the potential object" },
            probability: { type: Type.STRING, description: "Confidence level (Low, Medium, High)" },
            description: { type: Type.STRING, description: "Brief explanation of why this conclusion was reached" },
            advice: { type: Type.STRING, description: "Advice on how to dig or verify" }
          },
          required: ["title", "probability", "description", "advice"]
        }
      }
    });

    const text = response.text;
    if (!text) {
      throw new Error("No response from AI");
    }

    return JSON.parse(text) as AnalysisResult;

  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    return {
      title: "Analysis Failed",
      probability: "Unknown",
      description: "Could not analyze the signal at this time.",
      advice: "Try scanning again closer to the object."
    };
  }
};