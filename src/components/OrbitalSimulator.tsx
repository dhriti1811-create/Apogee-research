import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Pause, Play, Plus, RotateCcw } from "lucide-react";

interface OrbitalSimulatorProps {
  onSendToAgent: (prompt: string) => void;
}

const EARTH_MU = 398600.4418; // km^3 / s^2
const EARTH_RADIUS_KM = 6371.0;
const KARMAN_ALT_KM = 100.0;

type OrbitRegime = "stable" | "escape" | "crash";

interface SimPreset {
  id: string;
  label: string;
  altitudeKm: number;
  velocityKmS: number;
}

const PRESETS: SimPreset[] = [
  {
    id: "circular-leo",
    label: "Circular LEO",
    altitudeKm: 600,
    velocityKmS: 7.56,
  },
  {
    id: "elliptical",
    label: "Elliptical Orbit",
    altitudeKm: 500,
    velocityKmS: 9.25,
  },
  {
    id: "crash",
    label: "Suborbital Crash",
    altitudeKm: 1200,
    velocityKmS: 5.1,
  },
  {
    id: "escape",
    label: "Earth Escape",
    altitudeKm: 800,
    velocityKmS: 11.15,
  },
];

interface SimState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  elapsedSec: number;
  crashed: boolean;
  escaped: boolean;
  trail: Array<{ x: number; y: number }>;
}

