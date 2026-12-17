/**
 * config.js
 * Configurações globais, endpoints das APIs públicas (IBGE e Open-Meteo),
 * metadados de fallback das capitais brasileiras e mapeamento WMO.
 */

window.PrevisaoApp = window.PrevisaoApp || {};

window.PrevisaoApp.Config = {
  // Endpoints oficiais
  IBGE_ESTADOS_URL: "https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome",
  IBGE_MUNICIPIOS_URL: (ufIdOrSigla) =>
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${encodeURIComponent(ufIdOrSigla)}/municipios?orderBy=nome`,
  IBGE_MALHA_BR_ESTADOS_URL:
    "https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=UF",
  OPEN_METEO_GEOCODING_URL: "https://geocoding-api.open-meteo.com/v1/search",
  OPEN_METEO_FORECAST_URL: "https://api.open-meteo.com/v1/forecast",
  NOMINATIM_REVERSE_URL: "https://nominatim.openstreetmap.org/reverse",

  // Visão inicial do mapa 3D focado no Brasil
  BRAZIL_DEFAULT_VIEW: {
    center: [-52.8, -14.8],
    zoom: 3.65,
    pitch: 40,
    bearing: -6
  },

  // Limites suaves para manter a navegação centrada no Brasil e entorno imediato
  BRAZIL_MAX_BOUNDS: [
    [-85.0, -40.0],
    [-22.0, 12.0]
  ],

  // Capitais e coordenadas aproximadas (fallback seguro)
  STATE_CAPITALS: {
    AC: { capital: "Rio Branco", lat: -9.97499, lon: -67.8243 },
    AL: { capital: "Maceió", lat: -9.66599, lon: -35.735 },
    AP: { capital: "Macapá", lat: 0.03493, lon: -51.0694 },
    AM: { capital: "Manaus", lat: -3.11903, lon: -60.0217 },
    BA: { capital: "Salvador", lat: -12.9714, lon: -38.5014 },
    CE: { capital: "Fortaleza", lat: -3.73186, lon: -38.5267 },
    DF: { capital: "Brasília", lat: -15.7939, lon: -47.8828 },
    ES: { capital: "Vitória", lat: -20.3155, lon: -40.3128 },
    GO: { capital: "Goiânia", lat: -16.6869, lon: -49.2648 },
    MA: { capital: "São Luís", lat: -2.53073, lon: -44.3068 },
    MT: { capital: "Cuiabá", lat: -15.6014, lon: -56.0979 },
    MS: { capital: "Campo Grande", lat: -20.4697, lon: -54.6201 },
    MG: { capital: "Belo Horizonte", lat: -19.9167, lon: -43.9345 },
    PA: { capital: "Belém", lat: -1.45583, lon: -48.5044 },
    PB: { capital: "João Pessoa", lat: -7.1195, lon: -34.845 },
    PR: { capital: "Curitiba", lat: -25.4284, lon: -49.2733 },
    PE: { capital: "Recife", lat: -8.04756, lon: -34.877 },
    PI: { capital: "Teresina", lat: -5.08921, lon: -42.8016 },
    RJ: { capital: "Rio de Janeiro", lat: -22.9068, lon: -43.1729 },
    RN: { capital: "Natal", lat: -5.79448, lon: -35.211 },
    RS: { capital: "Porto Alegre", lat: -30.0346, lon: -51.2177 },
    RO: { capital: "Porto Velho", lat: -8.76116, lon: -63.9004 },
    RR: { capital: "Boa Vista", lat: 2.82351, lon: -60.6758 },
    SC: { capital: "Florianópolis", lat: -27.5954, lon: -48.548 },
    SP: { capital: "São Paulo", lat: -23.5505, lon: -46.6333 },
    SE: { capital: "Aracaju", lat: -10.9472, lon: -37.0731 },
    TO: { capital: "Palmas", lat: -10.184, lon: -48.3336 }
  },

  // Mapeamento dos códigos meteorológicos WMO (Open-Meteo) para português e tipo visual
  WMO_CODES: {
    0: { label: "Ensolarado (céu limpo)", type: "sunny" },
    1: { label: "Predominantemente ensolarado", type: "sunny" },
    2: { label: "Parcialmente nublado", type: "cloudy" },
    3: { label: "Nublado", type: "cloudy" },
    45: { label: "Neblina", type: "cloudy" },
    48: { label: "Nevoeiro com geada", type: "cloudy" },
    51: { label: "Garoa leve", type: "rain" },
    53: { label: "Garoa moderada", type: "rain" },
    55: { label: "Garoa intensa", type: "rain" },
    56: { label: "Garoa congelante leve", type: "rain" },
    57: { label: "Garoa congelante intensa", type: "rain" },
    61: { label: "Chuva leve", type: "rain" },
    63: { label: "Chuva moderada", type: "rain" },
    65: { label: "Chuva forte", type: "rain" },
    66: { label: "Chuva congelante leve", type: "rain" },
    67: { label: "Chuva congelante forte", type: "rain" },
    71: { label: "Neve leve", type: "cloudy" },
    73: { label: "Neve moderada", type: "cloudy" },
    75: { label: "Neve forte", type: "cloudy" },
    80: { label: "Pancadas de chuva leves", type: "rain" },
    81: { label: "Pancadas de chuva moderadas", type: "rain" },
    82: { label: "Pancadas de chuva violentas", type: "storm" },
    95: { label: "Tempestade com trovoadas", type: "storm" },
    96: { label: "Tempestade com granizo leve", type: "storm" },
    99: { label: "Tempestade com granizo forte", type: "storm" }
  }
};
