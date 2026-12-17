/**
 * map3d.js
 * Gerenciamento do Mapa 3D do Brasil em estilo Google Earth com MapLibre GL JS (v3):
 * - Projeção globo 3D com imagem de satélite (ESRI World Imagery)
 * - Efeito "gaveta 3D": o estado selecionado salta/sobe inteiro para fora do globo
 *   (animando base + topo com física de mola suave e sombra projetada no solo),
 *   enquanto os demais estados ficam discretamente rebaixados.
 * - Card flutuante 3D ancorado ABAIXO do pin da cidade (anchor: 'top', offset: [0, -10])
 *   para manter leitura limpa enquanto a animação climática acontece ACIMA do pin.
 */

window.PrevisaoApp = window.PrevisaoApp || {};

window.PrevisaoApp.Map3D = (function () {
  const { Config } = window.PrevisaoApp;

  let map = null;
  let statesGeoJSON = null;
  let stateIds = [];
  let hoveredStateId = null;
  let selectedStateId = null;
  let cityMarker = null;

  // Física de mola (spring) para o efeito "gaveta" onde toda a estrutura do território salta para fora
  const elevationState = new Map();
  let animFrameId = null;

  function init(containerId, callbacks) {
    const style = {
      version: 8,
      projection: { type: "globe" },
      sky: {
        "sky-color": "#020617",
        "horizon-color": "#0f294a",
        "fog-color": "#09182e",
        "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.9, 5, 0.45, 7, 0]
      },
      sources: {
        "esri-satellite": {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          ],
          tileSize: 256,
          attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
        }
      },
      layers: [
        {
          id: "satellite-layer",
          type: "raster",
          source: "esri-satellite",
          minzoom: 0,
          maxzoom: 19
        }
      ]
    };

    map = new maplibregl.Map({
      container: containerId,
      style,
      center: Config.BRAZIL_DEFAULT_VIEW.center,
      zoom: Config.BRAZIL_DEFAULT_VIEW.zoom,
      pitch: Config.BRAZIL_DEFAULT_VIEW.pitch,
      bearing: Config.BRAZIL_DEFAULT_VIEW.bearing,
      maxPitch: 72,
      minZoom: 2.6,
      maxZoom: 14,
      maxBounds: Config.BRAZIL_MAX_BOUNDS,
      antialias: true
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-left");

    map.on("load", () => {
      if (callbacks && typeof callbacks.onReady === "function") {
        callbacks.onReady(map);
      }
    });

    return map;
  }

  function addBrazilStatesLayer(geojson, onStateClick) {
    statesGeoJSON = geojson;
    stateIds = (geojson.features || []).map((f) => Number(f.id)).filter(Boolean);

    stateIds.forEach((id) => {
      elevationState.set(id, {
        height: 12000,
        velH: 0,
        base: 0,
        velB: 0,
        opacity: 0.34
      });
    });

    map.addSource("estados-br", {
      type: "geojson",
      data: geojson
    });

    // Sombra escura no solo sob o território que "saltou para fora" (reforça o efeito gaveta 3D)
    map.addLayer({
      id: "estados-shadow",
      type: "fill",
      source: "estados-br",
      paint: {
        "fill-color": "#020617",
        "fill-opacity": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          0.55,
          ["boolean", ["feature-state", "hover"], false],
          0.35,
          0
        ]
      }
    });

    // Camada 3D de extrusão dos estados: base + topo sobem juntos como uma gaveta puxada para fora
    map.addLayer({
      id: "estados-extrusion",
      type: "fill-extrusion",
      source: "estados-br",
      paint: {
        "fill-extrusion-color": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          "#38bdf8",
          ["boolean", ["feature-state", "hover"], false],
          "#7dd3fc",
          "#1e3a5f"
        ],
        "fill-extrusion-height": [
          "coalesce",
          ["feature-state", "height"],
          12000
        ],
        "fill-extrusion-base": [
          "coalesce",
          ["feature-state", "base"],
          0
        ],
        "fill-extrusion-opacity": [
          "coalesce",
          ["feature-state", "opacity"],
          0.34
        ],
        "fill-extrusion-vertical-gradient": true
      }
    });

    // Contorno visível dos estados brasileiros
    map.addLayer({
      id: "estados-outline",
      type: "line",
      source: "estados-br",
      paint: {
        "line-color": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          "#e0f2fe",
          ["boolean", ["feature-state", "hover"], false],
          "#ffffff",
          "rgba(226, 232, 240, 0.72)"
        ],
        "line-width": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          3.2,
          ["boolean", ["feature-state", "hover"], false],
          2.6,
          1.15
        ]
      }
    });

    // Camada de aura climática no solo
    map.addSource("weather-zone", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] }
    });

    map.addLayer({
      id: "weather-zone-halo",
      type: "circle",
      source: "weather-zone",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 28, 7, 75, 11, 130],
        "circle-color": ["get", "color"],
        "circle-blur": 0.9,
        "circle-opacity": 0.44
      }
    });

    // Hover: eleva suavemente o estado sob o cursor e rebaixa os demais
    map.on("mousemove", "estados-extrusion", (e) => {
      if (!e.features || !e.features.length) return;
      map.getCanvas().style.cursor = "pointer";

      const featureId = Number(e.features[0].id);
      if (hoveredStateId !== featureId) {
        if (hoveredStateId !== null) {
          map.setFeatureState({ source: "estados-br", id: hoveredStateId }, { hover: false });
        }
        hoveredStateId = featureId;
        map.setFeatureState({ source: "estados-br", id: hoveredStateId }, { hover: true });
        triggerElevationAnimation();
      }
    });

    map.on("mouseleave", "estados-extrusion", () => {
      map.getCanvas().style.cursor = "";
      if (hoveredStateId !== null) {
        map.setFeatureState({ source: "estados-br", id: hoveredStateId }, { hover: false });
        hoveredStateId = null;
        triggerElevationAnimation();
      }
    });

    // Clique em qualquer estado do mapa
    map.on("click", "estados-extrusion", (e) => {
      if (!e.features || !e.features.length) return;
      const feature = e.features[0];
      const props = feature.properties || {};
      const stateId = Number(feature.id);

      setSelectedState(stateId);

      if (typeof onStateClick === "function") {
        onStateClick({
          stateId,
          sigla: props.sigla,
          nome: props.nome,
          lat: e.lngLat.lat,
          lon: e.lngLat.lng
        });
      }
    });
  }

  /**
   * Animação com física de mola (spring) para o território selecionado saltar/subir
   * inteiro para fora como uma gaveta, enquanto os demais ficam rebaixados.
   */
  function triggerElevationAnimation() {
    if (animFrameId) return;

    const stiffness = 0.14;
    const damping = 0.72;

    const step = () => {
      let needsMoreFrames = false;

      for (const id of stateIds) {
        const st = elevationState.get(id);
        if (!st) continue;

        let targetHeight = 12000;
        let targetBase = 0;
        let targetOpacity = 0.32;

        if (id === selectedStateId) {
          targetHeight = 230000;
          targetBase = 48000;
          targetOpacity = 0.76;
        } else if (id === hoveredStateId) {
          targetHeight = 145000;
          targetBase = 16000;
          targetOpacity = 0.62;
        } else if (selectedStateId !== null || hoveredStateId !== null) {
          targetHeight = 3500;
          targetBase = 0;
          targetOpacity = 0.14;
        }

        st.velH = (st.velH + (targetHeight - st.height) * stiffness) * damping;
        st.height = Math.max(0, st.height + st.velH);

        st.velB = (st.velB + (targetBase - st.base) * stiffness) * damping;
        st.base = Math.max(0, Math.min(st.height - 2000, st.base + st.velB));

        const do_ = targetOpacity - st.opacity;
        st.opacity += do_ * 0.18;

        if (
          Math.abs(targetHeight - st.height) > 500 ||
          Math.abs(st.velH) > 350 ||
          Math.abs(targetBase - st.base) > 350 ||
          Math.abs(do_) > 0.004
        ) {
          needsMoreFrames = true;
        } else {
          st.height = targetHeight;
          st.base = targetBase;
          st.velH = 0;
          st.velB = 0;
          st.opacity = targetOpacity;
        }

        map.setFeatureState(
          { source: "estados-br", id },
          { height: st.height, base: st.base, opacity: st.opacity }
        );
      }

      if (needsMoreFrames) {
        animFrameId = requestAnimationFrame(step);
      } else {
        animFrameId = null;
      }
    };

    animFrameId = requestAnimationFrame(step);
  }

  function setSelectedState(stateId) {
    if (selectedStateId !== null) {
      map.setFeatureState({ source: "estados-br", id: selectedStateId }, { selected: false });
    }
    selectedStateId = stateId ? Number(stateId) : null;
    if (selectedStateId !== null) {
      map.setFeatureState({ source: "estados-br", id: selectedStateId }, { selected: true });
    }
    triggerElevationAnimation();
  }

  function getStateBounds(stateId) {
    if (!statesGeoJSON || !statesGeoJSON.features) return null;
    const feature = statesGeoJSON.features.find((f) => Number(f.id) === Number(stateId));
    if (!feature) return null;

    let minLon = Infinity;
    let minLat = Infinity;
    let maxLon = -Infinity;
    let maxLat = -Infinity;

    const visit = (coords) => {
      if (typeof coords[0] === "number") {
        minLon = Math.min(minLon, coords[0]);
        maxLon = Math.max(maxLon, coords[0]);
        minLat = Math.min(minLat, coords[1]);
        maxLat = Math.max(maxLat, coords[1]);
      } else {
        coords.forEach(visit);
      }
    };

    visit(feature.geometry.coordinates);
    return [
      [minLon, minLat],
      [maxLon, maxLat]
    ];
  }

  function flyToStateAndCity(stateId, lat, lon, cityLabel) {
    setSelectedState(stateId);
    setCityMarkerBasic(lat, lon, cityLabel);

    const bounds = getStateBounds(stateId);
    if (bounds) {
      map.fitBounds(bounds, {
        padding: { top: 130, bottom: 140, left: 60, right: 440 },
        duration: 950,
        pitch: 52,
        maxZoom: 6.2
      });

      setTimeout(() => {
        map.flyTo({
          center: [lon, lat],
          zoom: 7.4,
          pitch: 58,
          bearing: -12,
          speed: 0.95,
          curve: 1.4,
          essential: true,
          padding: { top: 60, bottom: 80, right: 360 }
        });
      }, 1000);
    } else {
      flyToPoint(lat, lon, cityLabel);
    }
  }

  function flyToPoint(lat, lon, label) {
    setCityMarkerBasic(lat, lon, label);
    map.flyTo({
      center: [lon, lat],
      zoom: Math.max(map.getZoom(), 6.8),
      pitch: 56,
      speed: 1.0,
      curve: 1.35,
      essential: true,
      padding: { top: 60, bottom: 80, right: 360 }
    });
  }

  /**
   * Cria o marcador inicial com o pin no topo e o card de carregamento ABAIXO do pin.
   */
  function setCityMarkerBasic(lat, lon, label) {
    if (cityMarker) {
      cityMarker.remove();
    }

    const el = document.createElement("div");
    el.className = "city-floating-anchor";
    el.innerHTML = `
      <div class="city-marker">
        <span class="city-marker-pulse"></span>
        <span class="city-marker-core"></span>
      </div>
      <div class="city-card-stem"></div>
      <div class="city-weather-card">
        <div class="city-card-title"></div>
        <div class="city-card-state">Carregando previsão...</div>
      </div>
    `;
    el.querySelector(".city-card-title").textContent = label;

    // anchor: "top" com offset [0, -10] centraliza o pin (20x20) exatamente na coordenada
    // e projeta o quadro de informações para baixo
    cityMarker = new maplibregl.Marker({ element: el, anchor: "top", offset: [0, -10] })
      .setLngLat([lon, lat])
      .addTo(map);
  }

  /**
   * Exibe/atualiza o card flutuante completo ABAIXO do pin da cidade no mapa 3D
   * para que a animação climática (acima do pin) nunca obstrua a leitura.
   */
  function setCityWeatherOverlay({ lat, lon, cityName, stateName, stateSigla, dayData, iconSvg }) {
    if (cityMarker) {
      cityMarker.remove();
    }

    const el = document.createElement("div");
    el.className = "city-floating-anchor";
    el.innerHTML = `
      <div class="city-marker">
        <span class="city-marker-pulse"></span>
        <span class="city-marker-core"></span>
      </div>
      <div class="city-card-stem"></div>
      <div class="city-weather-card">
        <div class="city-card-header">
          <div>
            <div class="city-card-title"></div>
            <div class="city-card-state"></div>
          </div>
          <span class="city-card-day"></span>
        </div>
        <div class="city-card-main">
          <div class="city-card-icon"></div>
          <div>
            <div class="city-card-temp"></div>
            <div class="city-card-cond"></div>
          </div>
        </div>
        <div class="city-card-stats">
          <span><small>Umidade</small><strong class="stat-hum"></strong></span>
          <span><small>Chuva</small><strong class="stat-rain"></strong></span>
          <span><small>Vento</small><strong class="stat-wind"></strong></span>
        </div>
      </div>
    `;

    el.querySelector(".city-card-title").textContent = cityName;
    el.querySelector(".city-card-state").textContent = `${stateName} (${stateSigla})`;
    el.querySelector(".city-card-day").textContent = dayData.isToday ? "Hoje" : dayData.dayName;
    el.querySelector(".city-card-icon").innerHTML = iconSvg;
    el.querySelector(".city-card-temp").textContent = `${dayData.temperature}°C`;
    el.querySelector(".city-card-cond").textContent = dayData.conditionLabel;
    el.querySelector(".stat-hum").textContent = `${dayData.humidity}%`;
    el.querySelector(".stat-rain").textContent = `${dayData.rainMm.toFixed(1)} mm`;
    el.querySelector(".stat-wind").textContent = `${dayData.windSpeed} km/h`;

    cityMarker = new maplibregl.Marker({ element: el, anchor: "top", offset: [0, -10] })
      .setLngLat([lon, lat])
      .addTo(map);
  }

  function setWeatherZone(lat, lon, mode) {
    if (!map || !map.getSource("weather-zone")) return;

    const colorMap = {
      storm: "#2563eb",
      rain: "#38bdf8",
      drought: "#f59e0b",
      cloudy: "#94a3b8",
      sunny: "#fbbf24"
    };

    map.getSource("weather-zone").setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { color: colorMap[mode] || "#38bdf8" },
          geometry: { type: "Point", coordinates: [lon, lat] }
        }
      ]
    });
  }

  function resetView() {
    setSelectedState(null);
    if (cityMarker) {
      cityMarker.remove();
      cityMarker = null;
    }
    if (map && map.getSource("weather-zone")) {
      map.getSource("weather-zone").setData({ type: "FeatureCollection", features: [] });
    }
    map.flyTo({
      center: Config.BRAZIL_DEFAULT_VIEW.center,
      zoom: Config.BRAZIL_DEFAULT_VIEW.zoom,
      pitch: Config.BRAZIL_DEFAULT_VIEW.pitch,
      bearing: Config.BRAZIL_DEFAULT_VIEW.bearing,
      padding: { right: 0 },
      duration: 1200
    });
  }

  return {
    init,
    addBrazilStatesLayer,
    setSelectedState,
    flyToStateAndCity,
    flyToPoint,
    setCityWeatherOverlay,
    setWeatherZone,
    resetView
  };
})();
