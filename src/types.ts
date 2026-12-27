export interface FrequencyRange {
  min: number;
  max: number;
  label: string;
  description: string;
}

export type GeologicModality = "Sísmica" | "Gravimétrica" | "Electromagnética" | "Satelital";

export interface GeoSensorData {
  timestamp: string;
  seismic: number;
  gravimetric: number;
  electromagnetic: number;
  satelliteDepth: number;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface PrivacyLog {
  timestamp: string;
  action: string;
  status: "Éxito" | "Filtrado" | "Purgado";
  details: string;
}

export interface CognitiveAnalysisResponse {
  analysis: string;
  sources: GroundingSource[];
  anonymizationLog: {
    timestamp: string;
    action: string;
    sanitizationLog: { type: string; status: string }[];
    objectiveEcho: string;
  };
}

export interface GeologicLayer {
  name: string;
  depthStart: number;
  depthEnd: number;
  density: number;
  conductivity: number;
  biomarkerLevel: number; // pepilline biomarker trace
  color: string;
}
