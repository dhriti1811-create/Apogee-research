import { useCallback, useState } from "react";
import { TopBar } from "./components/TopBar";
import { PhysicsChat } from "./components/PhysicsChat";
import { ApodBriefing } from "./components/ApodBriefing";
import { PropulsionLab } from "./components/PropulsionLab";
import { OrbitalTransferLab } from "./components/OrbitalTransferLab";
import { OrbitalSimulator } from "./components/OrbitalSimulator";
import { MissionsDirectory } from "./components/MissionsDirectory";
import type {
  ApodBriefingResult,
  ChatMessage,
  GroundingSource,
  TopicFocus,
  WorkspaceTab,
} from "./types/space";

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("console");
  const [topicFocus, setTopicFocus] = useState<TopicFocus>("all");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);

  const [apodBriefing, setApodBriefing] = useState<ApodBriefingResult | null>(
    null
  );
  const [isApodLoading, setIsApodLoading] = useState(false);
  const [apodError, setApodError] = useState<string | null>(null);

  const sendMessage = useCallback(
    async (content: string) => {
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content,
        timestamp: formatNowTime(),
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setIsChatLoading(true);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: nextHistory.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            topicFocus,
            apodContext: apodBriefing
              ? {
                  title: apodBriefing.apod.title,
                  date: apodBriefing.apod.date,
                  explanation: apodBriefing.apod.explanation,
                }
              : null,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          sources?: GroundingSource[];
          error?: string;
        };

        if (!res.ok || data.error) {
          throw new Error(
            data.error || `Request failed with status ${res.status}`
          );
        }

        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: data.reply || "",
          timestamp: formatNowTime(),
          sources: data.sources ?? [],
        };

        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        const errorText =
          err instanceof Error
            ? err.message
            : "Failed to communicate with the physics agent.";
        setMessages((prev) => [
          ...prev,
          {
            id: `error-${Date.now()}`,
            role: "assistant",
            content: errorText,
            timestamp: formatNowTime(),
            isError: true,
          },
        ]);
      } finally {
        setIsChatLoading(false);
      }
    },
    [apodBriefing, messages, topicFocus]
  );

  const fetchApodData = useCallback(async () => {
    setIsApodLoading(true);
    setApodError(null);

    try {
      const res = await fetch("/api/apod");
      const data = (await res.json()) as ApodBriefingResult & {
        error?: string;
      };

      if (!res.ok || data.error) {
        throw new Error(
          data.error || `NASA APOD fetch failed with status ${res.status}`
        );
      }

      setApodBriefing(data);
    } catch (err) {
      setApodError(
        err instanceof Error
          ? err.message
          : "Unable to fetch NASA APOD data."
      );
    } finally {
      setIsApodLoading(false);
    }
  }, []);

  const handleAnalyzeApodInChat = useCallback(
    (briefing: ApodBriefingResult) => {
      setActiveTab("console");
      sendMessage(
        `Explain the deeper astrophysics and observational instrumentation behind today's NASA APOD ("${briefing.apod.title}", ${briefing.apod.date}).`
      );
    },
    [sendMessage]
  );

  const handleDispatchFromLab = useCallback(
    (prompt: string) => {
      setActiveTab("console");
      sendMessage(prompt);
    },
    [sendMessage]
  );

  const handleResetSession = useCallback(() => {
    setMessages([]);
    setTopicFocus("all");
    setActiveTab("console");
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#07090E] text-slate-100">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onResetSession={handleResetSession}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
        {activeTab === "console" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 xl:col-span-7">
              <PhysicsChat
                messages={messages}
                isLoading={isChatLoading}
                topicFocus={topicFocus}
                onChangeTopicFocus={setTopicFocus}
                onSendMessage={sendMessage}
                apodTitle={apodBriefing?.apod.title ?? null}
              />
            </div>
            <div className="lg:col-span-5 xl:col-span-5">
              <ApodBriefing
                briefing={apodBriefing}
                isLoading={isApodLoading}
                error={apodError}
                onFetchApod={fetchApodData}
                onAnalyzeInChat={handleAnalyzeApodInChat}
              />
            </div>
          </div>
        )}

        {activeTab === "propulsion" && (
          <PropulsionLab onSendToAgent={handleDispatchFromLab} />
        )}

        {activeTab === "trajectories" && (
          <OrbitalTransferLab onSendToAgent={handleDispatchFromLab} />
        )}

        {activeTab === "simulator" && (
          <OrbitalSimulator onSendToAgent={handleDispatchFromLab} />
        )}

        {activeTab === "missions" && (
          <MissionsDirectory onSendToAgent={handleDispatchFromLab} />
        )}
      </main>
    </div>
  );
}
