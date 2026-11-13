import { useMemo, useState } from "react";

interface PropulsionLabProps {
  onSendToAgent: (prompt: string) => void;
}

interface EnginePreset {
  id: string;
  name: string;
  cycle: string;
  propellant: string;
  isp: number;
  dryMassKg: number;
  propMassKg: number;
}

const ENGINE_PRESETS: EnginePreset[] = [
  {
    id: "raptor",
    name: "Raptor Vacuum",
    cycle: "Full-Flow Staged Combustion",
    propellant: "LOX / CH4 (Methalox)",
    isp: 380,
    dryMassKg: 100000,
    propMassKg: 1200000,
  },
  {
    id: "rs25",
    name: "RS-25 SSME",
    cycle: "Fuel-Rich Staged Combustion",
    propellant: "LOX / LH2 (Hydrolox)",
    isp: 452,
    dryMassKg: 98000,
    propMassKg: 987000,
  },
  {
    id: "merlin",
    name: "Merlin 1D Vacuum",
    cycle: "Gas-Generator Cycle",
    propellant: "LOX / RP-1 (Kerolox)",
    isp: 348,
    dryMassKg: 4500,
    propMassKg: 107500,
  },
  {
    id: "hall",
    name: "AEPS Hall Thruster",
    cycle: "Solar Electric Ion",
    propellant: "Xenon Plasma",
    isp: 2600,
    dryMassKg: 2400,
    propMassKg: 600,
  },
];

const G0 = 9.80665;

