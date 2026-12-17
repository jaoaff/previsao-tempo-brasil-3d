/**
 * weatherEffects.js
 * Camada de efeitos climáticos animados sobre o mapa 3D (v3):
 * Toda a animação é desenhada ACIMA do pin que marca o local no mapa,
 * mantendo o quadro de informações (posicionado abaixo do pin) 100% limpo e legível.
 * - Chuva / Tempestade ('rain' | 'storm'): nuvem de chuva animada, gotas caindo até próximo ao pin e relâmpagos.
 * - Sol ('sunny' | 'drought'): solzinho animado com raios giratórios e brilho quente (ondas de calor se estiagem).
 * - Nublado ('cloudy'): nuvens fofas flutuando com o solzinho espiando por trás.
 */

window.PrevisaoApp = window.PrevisaoApp || {};

window.PrevisaoApp.WeatherEffects = (function () {
  let canvas = null;
  let ctx = null;
  let mapInstance = null;
  let rafId = null;

  let activeEffect = {
    enabled: false,
    mode: "sunny", // 'rain' | 'storm' | 'cloudy' | 'sunny' | 'drought'
    lat: -14.8,
    lon: -52.8,
    rainMm: 0,
    windSpeed: 10,
    humidity: 55
  };

  let clouds = [];
  let raindrops = [];
  let dustParticles = [];
  let time = 0;

  function init(canvasEl, map) {
    canvas = canvasEl;
    ctx = canvas.getContext("2d");
    mapInstance = map;

    resize();
    window.addEventListener("resize", resize);
    startLoop();
  }

  function resize() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Classifica o modo visual exato a partir da previsão do dia selecionado.
   */
  function classifyMode(dayData) {
    if (dayData.conditionType === "storm" || dayData.rainMm >= 18) {
      return "storm";
    }
    if (dayData.rainMm >= 0.3 || dayData.conditionType === "rain") {
      return "rain";
    }
    if (dayData.conditionType === "cloudy") {
      return "cloudy";
    }
    if (dayData.rainMm === 0 && dayData.humidity <= 38) {
      return "drought";
    }
    return "sunny";
  }

  /**
   * Atualiza o efeito climático sobre a cidade para o dia selecionado.
   */
  function setWeather(lat, lon, dayData) {
    const mode = classifyMode(dayData);
    activeEffect = {
      enabled: true,
      mode,
      lat,
      lon,
      rainMm: dayData.rainMm,
      windSpeed: dayData.windSpeed,
      humidity: dayData.humidity
    };

    seedParticles(mode, dayData.rainMm);
    return mode;
  }

  function clear() {
    activeEffect.enabled = false;
    clouds = [];
    raindrops = [];
    dustParticles = [];
    if (ctx) {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  function seedParticles(mode, rainMm) {
    clouds = [];
    raindrops = [];
    dustParticles = [];

    if (mode === "rain" || mode === "storm") {
      const cloudCount = mode === "storm" ? 11 : 8;
      for (let i = 0; i < cloudCount; i++) {
        clouds.push({
          ox: (Math.random() - 0.5) * 180,
          oy: (Math.random() - 0.5) * 42 - 118, // Posicionado bem acima do pin
          radius: 23 + Math.random() * 22,
          speed: 0.16 + Math.random() * 0.22,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.68 + Math.random() * 0.24
        });
      }

      const intensity = Math.min(90, Math.max(30, Math.round(rainMm * 4.5) + 28));
      for (let i = 0; i < intensity; i++) {
        raindrops.push({
          ox: (Math.random() - 0.5) * 165,
          oy: -108 + Math.random() * 88, // Cai entre -108 e -20 (para antes do card abaixo do pin)
          len: 9 + Math.random() * 10,
          speed: 3.2 + Math.random() * 2.5
        });
      }
    } else if (mode === "cloudy") {
      for (let i = 0; i < 6; i++) {
        clouds.push({
          ox: (Math.random() - 0.5) * 125,
          oy: (Math.random() - 0.5) * 28 - 94, // Bem acima do pin
          radius: 21 + Math.random() * 19,
          speed: 0.12 + Math.random() * 0.18,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.64 + Math.random() * 0.24
        });
      }
    } else if (mode === "drought") {
      for (let i = 0; i < 28; i++) {
        dustParticles.push({
          ox: (Math.random() - 0.5) * 175,
          oy: -135 + Math.random() * 110, // Mantém partículas acima do pin (-135 a -25)
          r: 1.2 + Math.random() * 2.2,
          speedX: 0.22 + Math.random() * 0.4,
          speedY: -0.14 - Math.random() * 0.22,
          alpha: 0.3 + Math.random() * 0.42
        });
      }
    }
  }

  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    const render = () => {
      time += 0.016;
      drawFrame();
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
  }

  function drawFrame() {
    if (!ctx || !mapInstance) return;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    if (!activeEffect.enabled) return;

    const projected = mapInstance.project([activeEffect.lon, activeEffect.lat]);
    const cx = projected.x;
    const cy = projected.y;

    if (cx < -280 || cx > window.innerWidth + 280 || cy < -280 || cy > window.innerHeight + 280) {
      return;
    }

    const zoom = mapInstance.getZoom();
    const scale = Math.max(0.65, Math.min(1.32, (zoom - 2.0) / 3.5));

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    if (activeEffect.mode === "rain" || activeEffect.mode === "storm") {
      drawRainCloudEffect();
    } else if (activeEffect.mode === "cloudy") {
      drawCloudWithSunBehindEffect();
    } else if (activeEffect.mode === "drought") {
      drawSunnyEffect(true);
    } else {
      drawSunnyEffect(false);
    }

    ctx.restore();
  }

  /**
   * 1. Nuvem de chuva (e tempestade com relâmpago) posicionada acima do pin.
   */
  function drawRainCloudEffect() {
    const isStorm = activeEffect.mode === "storm";
    const windFactor = Math.max(0.6, Math.min(2.2, activeEffect.windSpeed / 16));

    // Gotas de chuva caindo das nuvens até logo acima do pin (sem invadir o card inferior)
    ctx.strokeStyle = isStorm ? "rgba(147, 197, 253, 0.88)" : "rgba(125, 211, 252, 0.82)";
    ctx.lineWidth = 1.65;
    ctx.lineCap = "round";

    for (const drop of raindrops) {
      drop.oy += drop.speed;
      drop.ox -= 0.65 * windFactor;

      if (drop.oy > -18) {
        drop.oy = -112 - Math.random() * 18;
        drop.ox = (Math.random() - 0.5) * 155;
      }

      ctx.beginPath();
      ctx.moveTo(drop.ox, drop.oy);
      ctx.lineTo(drop.ox - 2.8 * windFactor, drop.oy + drop.len);
      ctx.stroke();
    }

    // Relâmpago em tempestade (termina acima do pin)
    if (isStorm && Math.sin(time * 5.7) > 0.96) {
      ctx.strokeStyle = "rgba(254, 240, 138, 0.96)";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(6, -104);
      ctx.lineTo(-8, -70);
      ctx.lineTo(4, -68);
      ctx.lineTo(-10, -28);
      ctx.stroke();
    }

    // Nuvens carregadas no alto
    drawCloudCluster(isStorm ? "storm" : "rain", windFactor);
  }

  /**
   * 2. Solzinho animado bem acima do pin (com ondas de calor extras se estiver em estiagem).
   */
  function drawSunnyEffect(isDrought) {
    const sunX = 0;
    const sunY = -116;
    const pulse = 1 + Math.sin(time * 2.6) * 0.06;

    // Halo solar quente
    const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, (isDrought ? 96 : 82) * pulse);
    halo.addColorStop(0, "rgba(254, 240, 138, 0.66)");
    halo.addColorStop(0.45, isDrought ? "rgba(245, 158, 11, 0.34)" : "rgba(251, 191, 36, 0.26)");
    halo.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, (isDrought ? 96 : 82) * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Raios do solzinho girando suavemente
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(time * 0.45);
    ctx.strokeStyle = "rgba(253, 224, 71, 0.95)";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";

    const rayCount = 12;
    for (let i = 0; i < rayCount; i++) {
      const angle = (i * Math.PI * 2) / rayCount;
      const r1 = 27;
      const r2 = i % 2 === 0 ? 41 : 36;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
      ctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
      ctx.stroke();
    }
    ctx.restore();

    // Disco do solzinho
    const sunGrad = ctx.createRadialGradient(sunX - 5, sunY - 5, 4, sunX, sunY, 24);
    sunGrad.addColorStop(0, "#fef9c3");
    sunGrad.addColorStop(0.55, "#fbbf24");
    sunGrad.addColorStop(1, "#f59e0b");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
    ctx.fill();

    // Se houver estiagem, exibe ondas de calor e partículas secas acima do pin
    if (isDrought) {
      ctx.strokeStyle = "rgba(253, 224, 71, 0.4)";
      ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        const baseX = i * 32;
        ctx.beginPath();
        for (let y = -18; y >= -74; y -= 6) {
          const waveX = baseX + Math.sin(y * 0.14 + time * 3.5 + i) * 5.2;
          if (y === -18) ctx.moveTo(waveX, y);
          else ctx.lineTo(waveX, y);
        }
        ctx.stroke();
      }

      for (const p of dustParticles) {
        p.ox += p.speedX;
        p.oy += p.speedY;
        if (p.ox > 105) p.ox = -105;
        if (p.oy < -145) p.oy = -22;

        ctx.fillStyle = `rgba(253, 186, 116, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.ox, p.oy, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /**
   * 3. Nublado: nuvem fofa em movimento com o solzinho espiando por trás, acima do pin.
   */
  function drawCloudWithSunBehindEffect() {
    const windFactor = Math.max(0.5, Math.min(1.6, activeEffect.windSpeed / 18));
    const sunX = -32;
    const sunY = -124;

    // Brilho suave do sol atrás da nuvem
    const halo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 64);
    halo.addColorStop(0, "rgba(254, 240, 138, 0.58)");
    halo.addColorStop(0.55, "rgba(251, 191, 36, 0.22)");
    halo.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 64, 0, Math.PI * 2);
    ctx.fill();

    // Raios do sol atrás da nuvem
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(time * 0.32);
    ctx.strokeStyle = "rgba(253, 224, 71, 0.88)";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI * 2) / 10;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 21, Math.sin(a) * 21);
      ctx.lineTo(Math.cos(a) * 31, Math.sin(a) * 31);
      ctx.stroke();
    }
    ctx.restore();

    // Disco do sol atrás da nuvem
    const sunGrad = ctx.createRadialGradient(sunX - 4, sunY - 4, 3, sunX, sunY, 19);
    sunGrad.addColorStop(0, "#fef9c3");
    sunGrad.addColorStop(0.6, "#fbbf24");
    sunGrad.addColorStop(1, "#f59e0b");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 18, 0, Math.PI * 2);
    ctx.fill();

    // Nuvens passando na frente do sol
    drawCloudCluster("cloudy", windFactor);
  }

  function drawCloudCluster(styleType, windFactor) {
    for (const c of clouds) {
      c.ox += c.speed * windFactor;
      if (c.ox > 110) c.ox = -110;

      const bob = Math.sin(time * 1.45 + c.phase) * 3.0;
      const x = c.ox;
      const y = c.oy + bob;

      const grad = ctx.createRadialGradient(x, y - 6, c.radius * 0.14, x, y, c.radius * 1.42);
      if (styleType === "storm") {
        grad.addColorStop(0, `rgba(148, 163, 184, ${c.alpha})`);
        grad.addColorStop(0.55, `rgba(51, 65, 85, ${c.alpha * 0.9})`);
        grad.addColorStop(1, "rgba(15, 23, 42, 0)");
      } else if (styleType === "rain") {
        grad.addColorStop(0, `rgba(226, 232, 240, ${c.alpha})`);
        grad.addColorStop(0.58, `rgba(100, 116, 139, ${c.alpha * 0.85})`);
        grad.addColorStop(1, "rgba(71, 85, 105, 0)");
      } else {
        grad.addColorStop(0, `rgba(255, 255, 255, ${c.alpha})`);
        grad.addColorStop(0.62, `rgba(226, 232, 240, ${c.alpha * 0.72})`);
        grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, c.radius * 1.32, 0, Math.PI * 2);
      ctx.arc(x - c.radius * 0.56, y + 4, c.radius * 0.94, 0, Math.PI * 2);
      ctx.arc(x + c.radius * 0.56, y + 5, c.radius * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    init,
    setWeather,
    clear,
    classifyMode
  };
})();
