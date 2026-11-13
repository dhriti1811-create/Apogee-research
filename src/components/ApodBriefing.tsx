import { useState } from "react";
import { ArrowUpRight, ChevronDown, ChevronUp, RefreshCw, Telescope } from "lucide-react";
import type { ApodBriefingResult } from "../types/space";

interface ApodBriefingProps {
  briefing: ApodBriefingResult | null;
  isLoading: boolean;
  error: string | null;
  onFetchApod: () => void;
  onAnalyzeInChat: (briefing: ApodBriefingResult) => void;
}

export function ApodBriefing({
  briefing,
  isLoading,
  error,
  onFetchApod,
  onAnalyzeInChat,
}: ApodBriefingProps) {
  const [imageError, setImageError] = useState(false);
  const [showFullNotes, setShowFullNotes] = useState(false);

  const handleFetchClick = () => {
    setImageError(false);
    onFetchApod();
  };

  return (
    <aside
      aria-label="NASA Astronomy Picture of the Day Briefing"
      className="flex min-h-[580px] flex-col rounded-lg border border-slate-800/90 bg-[#0B0F17] lg:h-[calc(100vh-112px)]"
    >
      {/* Header with primary NASA fetch CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold tracking-tight text-slate-100">
            NASA Daily Space Feed
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Astronomy Picture of the Day · DEMO_KEY
          </p>
        </div>

        <button
          type="button"
          onClick={handleFetchClick}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
          />
          <span>
            {isLoading ? "Fetching Space Data..." : "Fetch Today's Space Data"}
          </span>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5">
        {error && (
          <div
            role="alert"
            className="mb-4 rounded-md border border-rose-500/40 bg-rose-950/25 p-4 text-xs leading-relaxed text-rose-200"
          >
            <p className="font-semibold text-rose-100">
              Unable to retrieve NASA APOD feed
            </p>
            <p className="mt-1 text-rose-200/90">{error}</p>
          </div>
        )}

        {!briefing && !isLoading && !error && (
          <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-md border border-dashed border-slate-800 bg-[#080B11] px-6 py-10 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-md border border-slate-800 bg-[#0E1420] text-cyan-400">
              <Telescope className="h-6 w-6" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Live NASA APOD Science Synthesis
            </h3>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-400">
              Pull today&apos;s featured astronomical observation directly from
              NASA&apos;s APOD endpoint using DEMO_KEY and distill the underlying
              astrophysics into 3 key bullet points.
            </p>
            <button
              type="button"
              onClick={handleFetchClick}
              className="mt-5 inline-flex items-center gap-2 rounded-md border border-cyan-500/50 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              Fetch Today&apos;s Space Data
            </button>
          </div>
        )}

        {isLoading && !briefing && (
          <div className="space-y-4">
            <div className="aspect-[16/10] w-full rounded-md border border-slate-800 bg-[#0E1420] p-6 flex flex-col items-center justify-center text-center">
              <p className="font-mono text-xs text-cyan-400">
                Contacting api.nasa.gov/planetary/apod...
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                Synthesizing 3-point astrophysical briefing
              </p>
            </div>
            <div className="space-y-2.5 pt-2">
              <div className="h-4 w-2/3 rounded bg-slate-800/70" />
              <div className="h-3 w-full rounded bg-slate-800/50" />
              <div className="h-3 w-5/6 rounded bg-slate-800/50" />
              <div className="h-3 w-4/5 rounded bg-slate-800/50" />
            </div>
          </div>
        )}

        {briefing && (
          <div className="space-y-5">
            {briefing.archiveNote && (
              <p className="text-xs text-amber-300/90">
                {briefing.archiveNote}
              </p>
            )}

            {/* Observation Media Container */}
            <div className="relative overflow-hidden rounded-md border border-slate-800/90 bg-[#07090E]">
              {briefing.apod.media_type === "image" &&
              !imageError &&
              !briefing.apod.url.includes("nasa-logo") ? (
                <div className="relative aspect-[16/10] w-full">
                  <img
                    src={briefing.apod.url}
                    alt={
                      briefing.apod.title === "NASA Science"
                        ? briefing.summary.keyPhenomenon
                        : briefing.apod.title
                    }
                    referrerPolicy="no-referrer"
                    onError={() => setImageError(true)}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07090E] via-[#07090E]/35 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                      <time className="font-mono tabular-nums text-cyan-300">
                        {briefing.apod.date}
                      </time>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        {briefing.apod.copyright
                          ? `Credit: ${briefing.apod.copyright.trim()}`
                          : "NASA Public Archive"}
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-semibold leading-snug text-white">
                      {briefing.apod.title === "NASA Science"
                        ? briefing.summary.keyPhenomenon
                        : briefing.apod.title}
                    </h3>
                  </div>
                </div>
              ) : briefing.apod.media_type === "video" ? (
                <div className="space-y-2">
                  <div className="aspect-video w-full">
                    <iframe
                      src={briefing.apod.url}
                      title={briefing.apod.title}
                      className="h-full w-full border-0"
                      allowFullScreen
                    />
                  </div>
                  <div className="px-4 pb-3">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <time className="font-mono tabular-nums text-cyan-400">
                        {briefing.apod.date}
                      </time>
                      <span aria-hidden="true">·</span>
                      <span>Video Observation</span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-semibold text-slate-100">
                      {briefing.apod.title}
                    </h3>
                  </div>
                </div>
              ) : (
                <div className="flex aspect-[16/10] flex-col items-center justify-center bg-gradient-to-br from-[#0B1220] to-[#07090E] p-6 text-center">
                  <Telescope className="mb-2 h-8 w-8 text-cyan-400/80" />
                  <p className="font-display text-base font-semibold text-slate-100">
                    {briefing.apod.title === "NASA Science"
                      ? briefing.summary.keyPhenomenon
                      : briefing.apod.title}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-400">
                    {briefing.apod.date}
                    {briefing.apod.copyright
                      ? ` · ${briefing.apod.copyright.trim()}`
                      : ""}
                  </p>
                </div>
              )}
            </div>

            {/* 3-Bullet Science Summary */}
            <div className="space-y-3 border-t border-slate-800/80 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-cyan-400">
                    {briefing.summary.domain}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-400">
                    {briefing.summary.keyPhenomenon}
                  </span>
                </div>
                {briefing.apod.hdurl && (
                  <a
                    href={briefing.apod.hdurl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-cyan-400 whitespace-nowrap shrink-0"
                  >
                    <span>HD Image</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                )}
              </div>

              <h4 className="font-display text-sm font-semibold text-slate-100">
                Science Summary (3 Key Points)
              </h4>

              <ul className="space-y-3">
                {briefing.summary.bullets.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 text-sm leading-relaxed text-slate-200"
                  >
                    <span className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-cyan-400">
                      0{idx + 1}
                    </span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Secondary Actions & Expandable Full Explanation */}
            <div className="space-y-3 border-t border-slate-800/80 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onAnalyzeInChat(briefing)}
                  className="rounded-md border border-cyan-500/50 bg-cyan-500/10 px-3.5 py-2 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/20 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  Analyze Observation in Chat
                </button>

                <button
                  type="button"
                  onClick={() => setShowFullNotes((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap shrink-0"
                >
                  <span>
                    {showFullNotes ? "Hide NASA Notes" : "Read Full NASA Notes"}
                  </span>
                  {showFullNotes ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {showFullNotes && (
                <p className="rounded-md border border-slate-800/80 bg-[#080B11] p-3.5 text-xs leading-relaxed text-slate-300">
                  {briefing.apod.explanation}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
