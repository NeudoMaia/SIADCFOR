import { Station, AlertStatus } from './types';

const defaultCurrent = {
  rain: 0,
  riverLevel: 0,
  temperature: 28.0,
  humidity: 70,
  windSpeed: 5.0,
  windGust: 10.0,
  pressure: 1012,
  uvIndex: 5,
  lastUpdate: new Date().toISOString()
};

const createStation = (id: string, name: string, lat: number, lng: number, deviceId: string, secondaryNeighborhoods?: string[]): Station => ({
  id,
  name,
  type: 'urban',
  lat,
  lng,
  token: `TOKEN-${name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}`,
  plugfieldDeviceId: deviceId,
  secondaryNeighborhoods,
  rainLimit: 40,
  riverLimit: 0,
  tempLimit: 36,
  windLimit: 50,
  humidLimit: 15,
  uvLimit: 11,
  pressureLimit: 1020,
  current: { ...defaultCurrent },
  rainHistory: new Array(24).fill(0)
});

export const INITIAL_STATIONS: Station[] = [
  createStation('st-001', 'DEFESA CIVIL - CENTRO', -3.7275, -38.5270, '8642', ['Moura Brasil', 'Praia de Iracema', 'Farias Brito', 'Aldeota', 'Jacarecanga']),
  createStation('st-002', 'DEFESA CIVIL - BENFICA', -3.7431, -38.5401, '9281', ['Fátima', 'José Bonifácio', 'Parquelândia', 'Amadeu Furtado', 'Bom Futuro']),
  createStation('st-003', 'DEFESA CIVIL - CJ ESPERANÇA', -3.8115, -38.5670, '9134', ['Mondubim', 'Aracapé', 'Parque Presidente Vargas', 'Maraponga', 'Prefeito José Walter']),
  createStation('st-004', 'DEFESA CIVIL - GRANJA LISBOA', -3.7915, -38.6045, '9282', ['Bom Jardim', 'Granja Portugal', 'Siqueira', 'Bonsucesso', 'Conjunto Ceará']),
  createStation('st-005', 'DEFESA CIVIL - JANGURUSSU', -3.8340, -38.5140, '9249', ['Messejana', 'Barroso', 'Passaré', 'Parque Dois Irmãos', 'São Bento']),
  createStation('st-006', 'DEFESA CIVIL - MESSEJANA', -3.8270, -38.4980, '9169', ['Paupina', 'Cajazeiras', 'Cambeba', 'Lagoa Redonda', 'Guajeru']),
  createStation('st-007', 'DEFESA CIVIL - MONTESE', -3.7650, -38.5520, '8836', ['Parangaba', 'Itaoca', 'Vila União', 'Bom Futuro', 'Serrinha']),
  createStation('st-008', 'DEFESA CIVIL - MUCURIPE', -3.7240, -38.4770, '9137', ['Vicente Pinzon', 'Cais do Porto', 'Meireles', 'Papicu', 'Varjota']),
  createStation('st-009', 'DEFESA CIVIL - VILA VELHA', -3.7270, -38.5880, '8869', ['Quintino Cunha', 'Jardim Iracema', 'Antônio Bezerra', 'Floresta', 'Padre Andrade']),
  createStation('st-010', 'DEFESA CIVIL-GUARARAPES', -3.7620, -38.4840, '9242', ['Edson Queiroz', 'Luciano Cavalcante', 'Sapiranga', 'Parque Manibura', 'Salinas']),
  createStation('st-011', 'SERVIZI -DEFESA CIVIL - DOM LUSTOSA', -3.7554, -38.5832, '3318', ['Henrique Jorge', 'João XXIII', 'Autran Nunes', 'Pici', 'Bonsucesso'])
];

export const STATUS_CONFIG = {
  [AlertStatus.CRITICAL]: { color: 'bg-red-600', text: 'CRÍTICO', icon: 'AlertOctagon', desc: 'Inundação Iminente' },
  [AlertStatus.ALARM]: { color: 'bg-red-500', text: 'ALERTA', icon: 'Bell', desc: 'Risco Elevado de Enxurrada' },
  [AlertStatus.WARNING]: { color: 'bg-orange-500', text: 'AVISO', icon: 'AlertTriangle', desc: 'Chuva Forte' },
  [AlertStatus.GALE]: { color: 'bg-purple-600', text: 'VENDAVAL', icon: 'Wind', desc: 'Rajadas Fortes de Vento' },
  [AlertStatus.HEAT]: { color: 'bg-orange-600', text: 'CALOR', icon: 'ThermometerSun', desc: 'Temperatura Elevada' },
  [AlertStatus.WATCH]: { color: 'bg-blue-600', text: 'VIGILÂNCIA', icon: 'Eye', desc: 'Solo Saturado' },
  [AlertStatus.NORMAL]: { color: 'bg-green-600', text: 'NORMAL', icon: 'CheckCircle', desc: 'Condições Seguras' },
};
