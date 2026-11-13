import { useMemo, useState } from "react";

interface OrbitalTransferLabProps {
  onSendToAgent: (prompt: string) => void;
}

interface OrbitPreset {
  id: string;
  label: string;
  h1Km: number;
  h2Km: number;
}

const EARTH_MU = 398600.4418; // km^3 / s^2
const EARTH_RADIUS_KM = 6371.0;

const ORBIT_PRESETS: OrbitPreset[] = [
  { id: "leo-geo", label: "LEO → GEO (35,786 km)", h1Km: 400, h2Km: 35786 },
  { id: "leo-meo", label: "LEO → GPS MEO (20,200 km)", h1Km: 300, h2Km: 20200 },
  { id: "leo-iss", label: "Parking → ISS (415 km)", h1Km: 220, h2Km: 415 },
  { id: "leo-gto", label: "LEO → High Elliptic (60,000 km)", h1Km: 400, h2Km: 60000 },
];

export function OrbitalTransferLab({ onSendToAgent }: OrbitalTransferLabProps) {
  const [h1Km, setH1Km] = useState<number>(400);
  const [h2Km, setH2Km] = useState<number>(35786);

  const calc = useMemo(() => {
    const r1 = EARTH_RADIUS_KM + h1Km;
    const r2 = EARTH_RADIUS_KM + h2Km;
    const aTrans = (r1 + r2) / 2;

    const vCirc1 = Math.sqrt(EARTH_MU / r1);
    const vCirc2 = Math.sqrt(EARTH_MU / r2);

    const vTrans1 = Math.sqrt(EARTH_MU * (2 / r1 - 1 / aTrans));
    const vTrans2 = Math.sqrt(EARTH_MU * (2 / r2 - 1 / aTrans));

    const dv1 = Math.abs(vTrans1 - vCirc1);
    const dv2 = Math.abs(vCirc2 - vTrans2);
    const dvTotal = dv1 + dv2;

    const transferTimeSec =
      Math.PI * Math.sqrt(Math.pow(aTrans, 3) / EARTH_MU);
    const transferHours = transferTimeSec / 3600;

    return {
      r1,
      r2,
      aTrans,
      vCirc1,
      vCirc2,
      dv1,
      dv2,
      dvTotal,
      transferHours,
    };
  }, [h1Km, h2Km]);

  // SVG Hohmann geometry normalized to viewport
  const svgGeo = useMemo(() => {
    const size = 380;
    const cx = size / 2;
    const cy = size / 2;
    const maxR = Math.max(calc.r1, calc.r2);
    const scale = 155 / maxR;

    const r1Px = Math.max(24, calc.r1 * scale);
    const r2Px = Math.max(24, calc.r2 * scale);
    const earthPx = Math.max(10, Math.min(20, EARTH_RADIUS_KM * scale));

    const innerPx = Math.min(r1Px, r2Px);
    const outerPx = Math.max(r1Px, r2Px);

    const semiMajorPx = (innerPx + outerPx) / 2;
    const cOffsetPx = (outerPx - innerPx) / 2;
    const semiMinorPx = Math.sqrt(
      Math.max(1, semiMajorPx * semiMajorPx - cOffsetPx * cOffsetPx)
    );

    // Ellipse center shifted along X away from apoapsis/periapsis focus
    const ellipseCx = r2Px >= r1Px ? cx - cOffsetPx : cx + cOffsetPx;

    return {
      size,
      cx,
      cy,
      r1Px,
      r2Px,
      earthPx,
      semiMajorPx,
      semiMinorPx,
      ellipseCx,
    };
  }, [calc.r1, calc.r2]);

  return (
    <section
      aria-label="Hohmann Orbital Transfer Simulator"
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
            Hohmann Transfer Trajectory Lab
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Two-impulse coplanar vis-viva orbital transfer around Earth (
            <span className="font-mono text-slate-300">
              μ = 398,600.4 km³/s²
            </span>
            ).
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onSendToAgent(
              `Evaluate a coplanar Hohmann orbital transfer from ${h1Km.toLocaleString()} km circular Earth orbit to ${h2Km.toLocaleString()} km circular orbit. Computed burns: Δv₁ = ${calc.dv1.toFixed(3)} km/s, Δv₂ = ${calc.dv2.toFixed(3)} km/s, total Δv = ${calc.dvTotal.toFixed(3)} km/s, transfer time = ${calc.transferHours.toFixed(2)} hours. Explain the plane-change sensitivity and whether a bi-elliptic transfer could outperform Hohmann here.`
            )
          }
          className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
        >
          Evaluate Transfer in Chat
        </button>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap items-center gap-2">
        {ORBIT_PRESETS.map((preset) => {
          const active = h1Km === preset.h1Km && h2Km === preset.h2Km;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setH1Km(preset.h1Km);
                setH2Km(preset.h2Km);
              }}
              className={`rounded-md border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Controls & Telemetry Table */}
        <div className="flex flex-col justify-between space-y-6 rounded-lg border border-slate-800/90 bg-[#0B0F17] p-5 lg:col-span-6">
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <label
                  htmlFor="h1-slider"
                  className="text-xs font-medium text-slate-300"
                >
                  Initial Orbit Altitude (h₁)
                </label>
                <span className="font-mono text-sm font-semibold tabular-nums text-slate-100">
                  {h1Km.toLocaleString()} km
                </span>
              </div>
              <input
                id="h1-slider"
                type="range"
                min={160}
                max={40000}
                step={20}
                value={h1Km}
                onChange={(e) => setH1Km(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <div className="border-t border-slate-800/70 pt-4">
              <div className="mb-2 flex items-baseline justify-between">
                <label
                  htmlFor="h2-slider"
                  className="text-xs font-medium text-slate-300"
                >
                  Target Orbit Altitude (h₂)
                </label>
                <span className="font-mono text-sm font-semibold tabular-nums text-cyan-400">
                  {h2Km.toLocaleString()} km
                </span>
              </div>
              <input
                id="h2-slider"
                type="range"
                min={160}
                max={80000}
                step={50}
                value={h2Km}
                onChange={(e) => setH2Km(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-slate-800/80 pt-5">
            <div>
              <p className="text-xs text-slate-400">Injection Burn (Δv₁)</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-100">
                {calc.dv1.toFixed(3)}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  km/s
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Circularization Burn (Δv₂)</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-100">
                {calc.dv2.toFixed(3)}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  km/s
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Total Transfer Δv</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-cyan-400">
                {calc.dvTotal.toFixed(3)}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  km/s
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Transfer Coast Time</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-400">
                {calc.transferHours.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  hr
                </span>
              </p>
            </div>
          </div>

          <div className="border-t border-slate-800/70 pt-4 text-xs font-mono tabular-nums text-slate-400 flex flex-wrap gap-x-5 gap-y-1">
            <span>v_c1: {calc.vCirc1.toFixed(2)} km/s</span>
            <span>v_c2: {calc.vCirc2.toFixed(2)} km/s</span>
            <span>a_trans: {Math.round(calc.aTrans).toLocaleString()} km</span>
          </div>
        </div>

        {/* Orbital SVG Viewport */}
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-800/90 bg-[#07090E] p-5 lg:col-span-6">
          <div className="mb-3 flex w-full items-center justify-between text-xs text-slate-400">
            <span>Coplanar Trajectory Geometry</span>
            <span className="font-mono tabular-nums">
              r₁={Math.round(calc.r1).toLocaleString()} km · r₂=
              {Math.round(calc.r2).toLocaleString()} km
            </span>
          </div>

          <svg
            viewBox={`0 0 ${svgGeo.size} ${svgGeo.size}`}
            className="w-full max-w-[380px] cursor-crosshair"
            role="img"
            aria-label="Hohmann Transfer Orbital Geometry Diagram"
          >
            {/* Coordinate crosshair axes */}
            <line
              x1={svgGeo.cx}
              y1={12}
              x2={svgGeo.cx}
              y2={svgGeo.size - 12}
              stroke="#1E293B"
              strokeWidth="1"
            />
            <line
              x1={12}
              y1={svgGeo.cy}
              x2={svgGeo.size - 12}
              y2={svgGeo.cy}
              stroke="#1E293B"
              strokeWidth="1"
            />

            {/* Target Orbit */}
            <circle
              cx={svgGeo.cx}
              cy={svgGeo.cy}
              r={svgGeo.r2Px}
              fill="none"
              stroke="#334155"
              strokeWidth="1.5"
            />

            {/* Initial Orbit */}
            <circle
              cx={svgGeo.cx}
              cy={svgGeo.cy}
              r={svgGeo.r1Px}
              fill="none"
              stroke="#64748B"
              strokeDasharray="4 4"
              strokeWidth="1.5"
            />

            {/* Transfer Ellipse */}
            <ellipse
              cx={svgGeo.ellipseCx}
              cy={svgGeo.cy}
              rx={svgGeo.semiMajorPx}
              ry={svgGeo.semiMinorPx}
              fill="none"
              stroke="#06B6D4"
              strokeWidth="2"
            />

            {/* Earth body at focus */}
            <circle
              cx={svgGeo.cx}
              cy={svgGeo.cy}
              r={svgGeo.earthPx}
              fill="#1E3A5F"
              stroke="#38BDF8"
              strokeWidth="1.5"
            />

            {/* Burn Markers */}
            <circle
              cx={svgGeo.cx + svgGeo.r1Px}
              cy={svgGeo.cy}
              r="4.5"
              fill="#F59E0B"
            />
            <circle
              cx={svgGeo.cx - svgGeo.r2Px}
              cy={svgGeo.cy}
              r="4.5"
              fill="#06B6D4"
            />
          </svg>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-5 text-xs text-slate-400">
            <span>Initial Orbit (Dashed)</span>
            <span className="text-cyan-400">Transfer Ellipse (Cyan)</span>
            <span className="text-amber-400">Δv₁ Burn Node</span>
          </div>
        </div>
      </div>
    </section>
  );
}
