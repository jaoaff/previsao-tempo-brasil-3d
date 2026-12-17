/**
 * main.js
 * Orquestração principal da aplicação:
 * - Carrega mapa 3D, estados do IBGE e malha GeoJSON do Brasil
 * - Coordena seleção por menu flutuante e cliques diretos no mapa
 * - Sincroniza painel de resultados, card flutuante abaixo do pin da cidade,
 *   efeito gaveta 3D no território e animações climáticas acima do pin por dia da semana
 */

(function () {
  const { API, Map3D, WeatherEffects, UI } = window.PrevisaoApp;

  const state = {
    statesList: [],
    currentForecast: null,
    selectedDayIndex: 0,
    selectedLocation: null // { stateId, stateSigla, stateName, cityName, lat, lon }
  };

  async function bootstrap() {
    Map3D.init("map", {
      onReady: async (readyMap) => {
        WeatherEffects.init(document.getElementById("weather-canvas"), readyMap);
        await loadGeographicData();
      }
    });

    bindEvents();
  }

  async function loadGeographicData() {
    try {
      UI.clearError();
      const states = await API.getStates();
      state.statesList = states;
      UI.populateStates(states);

      const geojson = await API.getBrazilStatesGeoJSON(states);
      Map3D.addBrazilStatesLayer(geojson, handleMapClick);
    } catch (err) {
      UI.showError(
        err.message ||
          "Erro ao carregar os dados geográficos do IBGE. Recarregue a página para tentar novamente."
      );
    }
  }

  function bindEvents() {
    const form = document.getElementById("location-form");
    const btnReset = document.getElementById("btn-reset-view");

    UI.el.selectState.addEventListener("change", async (e) => {
      UI.clearError();
      const ufSigla = e.target.value;
      if (!ufSigla) {
        UI.el.selectCity.innerHTML = '<option value="">Selecione o estado</option>';
        UI.el.selectCity.disabled = true;
        UI.updateConsultButtonState();
        return;
      }

      const selectedOpt = e.target.selectedOptions[0];
      const stateId = Number(selectedOpt.dataset.id);
      Map3D.setSelectedState(stateId);

      await loadCitiesForState(ufSigla);
    });

    UI.el.selectCity.addEventListener("change", () => {
      UI.clearError();
      UI.updateConsultButtonState();
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      await handleFormSubmit();
    });

    UI.el.btnClosePanel.addEventListener("click", () => {
      UI.closePanel();
      WeatherEffects.clear();
    });

    btnReset.addEventListener("click", () => {
      Map3D.resetView();
      WeatherEffects.clear();
      UI.closePanel();
    });
  }

  async function loadCitiesForState(ufSigla, preselectCityName = null) {
    UI.setCitiesLoading();
    try {
      const cities = await API.getCitiesByState(ufSigla);
      UI.populateCities(cities, preselectCityName);
    } catch (err) {
      UI.showError(err.message || "Não foi possível carregar as cidades deste estado.");
      UI.el.selectCity.innerHTML = '<option value="">Erro ao carregar</option>';
    }
  }

  async function handleFormSubmit() {
    UI.clearError();
    const ufSigla = UI.el.selectState.value;
    const cityName = UI.el.selectCity.value;

    if (!ufSigla || !cityName) {
      UI.showError("Escolha um estado e uma cidade antes de consultar.");
      return;
    }

    const stateObj = state.statesList.find((s) => s.sigla === ufSigla);
    if (!stateObj) return;

    UI.setButtonLoading(true);
    UI.openPanelLoading(`Localizando ${cityName} (${ufSigla}) e consultando previsão...`);

    try {
      const geo = await API.geocodeCity(cityName, stateObj.nome, stateObj.sigla);
      Map3D.flyToStateAndCity(stateObj.id, geo.lat, geo.lon, `${cityName} - ${stateObj.sigla}`);

      const forecast = await API.getWeatherForecast(geo.lat, geo.lon);

      applyForecastResult(
        {
          stateId: stateObj.id,
          stateSigla: stateObj.sigla,
          stateName: stateObj.nome,
          cityName,
          lat: geo.lat,
          lon: geo.lon
        },
        forecast
      );

      if (geo.isApproximate) {
        UI.showError(
          `Coordenada exata de ${cityName} não encontrada no geocodificador; exibindo previsão aproximada da região.`
        );
      }
    } catch (err) {
      UI.hidePanelLoading();
      UI.showError(err.message || "Erro ao consultar a previsão do tempo.");
    } finally {
      UI.setButtonLoading(false);
    }
  }

  async function handleMapClick({ stateId, sigla, nome, lat, lon }) {
    UI.clearError();
    UI.openPanelLoading(`Identificando localização em ${nome}...`);

    try {
      if (sigla && UI.el.selectState.value !== sigla) {
        UI.el.selectState.value = sigla;
      }

      const [rev, forecast] = await Promise.all([
        API.reverseGeocode(lat, lon, nome),
        API.getWeatherForecast(lat, lon)
      ]);

      const resolvedCity = rev.cityName;

      if (sigla) {
        loadCitiesForState(sigla, resolvedCity);
      }

      Map3D.flyToPoint(lat, lon, `${resolvedCity} - ${sigla}`);

      applyForecastResult(
        {
          stateId,
          stateSigla: sigla,
          stateName: nome,
          cityName: resolvedCity,
          lat,
          lon
        },
        forecast
      );
    } catch (err) {
      UI.hidePanelLoading();
      UI.showError(err.message || "Não foi possível obter a previsão para o ponto clicado.");
    }
  }

  function applyForecastResult(locationInfo, forecast) {
    state.selectedLocation = locationInfo;
    state.currentForecast = forecast;
    state.selectedDayIndex = 0;

    UI.hidePanelLoading();
    renderActiveDay(0);
  }

  /**
   * Atualiza painel, barra superior direita, card flutuante ABAIXO do pin
   * e animação climática 3D ACIMA do pin para o dia selecionado.
   */
  function renderActiveDay(dayIndex) {
    if (!state.currentForecast || !state.selectedLocation) return;

    state.selectedDayIndex = dayIndex;
    const loc = state.selectedLocation;
    const dayData = state.currentForecast.days[dayIndex];
    if (!dayData) return;

    // 1. Atualiza animação climática acima do pin conforme o dia da semana selecionado
    const climateMode = WeatherEffects.setWeather(loc.lat, loc.lon, dayData);
    Map3D.setWeatherZone(loc.lat, loc.lon, climateMode);

    // 2. Atualiza o card flutuante abaixo do pin da cidade no mapa 3D
    Map3D.setCityWeatherOverlay({
      lat: loc.lat,
      lon: loc.lon,
      cityName: loc.cityName,
      stateName: loc.stateName,
      stateSigla: loc.stateSigla,
      dayData,
      iconSvg: UI.getWeatherIconSvg(climateMode)
    });

    // 3. Atualiza barra superior direita
    UI.updateTopMeta({
      cityName: loc.cityName,
      stateName: loc.stateName,
      stateSigla: loc.stateSigla,
      lat: loc.lat,
      lon: loc.lon,
      dayLabel: dayData.isToday ? "Hoje" : dayData.dayName
    });

    // 4. Atualiza painel principal de detalhes
    UI.renderSelectedDay({
      placeTitle: `${loc.cityName}, ${loc.stateSigla}`,
      lat: loc.lat,
      lon: loc.lon,
      dayData,
      climateMode
    });

    // 5. Atualiza lista de 7 dias destacando o dia escolhido
    UI.renderForecastList(state.currentForecast.days, dayIndex, (clickedIndex) => {
      renderActiveDay(clickedIndex);
      UI.el.resultsContent.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
