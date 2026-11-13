import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";
import { ArrowUpRight, CornerDownLeft, Send } from "lucide-react";
import type { ChatMessage, TopicFocus } from "../types/space";

interface PhysicsChatProps {
  messages: ChatMessage[];
  isLoading: boolean;
  topicFocus: TopicFocus;
  onChangeTopicFocus: (focus: TopicFocus) => void;
  onSendMessage: (content: string) => void;
  apodTitle?: string | null;
}

const TOPIC_TABS: Array<{ id: TopicFocus; label: string }> = [
  { id: "all", label: "All Topics" },
  { id: "propulsion", label: "Propulsion" },
  { id: "orbital", label: "Orbital Mechanics" },
  { id: "missions", label: "Live Missions" },
];

const STARTER_PROMPTS: Array<{ topic: string; prompt: string }> = [
  {
    topic: "Propulsion",
    prompt:
      "Compare full-flow staged combustion methalox engines against closed-cycle kerolox engines in specific impulse and chamber pressure.",
  },
  {
    topic: "Orbital Mechanics",
    prompt:
      "Derive the delta-v budget for a Hohmann transfer from a 400 km LEO parking orbit to geostationary orbit.",
  },
  {
    topic: "Live Missions",
    prompt:
      "What is the current operational status and science target schedule of NASA's Europa Clipper and JWST?",
  },
  {
    topic: "Astrodynamics",
    prompt:
      "Why does performing an impulsive burn at periapsis maximize orbital energy gain via the Oberth effect?",
  },
];

