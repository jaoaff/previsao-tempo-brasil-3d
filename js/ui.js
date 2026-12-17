/**
 * ui.js
 * Manipulação da interface do usuário:
 * - Selects de Estado e Cidade
 * - Barra superior direita (latitude, longitude, dia consultado, estado e cidade)
 * - Painel de resultados extensível com detalhes atuais, ícones animados e lista dos próximos 7 dias
 * - Ícones SVG animados compartilhados entre o painel e o card flutuante abaixo do pin no mapa
 */

window.PrevisaoApp = window.PrevisaoApp || {};

window.PrevisaoApp.UI = (function () {
  const el = {
    metaLocation: document.getElementById("meta-location"),
    metaDay: document.getElementById("meta-day"),
    metaLat: document.getElementById("meta-lat"),
    metaLon: document.getElementById("meta-lon"),

    selectState: document.getElementById("select-state"),
    selectCity: document.getElementById("select-city"),
    btnConsultar: document.getElementById("btn-consultar"),
    btnText: document.querySelector("#btn-consultar .btn-text"),
    btnSpinner: document.querySelector("#btn-consultar .btn-spinner"),
    feedbackBanner: document.getElementById("feedback-banner"),

    resultsPanel: document.getElementById("results-panel"),
    resultsLoading: document.getElementById("results-loading"),
    loadingMessage: document.getElementById("loading-message"),
    resultsContent: document.getElementById("results-content"),
    btnClosePanel: document.getElementById("btn-close-panel"),

    resultDayLabel: document.getElementById("result-day-label"),
    resultPlaceTitle: document.getElementById("result-place-title"),
    heroWeatherIcon: document.getElementById("hero-weather-icon"),
    resultTemp: document.getElementById("result-temp"),
    resultCondition: document.getElementById("result-condition"),
    resultLat: document.getElementById("result-lat"),
    resultLon: document.getElementById("result-lon"),
    climateStatusPill: document.getElementById("climate-status-pill"),

    detailHumidity: document.getElementById("detail-humidity"),
    detailFeels: document.getElementById("detail-feels"),
    detailRain: document.getElementById("detail-rain"),
    detailWind: document.getElementById("detail-wind"),

    forecastList: document.getElementById("forecast-list"),

    mapWeatherBadge: document.getElementById("map-weather-badge"),
    mapWeatherBadgeText: document.getElementById("map-weather-badge-text")
  };

  function populateStates(states) {
    el.selectState.innerHTML = '<option value="">Selecione o estado</option>';
    states.forEach((uf) => {
      const opt = document.createElement("option");
      opt.value = uf.sigla;
      opt.dataset.id = uf.id;
      opt.dataset.nome = uf.nome;
      opt.textContent = `${uf.nome} (${uf.sigla})`;
      el.selectState.appendChild(opt);
    });
    el.selectState.disabled = false;
  }

  function setCitiesLoading() {
    el.selectCity.innerHTML = '<option value="">Carregando cidades...</option>';
    el.selectCity.disabled = true;
    el.btnConsultar.disabled = true;
  }

  function populateCities(cities, preselectCityName = null) {
    el.selectCity.innerHTML = '<option value="">Selecione a cidade</option>';
    let matchedValue = "";

    cities.forEach((city) => {
      const opt = document.createElement("option");
      opt.value = city.nome;
      opt.textContent = city.nome;
      if (
        preselectCityName &&
        window.PrevisaoApp.API.normalizeText(city.nome) ===
          window.PrevisaoApp.API.normalizeText(preselectCityName)
      ) {
        matchedValue = city.nome;
      }
      el.selectCity.appendChild(opt);
    });

    el.selectCity.disabled = false;
    if (matchedValue) {
      el.selectCity.value = matchedValue;
    }
    updateConsultButtonState();
  }

  function updateConsultButtonState() {
    const hasState = Boolean(el.selectState.value);
    const hasCity = Boolean(el.selectCity.value);
    el.btnConsultar.disabled = !(hasState && hasCity);
  }

  function setButtonLoading(isLoading) {
    el.btnConsultar.disabled = isLoading || !(el.selectState.value && el.selectCity.value);
    el.btnText.textContent = isLoading ? "Consultando..." : "Consultar";
    el.btnSpinner.classList.toggle("hidden", !isLoading);
  }

  function showError(message) {
    el.feedbackBanner.textContent = message;
    el.feedbackBanner.classList.remove("hidden");
  }

  function clearError() {
    el.feedbackBanner.textContent = "";
    el.feedbackBanner.classList.add("hidden");
  }

  function openPanelLoading(message = "Consultando previsão do tempo...") {
    el.resultsPanel.classList.remove("hidden");
    el.loadingMessage.textContent = message;
    el.resultsLoading.classList.remove("hidden");
  }

  function hidePanelLoading() {
    el.resultsLoading.classList.add("hidden");
  }

  function closePanel() {
    el.resultsPanel.classList.add("hidden");
    el.mapWeatherBadge.classList.add("hidden");
  }

  function updateTopMeta({ cityName, stateName, stateSigla, lat, lon, dayLabel }) {
    el.metaLocation.textContent = `${cityName} — ${stateName} (${stateSigla})`;
    el.metaDay.textContent = dayLabel;
    el.metaLat.textContent = lat.toFixed(4);
    el.metaLon.textContent = lon.toFixed(4);
  }

  function renderSelectedDay({ placeTitle, lat, lon, dayData, climateMode }) {
    el.resultDayLabel.textContent = dayData.isToday
      ? `Hoje • ${dayData.shortDate}`
      : `${dayData.dayName} • ${dayData.shortDate}`;
    el.resultPlaceTitle.textContent = placeTitle;
    el.resultTemp.textContent = dayData.temperature;
    el.resultCondition.textContent = dayData.conditionLabel;
    el.resultLat.textContent = lat.toFixed(4);
    el.resultLon.textContent = lon.toFixed(4);

    el.detailHumidity.textContent = `${dayData.humidity}%`;
    el.detailFeels.textContent = `${dayData.feelsLike}°C`;
    el.detailRain.textContent = `${dayData.rainMm.toFixed(1)} mm`;
    el.detailWind.textContent = `${dayData.windSpeed} km/h`;

    el.heroWeatherIcon.innerHTML = getWeatherIconSvg(climateMode);
    renderClimateStatus(climateMode, dayData);
    updateMapBadge(climateMode, dayData);
  }

  function renderClimateStatus(mode, dayData) {
    el.climateStatusPill.classList.remove("hidden", "is-rain", "is-sunny", "is-cloudy", "is-drought");

    if (mode === "storm") {
      el.climateStatusPill.classList.add("is-rain");
      el.climateStatusPill.textContent =
        `Alerta de tempestade (${dayData.rainMm.toFixed(1)} mm). Nuvem de chuva intensa ativa acima do pin.`;
    } else if (mode === "rain") {
      el.climateStatusPill.classList.add("is-rain");
      el.climateStatusPill.textContent =
        `Previsão de chuva (${dayData.rainMm.toFixed(1)} mm). Nuvem de chuva animada ativa acima do pin.`;
    } else if (mode === "drought") {
      el.climateStatusPill.classList.add("is-drought");
      el.climateStatusPill.textContent =
        `Tempo seco / estiagem (0.0 mm de chuva e umidade baixa de ${dayData.humidity}%).`;
    } else if (mode === "sunny") {
      el.climateStatusPill.classList.add("is-sunny");
      el.climateStatusPill.textContent =
        `Dia ensolarado (${dayData.conditionLabel}). Solzinho animado ativo acima do pin.`;
    } else {
      el.climateStatusPill.classList.add("is-cloudy");
      el.climateStatusPill.textContent =
        `Tempo nublado (${dayData.conditionLabel}). Nuvem com sol atrás ativa acima do pin.`;
    }
  }

  function updateMapBadge(mode, dayData) {
    el.mapWeatherBadge.classList.remove("hidden", "mode-rain", "mode-sunny", "mode-cloudy", "mode-drought");
    if (mode === "storm" || mode === "rain") {
      el.mapWeatherBadge.classList.add("mode-rain");
      el.mapWeatherBadgeText.textContent = `Chuva (${dayData.rainMm.toFixed(1)} mm) — ${dayData.dayName}`;
    } else if (mode === "drought") {
      el.mapWeatherBadge.classList.add("mode-drought");
      el.mapWeatherBadgeText.textContent = `Sol / Estiagem (${dayData.humidity}% umidade) — ${dayData.dayName}`;
    } else if (mode === "sunny") {
      el.mapWeatherBadge.classList.add("mode-sunny");
      el.mapWeatherBadgeText.textContent = `Ensolarado (${dayData.temperature}°C) — ${dayData.dayName}`;
    } else {
      el.mapWeatherBadge.classList.add("mode-cloudy");
      el.mapWeatherBadgeText.textContent = `Nublado (${dayData.conditionLabel}) — ${dayData.dayName}`;
    }
  }

  function renderForecastList(days, selectedIndex, onSelectDay) {
    el.forecastList.innerHTML = "";

    days.forEach((day) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `forecast-item${day.index === selectedIndex ? " active" : ""}`;
      btn.setAttribute("role", "listitem");

      btn.innerHTML = `
        <div class="forecast-item-top">
          <div>
            <span class="forecast-day-name">${day.dayName}</span>
            <span class="forecast-day-date">${day.shortDate}</span>
          </div>
          <div class="forecast-temps">
            <span>${day.tempMax}°</span>
            <span class="temp-min">${day.tempMin}°</span>
          </div>
        </div>
        <div class="forecast-condition-row">${day.conditionLabel}</div>
        <div class="forecast-metrics">
          <span><small>Umidade</small>${day.humidity}%</span>
          <span><small>Sensação</small>${day.feelsLike}°C</span>
          <span><small>Chuva</small>${day.rainMm.toFixed(1)} mm</span>
          <span><small>Vento</small>${day.windSpeed} km/h</span>
        </div>
      `;

      btn.addEventListener("click", () => onSelectDay(day.index));
      el.forecastList.appendChild(btn);
    });
  }

  /**
   * Retorna o ícone SVG animado coerente com a condição:
   * - storm / rain: nuvem de chuva (com raio em tempestade)
   * - sunny / drought: solzinho com raios giratórios
   * - cloudy: nuvem com sol atrás
   */
  function getWeatherIconSvg(climateMode) {
    if (climateMode === "storm") {
      return `
        <svg class="hero-svg" viewBox="0 0 64 64" fill="none">
          <path class="cloud-float" d="M18 38H46C51 38 55 34 55 29C55 24.4 51.6 20.6 47.1 20.1C45.5 14.8 40.6 11 34.8 11C27.9 11 22.3 16.4 21.9 23.2C17.3 24 13.8 28 13.8 32.8C13.8 35.7 15.7 38 18 38Z" fill="#64748b" stroke="#cbd5e1" stroke-width="2"/>
          <path class="bolt-flash" d="M34 37L27 49H33L30 59L41 45H35L38 37H34Z" fill="#fde047"/>
        </svg>
      `;
    }
    if (climateMode === "rain") {
      return `
        <svg class="hero-svg icon-rain" viewBox="0 0 64 64" fill="none">
          <path class="cloud-float" d="M18 36H46C51 36 55 32 55 27C55 22.4 51.6 18.6 47.1 18.1C45.5 12.8 40.6 9 34.8 9C27.9 9 22.3 14.4 21.9 21.2C17.3 22 13.8 26 13.8 30.8C13.8 33.7 15.7 36 18 36Z" fill="#94a3b8" stroke="#e2e8f0" stroke-width="2"/>
          <line class="rain-drop rd-1" x1="23" y1="41" x2="19" y2="53" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
          <line class="rain-drop rd-2" x1="33" y1="41" x2="29" y2="55" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
          <line class="rain-drop rd-3" x1="43" y1="41" x2="39" y2="53" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
        </svg>
      `;
    }
    if (climateMode === "sunny" || climateMode === "drought") {
      return `
        <svg class="hero-svg" viewBox="0 0 64 64" fill="none">
          <g class="sun-rays" stroke="#fbbf24" stroke-width="3" stroke-linecap="round">
            <line x1="32" y1="6" x2="32" y2="13"/>
            <line x1="32" y1="51" x2="32" y2="58"/>
            <line x1="6" y1="32" x2="13" y2="32"/>
            <line x1="51" y1="32" x2="58" y2="32"/>
            <line x1="13.6" y1="13.6" x2="18.6" y2="18.6"/>
            <line x1="45.4" y1="45.4" x2="50.4" y2="50.4"/>
            <line x1="50.4" y1="13.6" x2="45.4" y2="18.6"/>
            <line x1="18.6" y1="45.4" x2="13.6" y2="50.4"/>
          </g>
          <circle cx="32" cy="32" r="13" fill="#f59e0b" stroke="#fde68a" stroke-width="2"/>
        </svg>
      `;
    }
    // Nublado: nuvem com sol atrás
    return `
      <svg class="hero-svg" viewBox="0 0 64 64" fill="none">
        <g class="sun-behind" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round">
          <line x1="24" y1="8" x2="24" y2="13"/>
          <line x1="11" y1="23" x2="15" y2="23"/>
          <line x1="14.5" y1="13.5" x2="18" y2="17"/>
          <line x1="33.5" y1="13.5" x2="30" y2="17"/>
        </g>
        <circle cx="24" cy="23" r="9.5" fill="#fbbf24" stroke="#fef08a" stroke-width="1.5"/>
        <path class="cloud-float" d="M20 45H47C51.4 45 55 41.4 55 37C55 32.8 51.8 29.4 47.7 29C46.2 24.2 41.7 20.8 36.4 20.8C30.1 20.8 25 25.7 24.6 31.9C20.4 32.6 17.2 36.3 17.2 40.6C17.2 43 18.4 45 20 45Z" fill="#e2e8f0" stroke="#ffffff" stroke-width="2"/>
      </svg>
    `;
  }

  return {
    el,
    populateStates,
    setCitiesLoading,
    populateCities,
    updateConsultButtonState,
    setButtonLoading,
    showError,
    clearError,
    openPanelLoading,
    hidePanelLoading,
    closePanel,
    updateTopMeta,
    renderSelectedDay,
    renderForecastList,
    getWeatherIconSvg
  };
})();
