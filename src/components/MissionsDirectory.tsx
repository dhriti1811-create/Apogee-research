import { ArrowUpRight } from "lucide-react";

interface MissionsDirectoryProps {
  onSendToAgent: (prompt: string) => void;
}

interface MissionBrief {
  name: string;
  agency: string;
  regime: string;
  propulsion: string;
  summary: string;
  query: string;
}

const MISSIONS: MissionBrief[] = [
  {
    name: "Artemis Program",
    agency: "NASA / International Partners",
    regime: "Near-Rectilinear Halo Orbit (NRHO)",
    propulsion: "SLS Core + Orion ESM / Solar Electric PPE",
    summary:
      "Crewed cislunar architecture establishing sustained lunar orbit staging and surface return capability.",
    query:
      "Provide the latest live mission schedule, spacecraft readiness, and NRHO orbital mechanics details for NASA's Artemis program.",
  },
  {
    name: "Europa Clipper",
    agency: "NASA JPL",
    regime: "Jovian Gravity-Assist Trajectory",
    propulsion: "Hypergolic Dual-Mode Chemical Bipropellant",
    summary:
      "Outer solar system reconnaissance mission studying Europa's subsurface ocean habitability across dozens of close flybys.",
    query:
      "What is the current live trajectory status, cruise phase milestones, and radiation-mitigation orbit strategy of NASA's Europa Clipper?",
  },
  {
    name: "James Webb Space Telescope",
    agency: "NASA / ESA / CSA",
    regime: "Sun–Earth L2 Halo Orbit",
    propulsion: "Hydrazine Monopropellant Station-Keeping",
    summary:
      "6.5-meter cryogenic infrared observatory operating 1.5 million km from Earth in a halo orbit around Lagrange Point 2.",
    query:
      "Give an update on JWST's latest scientific discoveries, L2 station-keeping propellant status, and active observing cycle.",
  },
  {
    name: "Starship Orbital Program",
    agency: "SpaceX",
    regime: "Suborbital / LEO Refueling Architecture",
    propulsion: "Raptor Full-Flow Staged Combustion (CH4/LOX)",
    summary:
      "Fully reusable super-heavy launch system testing booster catch mechanics, orbital propellant transfer, and thermal protection.",
    query:
      "What are the latest Starship flight test milestones, Raptor engine upgrades, and orbital refueling plans?",
  },
  {
    name: "International Space Station",
    agency: "NASA / Roscosmos / ESA / JAXA / CSA",
    regime: "Low Earth Orbit (415 km · 51.6°)",
    propulsion: "Hypergolic Reboost & Visiting Cargo Vehicles",
    summary:
      "Continuously crewed microgravity laboratory executing atmospheric drag reboosts and orbital debris avoidance maneuvers.",
    query:
      "What is the current ISS Expedition status, active docked spacecraft manifest, and recent orbital reboost activity?",
  },
  {
    name: "Parker Solar Probe",
    agency: "NASA / APL",
    regime: "High-Eccentricity Solar Perihelion",
    propulsion: "Venus Gravity-Assist Angular Momentum Shedding",
    summary:
      "Fastest human-made spacecraft diving into the solar corona using sequential Venus flybys to lower perihelion.",
    query:
      "Report on Parker Solar Probe's most recent solar perihelion passes, peak heliocentric velocity, and coronal findings.",
  },
];

export function MissionsDirectory({ onSendToAgent }: MissionsDirectoryProps) {
  return (
    <section
      aria-label="Live Space Missions Research Directory"
      className="space-y-6"
    >
      <div className="border-b border-slate-800/80 pb-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
          Live Spaceflight & Deep-Space Missions
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Select an active program to dispatch a search-grounded status and
          orbital mechanics briefing in the Physics Agent.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {MISSIONS.map((mission) => (
          <article
            key={mission.name}
            className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#0B0F17] p-5 transition-colors hover:border-slate-700"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="text-cyan-400">{mission.agency}</span>
                <span aria-hidden="true">·</span>
                <span>{mission.regime}</span>
              </div>

              <h2 className="mt-2 font-display text-lg font-semibold text-slate-100">
                {mission.name}
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {mission.summary}
              </p>

              <p className="mt-3 font-mono text-xs text-slate-400">
                Propulsion: {mission.propulsion}
              </p>
            </div>

            <div className="mt-5 border-t border-slate-800/80 pt-3.5">
              <button
                type="button"
                onClick={() => onSendToAgent(mission.query)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 transition-colors hover:text-cyan-300 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                <span>Query Live Status in Agent</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