export function PhysicsChat({
  messages,
  isLoading,
  topicFocus,
  onChangeTopicFocus,
  onSendMessage,
  apodTitle,
}: PhysicsChatProps) {
  const [input, setInput] = useState("");
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSendMessage(trimmed);
    setInput("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <section
      aria-label="Orbital Physics and Propulsion Agent"
      className="flex min-h-[580px] flex-col rounded-lg border border-slate-800/90 bg-[#0B0F17] lg:h-[calc(100vh-112px)]"
    >
      {/* Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 px-5 py-4">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold tracking-tight text-slate-100">
            Orbital Physics & Propulsion Agent
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Search-grounded aerospace analysis
            {apodTitle ? (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-cyan-400">
                  Context linked: {apodTitle}
                </span>
              </>
            ) : null}
          </p>
        </div>

        {/* Interactive Segmented Topic Filter */}
        <div
          role="group"
          aria-label="Domain Focus"
          className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#07090E] p-1 overflow-x-auto max-w-full"
        >
          {TOPIC_TABS.map((tab) => {
            const active = topicFocus === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTopicFocus(tab.id)}
                className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                  active
                    ? "bg-cyan-500/15 text-cyan-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat Stream */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col justify-between gap-6 py-2">
            <div className="max-w-xl space-y-3">
              <p className="text-xs font-medium text-cyan-400">
                Analytical Propulsion & Astrodynamics Console
              </p>
              <h2 className="font-display text-2xl font-semibold leading-snug text-slate-100 text-balance">
                Ask technical questions on rocket cycles, orbital maneuvers, or
                active spaceflight missions.
              </h2>
              <p className="text-sm leading-relaxed text-slate-400">
                Responses compute exact SI parameters, specific impulse trade-offs,
                and delta-v budgets, while live mission queries verify current
                spacecraft status via web search grounding.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.topic}
                  type="button"
                  onClick={() => onSendMessage(item.prompt)}
                  className="group flex flex-col justify-between rounded-md border border-slate-800/90 bg-[#0E1420] p-4 text-left transition-colors hover:border-cyan-500/50 hover:bg-[#121927] focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  <div>
                    <span className="text-xs font-medium text-cyan-400">
                      {item.topic}
                    </span>
                    <p className="mt-1.5 text-sm leading-snug text-slate-200 group-hover:text-white">
                      {item.prompt}
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500 group-hover:text-cyan-400">
                    Run inquiry <CornerDownLeft className="h-3 w-3" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <article
                  key={msg.id}
                  className={`flex flex-col ${
                    isUser ? "items-end" : "items-start"
                  }`}
                >
                  <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-500">
                    <span className={isUser ? "text-slate-300" : "text-cyan-400"}>
                      {isUser ? "Researcher" : "Orbital Physics Agent"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <time className="font-mono tabular-nums">{msg.timestamp}</time>
                  </div>

                  {isUser ? (
                    <div className="max-w-[85%] rounded-md border border-slate-700/70 bg-[#131B2A] px-4 py-3 text-sm leading-relaxed text-slate-100">
                      {msg.content}
                    </div>
                  ) : (
                    <div
                      className={`w-full rounded-md border px-5 py-4 text-sm leading-relaxed ${
                        msg.isError
                          ? "border-rose-500/40 bg-rose-950/20 text-rose-200"
                          : "border-slate-800/90 bg-[#080B11] text-slate-200"
                      }`}
                    >
                      <div className="space-y-3 [&>h1]:font-display [&>h1]:text-lg [&>h1]:font-semibold [&>h1]:text-slate-100 [&>h2]:font-display [&>h2]:text-base [&>h2]:font-semibold [&>h2]:text-slate-100 [&>h3]:text-sm [&>h3]:font-semibold [&>h3]:text-cyan-300 [&>p]:leading-relaxed [&>ul]:list-disc [&>ul]:space-y-1.5 [&>ul]:pl-5 [&>ol]:list-decimal [&>ol]:space-y-1.5 [&>ol]:pl-5 [&>pre]:overflow-x-auto [&>pre]:rounded [&>pre]:border [&>pre]:border-slate-800 [&>pre]:bg-[#05070B] [&>pre]:p-3 [&>pre]:font-mono [&>pre]:text-xs [&_code]:rounded [&_code]:bg-slate-800/80 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-cyan-300 [&_strong]:font-semibold [&_strong]:text-slate-100 [&_table]:w-full [&_table]:border-collapse [&_table]:text-xs [&_th]:border-b [&_th]:border-slate-700 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_th]:text-slate-300 [&_td]:border-b [&_td]:border-slate-800/70 [&_td]:px-2 [&_td]:py-1.5 [&_td]:font-mono [&_td]:tabular-nums">
                        <ReactMarkdown>{msg.content}</ReactMarkdown>
                      </div>

                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-4 border-t border-slate-800/80 pt-3">
                          <p className="mb-2 text-xs font-medium text-slate-400">
                            Verified Mission & Reference Sources
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                            {msg.sources.map((src) => (
                              <a
                                key={src.uri}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-cyan-400 underline-offset-2 hover:text-cyan-300 hover:underline"
                              >
                                <span className="max-w-[240px] truncate">
                                  {src.title}
                                </span>
                                <ArrowUpRight className="h-3 w-3 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            {isLoading && (
              <div className="flex flex-col items-start">
                <span className="mb-1.5 text-xs text-cyan-400">
                  Orbital Physics Agent
                </span>
                <div className="w-full rounded-md border border-slate-800/90 bg-[#080B11] px-5 py-4">
                  <p className="font-mono text-xs text-slate-400">
                    Computing propulsion parameters and verifying mission sources...
                  </p>
                </div>
              </div>
            )}
            <div ref={endOfMessagesRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-800/80 bg-[#090D14] p-4"
      >
        <div className="flex items-end gap-3">
          <label htmlFor="physics-chat-input" className="sr-only">
            Ask a question about rocket propulsion, orbital mechanics, or live space missions
          </label>
          <textarea
            ref={textareaRef}
            id="physics-chat-input"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about specific impulse, Hohmann transfers, or live missions..."
            className="min-h-[48px] max-h-36 flex-1 resize-none rounded-md border border-slate-800 bg-[#07090E] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="inline-flex h-11 items-center gap-2 rounded-md bg-cyan-500 px-5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            <span>Send</span>
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </section>
  );
}
