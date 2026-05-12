
export type StationType = 'river' | 'urban';

export enum AlertStatus {
  NORMAL = 'NORMAL',
  WATCH = 'WATCH',
  HEAT = 'HEAT',
  GALE = 'GALE',
  WARNING = 'WARNING',
  ALARM = 'ALARM',
  CRITICAL = 'CRITICAL'
}

export interface Station {
  id: string;
  name: string;
  type: StationType;
  lat: number;
  lng: number;
  token: string;

  // External Integration
  plugfieldDeviceId?: string;
  secondaryNeighborhoods?: string[];
  
  // Thresholds
  rainLimit: number;
  riverLimit: number;
  tempLimit: number;
  windLimit: number;
  humidLimit: number;
  uvLimit: number;
  pressureLimit: number;

  // Current State
  current: {
    rain: number;
    rainAccum1h?: number;
    rainAccum12h?: number;
    riverLevel: number;
    temperature: number;
    humidity: number;
    windSpeed: number;
    windGust: number;
    pressure: number;
    uvIndex: number;
    lastUpdate: string;
  };

  // Historical Rain (Last 24h)
  rainHistory: number[]; 
}

export interface Telemetry {
  id: string;
  stationId: string;
  timestamp: string;
  data: {
    rain: number;
    rainAccum1h?: number;
    rainAccum12h?: number;
    riverLevel: number;
    temperature: number;
    humidity: number;
    windSpeed: number;
    windGust: number;
    pressure: number;
    uvIndex: number;
    rainHistory24h?: number[];
  };
}

export interface SimulationResult {
  riskLevel: 'Baixo' | 'Médio' | 'Alto' | 'Crítico';
  waterLevel: number; // estimated water accumulation in mm
  affectedArea: number; // estimated affected area in %
  timeToFlood: number; // estimated time to flood in hours
}

export interface FloodZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radius: number; // in meters
  riskLevel: 'Baixo' | 'Médio' | 'Alto' | 'Crítico';
  description: string;
}

export interface Contact {
  id: string;
  name: string;
  email: string;
  phone?: string;
}

export interface PlugfieldAuth {
  username?: string;
  password?: string;
  apiKey?: string;
  accessToken?: string;
}