export function OrbitalSimulator({ onSendToAgent }: OrbitalSimulatorProps) {
  const [altitudeKm, setAltitudeKm] = useState<number>(500);
  const [velocityKmS, setVelocityKmS] = useState<number>(9.25);
  const [timeWarp, setTimeWarp] = useState<number>(250);
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [zoomFactor, setZoomFactor] = useState<number>(1);

  const [telemetry, setTelemetry] = useState<{
    currentAltKm: number;
    currentSpeedKmS: number;
    elapsedMin: number;
    crashed: boolean;
    escaped: boolean;
  }>({
    currentAltKm: 500,
    currentSpeedKmS: 9.25,
    elapsedMin: 0,
    crashed: false,
    escaped: false,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<SimState>({
    x: 0,
    y: -(EARTH_RADIUS_KM + 500),
    vx: 9.25,
    vy: 0,
    elapsedSec: 0,
    crashed: false,
    escaped: false,
    trail: [],
  });

  // Analytical Keplerian orbit parameters from initial state (r0, v0 tangential)
  const orbitParams = useMemo(() => {
    const r0 = EARTH_RADIUS_KM + altitudeKm;
    const v0 = velocityKmS;
    const vCirc = Math.sqrt(EARTH_MU / r0);
    const vEsc = Math.sqrt((2 * EARTH_MU) / r0);

    const specificEnergy = (v0 * v0) / 2 - EARTH_MU / r0; // km^2 / s^2
    const angularMomentum = r0 * v0; // km^2 / s

    const eccSq = Math.max(
      0,
      1 +
        (2 * specificEnergy * angularMomentum * angularMomentum) /
          (EARTH_MU * EARTH_MU)
    );
    const eccentricity = Math.sqrt(eccSq);

    let semiMajorKm: number | null = null;
    let periapsisAltKm = altitudeKm;
    let apoapsisAltKm: number | null = null;
    let periodMin: number | null = null;

    if (specificEnergy < 0) {
      semiMajorKm = -EARTH_MU / (2 * specificEnergy);
      const rp = semiMajorKm * (1 - eccentricity);
      const ra = semiMajorKm * (1 + eccentricity);
      periapsisAltKm = rp - EARTH_RADIUS_KM;
      apoapsisAltKm = ra - EARTH_RADIUS_KM;
      periodMin =
        (2 * Math.PI * Math.sqrt(Math.pow(semiMajorKm, 3) / EARTH_MU)) / 60;
    } else {
      const rp =
        ((angularMomentum * angularMomentum) / EARTH_MU) / (1 + eccentricity);
      periapsisAltKm = rp - EARTH_RADIUS_KM;
    }

    let regime: OrbitRegime = "stable";
    if (specificEnergy >= 0) {
      regime = "escape";
    } else if (periapsisAltKm <= 0) {
      regime = "crash";
    }

    return {
      r0,
      v0,
      vCirc,
      vEsc,
      specificEnergy,
      eccentricity,
      semiMajorKm,
      periapsisAltKm,
      apoapsisAltKm,
      periodMin,
      regime,
    };
  }, [altitudeKm, velocityKmS]);

  const resetSimulation = useCallback(
    (alt = altitudeKm, vel = velocityKmS, autoPlay = true) => {
      const r0 = EARTH_RADIUS_KM + alt;
      simRef.current = {
        x: 0,
        y: -r0,
        vx: vel,
        vy: 0,
        elapsedSec: 0,
        crashed: false,
        escaped: false,
        trail: [{ x: 0, y: -r0 }],
      };
      setTelemetry({
        currentAltKm: alt,
        currentSpeedKmS: vel,
        elapsedMin: 0,
        crashed: false,
        escaped: false,
      });
      setIsRunning(autoPlay);
    },
    [altitudeKm, velocityKmS]
  );

  // Relaunch whenever slider values change so user immediately sees trajectory response
  useEffect(() => {
    resetSimulation(altitudeKm, velocityKmS, true);
  }, [altitudeKm, velocityKmS, resetSimulation]);

  // Physics loop + HTML5 Canvas renderer
  useEffect(() => {
    let animationFrameId = 0;
    let lastTimestamp = performance.now();
    let frameCounter = 0;

    const accelAt = (x: number, y: number) => {
      const r2 = x * x + y * y;
      const r = Math.sqrt(r2);
      const factor = -EARTH_MU / (r2 * r);
      return { ax: factor * x, ay: factor * y };
    };

    const stepPhysics = (dtSimSeconds: number) => {
      const s = simRef.current;
      if (s.crashed || s.escaped) return;

      const subStepSec = 2.0;
      const steps = Math.max(1, Math.min(400, Math.round(dtSimSeconds / subStepSec)));
      const h = dtSimSeconds / steps;

      for (let i = 0; i < steps; i++) {
        // Velocity Verlet symplectic step
        const a1 = accelAt(s.x, s.y);
        const nx = s.x + s.vx * h + 0.5 * a1.ax * h * h;
        const ny = s.y + s.vy * h + 0.5 * a1.ay * h * h;

        const rNext = Math.sqrt(nx * nx + ny * ny);
        if (rNext <= EARTH_RADIUS_KM) {
          const clampRatio = EARTH_RADIUS_KM / rNext;
          s.x = nx * clampRatio;
          s.y = ny * clampRatio;
          s.vx = 0;
          s.vy = 0;
          s.crashed = true;
          s.trail.push({ x: s.x, y: s.y });
          break;
        }

        const a2 = accelAt(nx, ny);
        s.vx = s.vx + 0.5 * (a1.ax + a2.ax) * h;
        s.vy = s.vy + 0.5 * (a1.ay + a2.ay) * h;
        s.x = nx;
        s.y = ny;
        s.elapsedSec += h;

        if (rNext > 110000) {
          s.escaped = true;
          break;
        }
      }

      const lastTrail = s.trail[s.trail.length - 1];
      if (
        !lastTrail ||
        Math.hypot(s.x - lastTrail.x, s.y - lastTrail.y) > 180
      ) {
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 900) {
          s.trail.shift();
        }
      }
    };

    const drawCanvas = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const width = Math.max(300, Math.floor(rect.width));
      const height = Math.max(360, Math.floor(rect.height));

      if (
        canvas.width !== Math.floor(width * dpr) ||
        canvas.height !== Math.floor(height * dpr)
      ) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = "#06080E";
      ctx.fillRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const minDim = Math.min(width, height);

      // Adaptive world radius in km so elliptical apoapsis fits comfortably
      const targetMaxKm =
        orbitParams.apoapsisAltKm !== null
          ? Math.min(
              62000,
              Math.max(18000, (EARTH_RADIUS_KM + orbitParams.apoapsisAltKm) * 1.18)
            )
          : Math.max(26000, orbitParams.r0 * 2.8);

      const viewRadiusKm = targetMaxKm / zoomFactor;
      const pxPerKm = (minDim * 0.44) / viewRadiusKm;

      const toScreen = (wx: number, wy: number) => ({
        sx: cx + wx * pxPerKm,
        sy: cy + wy * pxPerKm,
      });

      // Polar reference grid rings
      const ringRadiiKm = [10000, 20000, 30000, 42164, 60000];
      ctx.lineWidth = 1;
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillStyle = "rgba(148, 163, 184, 0.42)";

      for (const rk of ringRadiiKm) {
        const rp = rk * pxPerKm;
        if (rp > 28 && rp < minDim * 0.68) {
          ctx.beginPath();
          ctx.arc(cx, cy, rp, 0, Math.PI * 2);
          ctx.strokeStyle =
            rk === 42164
              ? "rgba(6, 182, 212, 0.14)"
              : "rgba(30, 41, 59, 0.65)";
          ctx.setLineDash(rk === 42164 ? [4, 4] : []);
          ctx.stroke();
          ctx.setLineDash([]);
          const label = rk === 42164 ? "GEO" : `${rk / 1000}k km`;
          ctx.fillText(label, cx + 6, cy - rp + 12);
        }
      }

      // Crosshair axes
      ctx.beginPath();
      ctx.moveTo(cx, 12);
      ctx.lineTo(cx, height - 12);
      ctx.moveTo(12, cy);
      ctx.lineTo(width - 12, cy);
      ctx.strokeStyle = "rgba(30, 41, 59, 0.55)";
      ctx.stroke();

      // Predicted theoretical trajectory preview (dashed ghost conic)
      ctx.beginPath();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle =
        orbitParams.regime === "escape"
          ? "rgba(245, 158, 11, 0.35)"
          : orbitParams.regime === "crash"
          ? "rgba(244, 63, 94, 0.35)"
          : "rgba(148, 163, 184, 0.28)";
      ctx.lineWidth = 1.25;

      const e = orbitParams.eccentricity;
      const pLatus =
        (orbitParams.r0 * orbitParams.v0 * orbitParams.r0 * orbitParams.v0) /
        EARTH_MU;
      // Launch is at theta=0 (top: x=0, y=-r0); if v0 < vCirc, launch is apoapsis (cos theta = -1 at pi)
      const atApoapsis = orbitParams.v0 < orbitParams.vCirc;
      let startedGhost = false;
      for (let i = 0; i <= 240; i++) {
        const nu = (i / 240) * Math.PI * 2;
        const denom = atApoapsis ? 1 - e * Math.cos(nu) : 1 + e * Math.cos(nu);
        if (denom <= 0.04) {
          startedGhost = false;
          continue;
        }
        const r = pLatus / denom;
        if (r > viewRadiusKm * 2.5 || r < EARTH_RADIUS_KM * 0.6) {
          startedGhost = false;
          continue;
        }
        const wx = r * Math.sin(nu);
        const wy = -r * Math.cos(nu);
        const pt = toScreen(wx, wy);
        if (!startedGhost) {
          ctx.moveTo(pt.sx, pt.sy);
          startedGhost = true;
        } else {
          ctx.lineTo(pt.sx, pt.sy);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Atmosphere Karman boundary ring
      const karmanPx = (EARTH_RADIUS_KM + KARMAN_ALT_KM) * pxPerKm;
      ctx.beginPath();
      ctx.arc(cx, cy, karmanPx, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Earth body
      const earthPx = Math.max(8, EARTH_RADIUS_KM * pxPerKm);
      const earthGrad = ctx.createRadialGradient(
        cx - earthPx * 0.3,
        cy - earthPx * 0.3,
        earthPx * 0.15,
        cx,
        cy,
        earthPx
      );
      earthGrad.addColorStop(0, "#2563EB");
      earthGrad.addColorStop(0.55, "#1E3A8A");
      earthGrad.addColorStop(1, "#0F172A");

      ctx.beginPath();
      ctx.arc(cx, cy, earthPx, 0, Math.PI * 2);
      ctx.fillStyle = earthGrad;
      ctx.fill();
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Earth equatorial & meridian lines for scale depth
      if (earthPx > 14) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, earthPx, earthPx * 0.32, -0.25, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(125, 211, 252, 0.2)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Simulated Satellite Trail
      const s = simRef.current;
      if (s.trail.length > 1) {
        for (let i = 1; i < s.trail.length; i++) {
          const p0 = toScreen(s.trail[i - 1].x, s.trail[i - 1].y);
          const p1 = toScreen(s.trail[i].x, s.trail[i].y);
          const alpha = 0.15 + 0.85 * (i / s.trail.length);
          ctx.beginPath();
          ctx.moveTo(p0.sx, p0.sy);
          ctx.lineTo(p1.sx, p1.sy);
          ctx.strokeStyle = s.crashed
            ? `rgba(244, 63, 94, ${alpha.toFixed(2)})`
            : orbitParams.regime === "escape"
            ? `rgba(245, 158, 11, ${alpha.toFixed(2)})`
            : `rgba(6, 182, 212, ${alpha.toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Satellite Marker & Velocity Vector
      const satPos = toScreen(s.x, s.y);
      if (s.crashed) {
        ctx.beginPath();
        ctx.arc(satPos.sx, satPos.sy, 7, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(244, 63, 94, 0.25)";
        ctx.fill();
        ctx.strokeStyle = "#F43F5E";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        // Velocity arrow
        const speed = Math.hypot(s.vx, s.vy);
        if (speed > 0.01) {
          const vecLen = Math.min(44, Math.max(16, speed * 2.8));
          const ux = s.vx / speed;
          const uy = s.vy / speed;
          ctx.beginPath();
          ctx.moveTo(satPos.sx, satPos.sy);
          ctx.lineTo(satPos.sx + ux * vecLen, satPos.sy + uy * vecLen);
          ctx.strokeStyle = "#F59E0B";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Spacecraft dot + reticle ring
        ctx.beginPath();
        ctx.arc(satPos.sx, satPos.sy, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#F8FAFC";
        ctx.fill();
        ctx.strokeStyle =
          orbitParams.regime === "escape" ? "#F59E0B" : "#06B6D4";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dtReal = Math.min(0.05, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      if (isRunning) {
        stepPhysics(dtReal * timeWarp);
      }

      drawCanvas();

      frameCounter++;
      if (frameCounter % 4 === 0) {
        const s = simRef.current;
        const r = Math.hypot(s.x, s.y);
        const speed = Math.hypot(s.vx, s.vy);
        setTelemetry({
          currentAltKm: Math.max(0, r - EARTH_RADIUS_KM),
          currentSpeedKmS: speed,
          elapsedMin: s.elapsedSec / 60,
          crashed: s.crashed,
          escaped: s.escaped,
        });
      }

      animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isRunning, orbitParams, timeWarp, zoomFactor]);

  const statusDisplay = useMemo(() => {
    if (telemetry.crashed) {
      return {
        glyph: "✖",
        label: "Surface Impact Detected",
        tone: "text-rose-400",
      };
    }
    if (orbitParams.regime === "crash") {
      return {
        glyph: "✖",
        label: "Suborbital Crash Trajectory",
        tone: "text-rose-400",
      };
    }
    if (orbitParams.regime === "escape") {
      return {
        glyph: "▲",
        label: telemetry.escaped
          ? "Escaped Earth Gravity Well"
          : "Hyperbolic Escape Trajectory",
        tone: "text-amber-400",
      };
    }
    return {
      glyph: "●",
      label:
        orbitParams.eccentricity < 0.03
          ? "Stable Circular Orbit"
          : "Stable Elliptical Orbit",
      tone: "text-emerald-400",
    };
  }, [orbitParams.eccentricity, orbitParams.regime, telemetry.crashed, telemetry.escaped]);

  const handleAnalyzeOrbit = () => {
    const outcomeText =
      orbitParams.regime === "crash"
        ? `Suborbital impact (periapsis ${orbitParams.periapsisAltKm.toFixed(0)} km below Earth's surface)`
        : orbitParams.regime === "escape"
        ? `Hyperbolic escape trajectory (v₀ ${velocityKmS.toFixed(2)} km/s ≥ escape velocity ${orbitParams.vEsc.toFixed(2)} km/s)`
        : `Stable elliptical orbit (periapsis ${orbitParams.periapsisAltKm.toFixed(0)} km, apoapsis ${orbitParams.apoapsisAltKm?.toFixed(0)} km, eccentricity ${orbitParams.eccentricity.toFixed(3)}, period ${orbitParams.periodMin?.toFixed(1)} min)`;

    onSendToAgent(
      `Analyze my 2D Orbital Simulator setup around Earth:\n` +
        `- Initial launch altitude: ${altitudeKm.toLocaleString()} km (radius r₀ = ${(EARTH_RADIUS_KM + altitudeKm).toLocaleString()} km)\n` +
        `- Initial tangential velocity: ${velocityKmS.toFixed(2)} km/s\n` +
        `- Local circular velocity: ${orbitParams.vCirc.toFixed(2)} km/s | Escape velocity: ${orbitParams.vEsc.toFixed(2)} km/s\n` +
        `- Specific orbital energy (ε): ${orbitParams.specificEnergy.toFixed(2)} km²/s²\n` +
        `- Computed outcome: ${outcomeText}\n\n` +
        `Explain the orbital mechanics governing this trajectory, why this velocity/altitude produces this outcome, and what delta-v burn at periapsis or apoapsis would circularize or reshape it.`
    );
  };

  return (
    <section
      aria-label="Interactive 2D Orbital Trajectory Simulator"
      className="space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
            2D Orbital Trajectory Simulator
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time Newtonian gravity integrator (
            <span className="font-mono text-slate-300">
              a = −μr / |r|³
            </span>
            ). Adjust injection altitude and tangential velocity to test stable
            orbits, escape trajectories, or atmospheric impact.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAnalyzeOrbit}
          className="rounded-md bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
        >
          Analyze Current Orbit with Agent
        </button>
      </div>

      {/* Presets Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((preset) => {
          const active =
            altitudeKm === preset.altitudeKm &&
            Math.abs(velocityKmS - preset.velocityKmS) < 0.02;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setAltitudeKm(preset.altitudeKm);
                setVelocityKmS(preset.velocityKmS);
              }}
              className={`min-h-[40px] rounded-md border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? "border-cyan-500/70 bg-cyan-500/10 text-cyan-300"
                  : "border-slate-800 bg-[#0B0F17] text-slate-300 hover:border-slate-700 hover:text-white"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Main Split Console: Controls + Canvas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left Touch-Friendly Controls & Keplerian Readouts */}
        <div className="flex flex-col justify-between space-y-6 rounded-lg border border-slate-800/90 bg-[#0B0F17] p-5 lg:col-span-5">
          <div className="space-y-6">
            {/* Altitude Touch Slider */}
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <label
                  htmlFor="sim-altitude-slider"
                  className="text-xs font-medium text-slate-300"
                >
                  Initial Launch Altitude (h₀)
                </label>
                <span className="font-mono text-base font-semibold tabular-nums text-slate-100">
                  {altitudeKm.toLocaleString()} km
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Decrease launch altitude by 100 km"
                  onClick={() =>
                    setAltitudeKm((prev) => Math.max(200, prev - 100))
                  }
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-800 bg-[#07090E] text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  id="sim-altitude-slider"
                  type="range"
                  min={200}
                  max={12000}
                  step={50}
                  value={altitudeKm}
                  onChange={(e) => setAltitudeKm(Number(e.target.value))}
                  className="h-11 w-full cursor-pointer touch-none accent-cyan-400 [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:w-6"
                />
                <button
                  type="button"
                  aria-label="Increase launch altitude by 100 km"
                  onClick={() =>
                    setAltitudeKm((prev) => Math.min(12000, prev + 100))
                  }
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-800 bg-[#07090E] text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-slate-500">
                <span>200 km</span>
                <span>12,000 km</span>
              </div>
            </div>

            {/* Velocity Touch Slider */}
            <div className="border-t border-slate-800/70 pt-5">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <label
                  htmlFor="sim-velocity-slider"
                  className="text-xs font-medium text-slate-300"
                >
                  Initial Launch Velocity (v₀)
                </label>
                <span className="font-mono text-base font-semibold tabular-nums text-cyan-400">
                  {velocityKmS.toFixed(2)} km/s
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Decrease launch velocity by 0.10 km/s"
                  onClick={() =>
                    setVelocityKmS((prev) =>
                      Number(Math.max(2.0, prev - 0.1).toFixed(2))
                    )
                  }
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-800 bg-[#07090E] text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  id="sim-velocity-slider"
                  type="range"
                  min={2.0}
                  max={13.5}
                  step={0.05}
                  value={velocityKmS}
                  onChange={(e) => setVelocityKmS(Number(e.target.value))}
                  className="h-11 w-full cursor-pointer touch-none accent-cyan-400 [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:w-6"
                />
                <button
                  type="button"
                  aria-label="Increase launch velocity by 0.10 km/s"
                  onClick={() =>
                    setVelocityKmS((prev) =>
                      Number(Math.min(13.5, prev + 0.1).toFixed(2))
                    )
                  }
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-800 bg-[#07090E] text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-slate-500">
                <span>2.00 km/s</span>
                <span>
                  v_circ {orbitParams.vCirc.toFixed(2)} · v_esc{" "}
                  {orbitParams.vEsc.toFixed(2)}
                </span>
                <span>13.50 km/s</span>
              </div>
            </div>

            {/* Playback & Time Warp Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/70 pt-5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsRunning((prev) => !prev)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-slate-700 bg-[#0F1522] px-4 py-2 text-xs font-medium text-slate-100 hover:border-cyan-500/60 whitespace-nowrap shrink-0"
                >
                  {isRunning ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Resume</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => resetSimulation(altitudeKm, velocityKmS, true)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-slate-800 bg-[#07090E] px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Relaunch</span>
                </button>
              </div>

              <div
                role="group"
                aria-label="Simulation Time Warp"
                className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#07090E] p-1"
              >
                {[100, 250, 600].map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => setTimeWarp(speed)}
                    className={`min-h-[34px] rounded px-2.5 py-1 font-mono text-xs tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      timeWarp === speed
                        ? "bg-cyan-500/15 text-cyan-300"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {speed}×
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Analytical Orbital Elements Summary */}
          <div className="grid grid-cols-2 gap-4 border-t border-slate-800/80 pt-5">
            <div>
              <p className="text-xs text-slate-400">Eccentricity (e)</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-100">
                {orbitParams.eccentricity.toFixed(3)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Specific Energy (ε)</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-100">
                {orbitParams.specificEnergy.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  km²/s²
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Periapsis Altitude</p>
              <p
                className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                  orbitParams.periapsisAltKm <= 0
                    ? "text-rose-400"
                    : "text-slate-100"
                }`}
              >
                {Math.round(orbitParams.periapsisAltKm).toLocaleString()} km
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Apoapsis Altitude</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-cyan-400">
                {orbitParams.apoapsisAltKm !== null
                  ? `${Math.round(orbitParams.apoapsisAltKm).toLocaleString()} km`
                  : "Unbounded (∞)"}
              </p>
            </div>
          </div>
        </div>

        {/* Right HTML5 Canvas Viewport */}
        <div className="flex flex-col rounded-lg border border-slate-800/90 bg-[#06080E] lg:col-span-7 overflow-hidden">
          {/* Canvas Top Telemetry Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0B0F17] px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-medium">
              <span className={statusDisplay.tone}>
                {statusDisplay.glyph} {statusDisplay.label}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Zoom out orbital view"
                onClick={() =>
                  setZoomFactor((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                }
                className="min-h-[36px] rounded border border-slate-800 bg-[#07090E] px-2.5 font-mono text-xs text-slate-300 hover:border-slate-700 hover:text-white"
              >
                Zoom −
              </button>
              <button
                type="button"
                aria-label="Reset orbital zoom"
                onClick={() => setZoomFactor(1)}
                className="min-h-[36px] rounded border border-slate-800 bg-[#07090E] px-2.5 font-mono text-xs tabular-nums text-slate-400 hover:border-slate-700 hover:text-white"
              >
                {zoomFactor.toFixed(2)}×
              </button>
              <button
                type="button"
                aria-label="Zoom in orbital view"
                onClick={() =>
                  setZoomFactor((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))
                }
                className="min-h-[36px] rounded border border-slate-800 bg-[#07090E] px-2.5 font-mono text-xs text-slate-300 hover:border-slate-700 hover:text-white"
              >
                Zoom +
              </button>
            </div>
          </div>

          {/* HTML5 Canvas Stage */}
          <div
            ref={containerRef}
            className="relative min-h-[420px] flex-1 w-full"
          >
            <canvas
              ref={canvasRef}
              className="block h-full w-full cursor-crosshair"
            />

            {/* Live Telemetry Overlay HUD */}
            <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/60 bg-[#06080E]/85 px-3 py-2 font-mono text-xs tabular-nums text-slate-300">
              <span>
                ALT:{" "}
                <strong className="text-slate-100">
                  {Math.round(telemetry.currentAltKm).toLocaleString()} km
                </strong>
              </span>
              <span>
                VEL:{" "}
                <strong className="text-cyan-400">
                  {telemetry.currentSpeedKmS.toFixed(2)} km/s
                </strong>
              </span>
              <span>
                T+:{" "}
                <strong className="text-slate-100">
                  {telemetry.elapsedMin.toFixed(1)} min
                </strong>
              </span>
              {orbitParams.periodMin !== null && (
                <span>
                  PERIOD:{" "}
                  <strong className="text-slate-100">
                    {orbitParams.periodMin.toFixed(1)} min
                  </strong>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
