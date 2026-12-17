/**
 * api.js
 * Camada de integração com as APIs públicas:
 * - IBGE Localidades (estados e municípios)
 * - IBGE Malhas GeoJSON (contornos dos estados do Brasil)
 * - Open-Meteo Geocoding (latitude/longitude da cidade)
 * - Open-Meteo Forecast (previsão atual e próximos 7 dias)
 * - Nominatim Reverse Geocoding (identificação amigável da cidade ao clicar no mapa)
 */

window.PrevisaoApp = window.PrevisaoApp || {};

window.PrevisaoApp.API = (function () {
  const { Config } = window.PrevisaoApp;

  const cache = {
    states: null,
    citiesByState: new Map(),
    brazilGeoJSON: null
  };

  async function fetchJson(url, timeoutMs = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (err) {
      if (err.name === "AbortError") {
        throw new Error("A consulta demorou mais do que o esperado. Verifique sua conexão e tente novamente.");
      }
      throw new Error("Não foi possível se conectar ao serviço de dados. Verifique sua internet e tente novamente.");
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Normaliza texto removendo acentos para comparação robusta entre IBGE e Open-Meteo.
   */
  function normalizeText(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  async function getStates() {
    if (cache.states) return cache.states;
    const data = await fetchJson(Config.IBGE_ESTADOS_URL);
    cache.states = data.map((uf) => ({
      id: Number(uf.id),
      sigla: uf.sigla,
      nome: uf.nome
    }));
    return cache.states;
  }

  async function getCitiesByState(ufSigla) {
    if (cache.citiesByState.has(ufSigla)) {
      return cache.citiesByState.get(ufSigla);
    }
    const data = await fetchJson(Config.IBGE_MUNICIPIOS_URL(ufSigla));
    const cities = data.map((m) => ({
      id: Number(m.id),
      nome: m.nome
    }));
    cache.citiesByState.set(ufSigla, cities);
    return cities;
  }

  async function getBrazilStatesGeoJSON(statesList) {
    if (cache.brazilGeoJSON) return cache.brazilGeoJSON;

    const geojson = await fetchJson(Config.IBGE_MALHA_BR_ESTADOS_URL, 20000);
    const byId = new Map(statesList.map((s) => [Number(s.id), s]));

    if (geojson && Array.isArray(geojson.features)) {
      geojson.features = geojson.features.map((feature) => {
        const codarea = Number(feature.properties?.codarea);
        const stateInfo = byId.get(codarea);
        return {
          ...feature,
          id: codarea,
          properties: {
            ...feature.properties,
            id: codarea,
            sigla: stateInfo ? stateInfo.sigla : "",
            nome: stateInfo ? stateInfo.nome : `Estado ${codarea}`
          }
        };
      });
    }

    cache.brazilGeoJSON = geojson;
    return geojson;
  }

  async function geocodeCity(cityName, stateName, stateSigla) {
    const query = encodeURIComponent(cityName);
    const url = `${Config.OPEN_METEO_GEOCODING_URL}?name=${query}&count=15&language=pt&format=json`;
    const data = await fetchJson(url);

    const results = Array.isArray(data.results) ? data.results : [];
    const brResults = results.filter((r) => r.country_code === "BR");

    if (brResults.length > 0) {
      const targetStateNorm = normalizeText(stateName);
      const targetCityNorm = normalizeText(cityName);

      let match = brResults.find(
        (r) =>
          normalizeText(r.admin1) === targetStateNorm &&
          normalizeText(r.name) === targetCityNorm
      );

      if (!match) {
        match = brResults.find((r) => normalizeText(r.admin1).includes(targetStateNorm));
      }

      if (!match) {
        match = brResults[0];
      }

      return {
        lat: match.latitude,
        lon: match.longitude,
        resolvedName: match.name
      };
    }

    const fallback = Config.STATE_CAPITALS[stateSigla];
    if (fallback) {
      return {
        lat: fallback.lat,
        lon: fallback.lon,
        resolvedName: cityName,
        isApproximate: true
      };
    }

    throw new Error(`Não encontramos coordenadas para ${cityName} (${stateSigla}).`);
  }

  async function reverseGeocode(lat, lon, fallbackStateName) {
    try {
      const url = `${Config.NOMINATIM_REVERSE_URL}?format=jsonv2&lat=${lat}&lon=${lon}&zoom=10&accept-language=pt-BR`;
      const data = await fetchJson(url, 7000);
      const addr = data.address || {};
      const city =
        addr.city ||
        addr.town ||
        addr.municipality ||
        addr.village ||
        addr.county ||
        null;

      return {
        cityName: city || `Região de ${fallbackStateName}`,
        stateName: addr.state || fallbackStateName
      };
    } catch (_) {
      return {
        cityName: `Ponto selecionado em ${fallbackStateName}`,
        stateName: fallbackStateName
      };
    }
  }

  async function getWeatherForecast(lat, lon) {
    const params = new URLSearchParams({
      latitude: lat.toFixed(4),
      longitude: lon.toFixed(4),
      timezone: "America/Sao_Paulo",
      forecast_days: "8",
      current: [
        "temperature_2m",
        "relative_humidity_2m",
        "apparent_temperature",
        "precipitation",
        "weather_code",
        "cloud_cover",
        "wind_speed_10m"
      ].join(","),
      daily: [
        "weather_code",
        "temperature_2m_max",
        "temperature_2m_min",
        "apparent_temperature_max",
        "apparent_temperature_min",
        "precipitation_sum",
        "precipitation_probability_max",
        "wind_speed_10m_max",
        "relative_humidity_2m_mean"
      ].join(",")
    });

    const url = `${Config.OPEN_METEO_FORECAST_URL}?${params.toString()}`;
    const data = await fetchJson(url);

    if (!data || !data.current || !data.daily) {
      throw new Error("A API de clima retornou dados incompletos para esta localização.");
    }

    return normalizeWeatherResponse(data, lat, lon);
  }

  function normalizeWeatherResponse(data, lat, lon) {
    const cur = data.current;
    const daily = data.daily;

    const getCondition = (code) =>
      Config.WMO_CODES[code] || { label: "Parcialmente nublado", type: "cloudy" };

    const todayCode = cur.weather_code;
    const todayCond = getCondition(todayCode);
    const todayRain = Math.max(Number(cur.precipitation || 0), Number(daily.precipitation_sum?.[0] || 0));

    const days = [];

    days.push({
      index: 0,
      isToday: true,
      dateISO: daily.time[0],
      dayName: "Hoje",
      shortDate: formatShortDate(daily.time[0]),
      temperature: Math.round(cur.temperature_2m),
      tempMax: Math.round(daily.temperature_2m_max[0]),
      tempMin: Math.round(daily.temperature_2m_min[0]),
      feelsLike: Math.round(cur.apparent_temperature),
      humidity: Math.round(cur.relative_humidity_2m),
      rainMm: Number(todayRain.toFixed(1)),
      rainProb: Number(daily.precipitation_probability_max?.[0] || 0),
      windSpeed: Math.round(cur.wind_speed_10m),
      cloudCover: Number(cur.cloud_cover ?? 40),
      weatherCode: todayCode,
      conditionLabel: todayCond.label,
      conditionType: todayCond.type
    });

    for (let i = 1; i < daily.time.length && i <= 7; i++) {
      const code = daily.weather_code[i];
      const cond = getCondition(code);
      const maxT = daily.temperature_2m_max[i];
      const minT = daily.temperature_2m_min[i];
      const avgT = (maxT + minT) / 2;
      const feelsMax = daily.apparent_temperature_max[i];
      const feelsMin = daily.apparent_temperature_min[i];
      const avgFeels = (feelsMax + feelsMin) / 2;
      const rainMm = Number((daily.precipitation_sum[i] || 0).toFixed(1));
      const humidity = Math.round(daily.relative_humidity_2m_mean?.[i] ?? 55);

      days.push({
        index: i,
        isToday: false,
        dateISO: daily.time[i],
        dayName: formatWeekday(daily.time[i]),
        shortDate: formatShortDate(daily.time[i]),
        temperature: Math.round(avgT),
        tempMax: Math.round(maxT),
        tempMin: Math.round(minT),
        feelsLike: Math.round(avgFeels),
        humidity,
        rainMm,
        rainProb: Number(daily.precipitation_probability_max?.[i] || 0),
        windSpeed: Math.round(daily.wind_speed_10m_max[i] || 0),
        cloudCover: cond.type === "sunny" ? 10 : cond.type === "cloudy" ? 60 : 88,
        weatherCode: code,
        conditionLabel: cond.label,
        conditionType: cond.type
      });
    }

    return {
      lat,
      lon,
      days
    };
  }

  function formatWeekday(dateISO) {
    const [year, month, day] = dateISO.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    const formatted = new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(date);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }

  function formatShortDate(dateISO) {
    const [year, month, day] = dateISO.split("-").map(Number);
    return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}`;
  }

  return {
    getStates,
    getCitiesByState,
    getBrazilStatesGeoJSON,
    geocodeCity,
    reverseGeocode,
    getWeatherForecast,
    normalizeText
  };
})();