export function PropulsionLab({ onSendToAgent }: PropulsionLabProps) {
  const [selectedPreset, setSelectedPreset] = useState<string>("raptor");
  const [isp, setIsp] = useState<number>(380);
  const [dryMass, setDryMass] = useState<number>(100000);
  const [propMass, setPropMass] = useState<number>(1200000);

  const applyPreset = (preset: EnginePreset) => {
    setSelectedPreset(preset.id);
    setIsp(preset.isp);
    setDryMass(preset.dryMassKg);
    setPropMass(preset.propMassKg);
  };

  const metrics = useMemo(() => {
    const m0 = dryMass + propMass;
    const mf = Math.max(1, dryMass);
    const massRatio = m0 / mf;
    const exhaustVelocity = isp * G0;
    const deltaV = exhaustVelocity * Math.log(massRatio);
    const propFraction = (propMass / m0) * 100;

    return {
      m0,
      mf,
      massRatio,
      exhaustVelocity,
      deltaV,
      propFraction,
    };
  }, [dryMass, propMass, isp]);

  // SVG plot geometry for Delta-V vs Mass Ratio (1.0 to 15.0)
  const chartData = useMemo(() => {
    const width = 560;
    const height = 260;
    const padL = 54;
    const padR = 20;
    const padT = 20;
    const padB = 38;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxRatio = Math.max(12, Math.ceil(metrics.massRatio * 1.15));
    const maxDv = isp * G0 * Math.log(maxRatio);

    const points: string[] = [];
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const r = 1 + ((maxRatio - 1) * i) / steps;
      const dv = isp * G0 * Math.log(r);
      const x = padL + ((r - 1) / (maxRatio - 1)) * plotW;
      const y = padT + plotH - (dv / maxDv) * plotH;
      points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }

    const activeX =
      padL + ((metrics.massRatio - 1) / (maxRatio - 1)) * plotW;
    const activeY =
      padT + plotH - (metrics.deltaV / maxDv) * plotH;

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      maxRatio,
      maxDv,
      polyline: points.join(" "),
      activeX,
      activeY,
    };
  }, [isp, metrics.deltaV, metrics.massRatio]);

  const activePresetObj = ENGINE_PRESETS.find((p) => p.id === selectedPreset);

  return (
    <section
      aria-label="Rocket Propulsion and Tsiolkovsky Solver"
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
            Propulsion & Tsiolkovsky Solver
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Model ideal stage velocity increment{" "}
            <span className="font-mono text-slate-300">
              Δv = Isp · g₀ · ln(m₀ / m_f)
            </span>{" "}
            across chemical and electric propulsion cycles.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onSendToAgent(
              `Analyze a rocket stage with Isp = ${isp} s, dry+payload mass = ${dryMass.toLocaleString()} kg, and propellant mass = ${propMass.toLocaleString()} kg (mass ratio ${metrics.massRatio.toFixed(2)}, theoretical Δv = ${(metrics.deltaV / 1000).toFixed(2)} km/s). What mission profiles can this stage accomplish, and what are the structural and gravity-loss trade-offs?`
            )
          }
          className="rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
        >
          Analyze Configuration in Chat
        </button>
      </div>

      {/* Preset Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {ENGINE_PRESETS.map((preset) => {
          const isCurrent =
            selectedPreset === preset.id &&
            isp === preset.isp &&
            dryMass === preset.dryMassKg &&
            propMass === preset.propMassKg;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className={`rounded-md border px-3.5 py-2 text-left transition-colors whitespace-nowrap shrink-0 ${
                isCurrent
                  ? "border-cyan-500/70 bg-cyan-500/10 text-cyan-300"
                  : "border-slate-800 bg-[#0B0F17] text-slate-300 hover:border-slate-700 hover:text-white"
              }`}
            >
              <span className="block text-xs font-semibold">{preset.name}</span>
              <span className="block text-[11px] text-slate-400">
                {preset.propellant}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Controls Column */}
        <div className="space-y-5 rounded-lg border border-slate-800/90 bg-[#0B0F17] p-5 lg:col-span-5">
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <label
                htmlFor="isp-slider"
                className="text-xs font-medium text-slate-300"
              >
                Vacuum Specific Impulse (Isp)
              </label>
              <span className="font-mono text-sm font-semibold tabular-nums text-cyan-400">
                {isp} s
              </span>
            </div>
            <input
              id="isp-slider"
              type="range"
              min={200}
              max={3200}
              step={2}
              value={isp}
              onChange={(e) => setIsp(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
            <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-slate-500">
              <span>200 s</span>
              <span>3,200 s</span>
            </div>
          </div>

          <div className="border-t border-slate-800/70 pt-4">
            <div className="mb-2 flex items-baseline justify-between">
              <label
                htmlFor="dry-mass-slider"
                className="text-xs font-medium text-slate-300"
              >
                Dry + Payload Mass (m_f)
              </label>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-100">
                {dryMass.toLocaleString()} kg
              </span>
            </div>
            <input
              id="dry-mass-slider"
              type="range"
              min={500}
              max={200000}
              step={500}
              value={dryMass}
              onChange={(e) => setDryMass(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
            <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-slate-500">
              <span>500 kg</span>
              <span>200,000 kg</span>
            </div>
          </div>

          <div className="border-t border-slate-800/70 pt-4">
            <div className="mb-2 flex items-baseline justify-between">
              <label
                htmlFor="prop-mass-slider"
                className="text-xs font-medium text-slate-300"
              >
                Propellant Mass (m_p)
              </label>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-100">
                {propMass.toLocaleString()} kg
              </span>
            </div>
            <input
              id="prop-mass-slider"
              type="range"
              min={500}
              max={1500000}
              step={500}
              value={propMass}
              onChange={(e) => setPropMass(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
            <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-slate-500">
              <span>500 kg</span>
              <span>1,500,000 kg</span>
            </div>
          </div>

          {activePresetObj && (
            <div className="border-t border-slate-800/70 pt-4 text-xs text-slate-400">
              <span className="text-slate-300 font-medium">
                Reference Cycle:
              </span>{" "}
              {activePresetObj.cycle}
            </div>
          )}
        </div>

        {/* Outputs + SVG Plot */}
        <div className="flex flex-col justify-between space-y-6 rounded-lg border border-slate-800/90 bg-[#0B0F17] p-5 lg:col-span-7">
          {/* 4-metric KPI strip */}
          <div className="grid grid-cols-2 gap-4 border-b border-slate-800/80 pb-5 sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-400">Total Delta-V</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-cyan-400">
                {(metrics.deltaV / 1000).toFixed(2)}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  km/s
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Exhaust Velocity</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-100">
                {(metrics.exhaustVelocity / 1000).toFixed(2)}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  km/s
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Mass Ratio</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-100">
                {metrics.massRatio.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  m₀/m_f
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Propellant Fraction</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-100">
                {metrics.propFraction.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  %
                </span>
              </p>
            </div>
          </div>

          {/* Logarithmic Efficiency Curve */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span>Delta-V Sensitivity Curve (Logarithmic Mass Ratio)</span>
              <span className="font-mono tabular-nums text-cyan-400">
                Operating Point: ({metrics.massRatio.toFixed(2)},{" "}
                {(metrics.deltaV / 1000).toFixed(2)} km/s)
              </span>
            </div>

            <svg
              viewBox={`0 0 ${chartData.width} ${chartData.height}`}
              className="w-full rounded border border-slate-800/80 bg-[#07090E]"
              role="img"
              aria-label="Tsiolkovsky Delta-V vs Mass Ratio curve"
            >
              {/* Horizontal grid lines */}
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y =
                  chartData.padT + chartData.plotH * (1 - frac);
                const val = ((chartData.maxDv * frac) / 1000).toFixed(1);
                return (
                  <g key={frac}>
                    <line
                      x1={chartData.padL}
                      y1={y}
                      x2={chartData.width - chartData.padR}
                      y2={y}
                      stroke="#1E293B"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={chartData.padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 font-mono text-[10px]"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Axes */}
              <line
                x1={chartData.padL}
                y1={chartData.padT}
                x2={chartData.padL}
                y2={chartData.padT + chartData.plotH}
                stroke="#334155"
              />
              <line
                x1={chartData.padL}
                y1={chartData.padT + chartData.plotH}
                x2={chartData.width - chartData.padR}
                y2={chartData.padT + chartData.plotH}
                stroke="#334155"
              />

              {/* Curve */}
              <polyline
                fill="none"
                stroke="#06B6D4"
                strokeWidth="2.2"
                points={chartData.polyline}
              />

              {/* Crosshair Lines */}
              <line
                x1={chartData.activeX}
                y1={chartData.padT}
                x2={chartData.activeX}
                y2={chartData.padT + chartData.plotH}
                stroke="#F59E0B"
                strokeOpacity="0.45"
                strokeDasharray="3 3"
              />
              <line
                x1={chartData.padL}
                y1={chartData.activeY}
                x2={chartData.width - chartData.padR}
                y2={chartData.activeY}
                stroke="#F59E0B"
                strokeOpacity="0.45"
                strokeDasharray="3 3"
              />
              <circle
                cx={chartData.activeX}
                cy={chartData.activeY}
                r="5"
                fill="#07090E"
                stroke="#F59E0B"
                strokeWidth="2"
              />

              {/* Axis Labels */}
              <text
                x={chartData.padL + chartData.plotW / 2}
                y={chartData.height - 8}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[10px]"
              >
                Mass Ratio (m₀ / m_f) · Max {chartData.maxRatio}
              </text>
              <text
                x={14}
                y={chartData.padT + chartData.plotH / 2}
                textAnchor="middle"
                transform={`rotate(-90 14 ${
                  chartData.padT + chartData.plotH / 2
                })`}
                className="fill-slate-400 font-mono text-[10px]"
              >
                Δv (km/s)
              </text>
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
