export type WorkspaceTab =
  | "console"
  | "propulsion"
  | "trajectories"
  | "simulator"
  | "missions";

export type TopicFocus = "all" | "propulsion" | "orbital" | "missions";

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  sources?: GroundingSource[];
  isError?: boolean;
}

export interface ApodData {
  date: string;
  title: string;
  explanation: string;
  url: string;
  hdurl?: string;
  media_type: "image" | "video" | string;
  copyright?: string;
}

export interface ApodSummary {
  domain: string;
  keyPhenomenon: string;
  bullets: string[];
}

export interface ApodBriefingResult {
  apod: ApodData;
  archiveNote?: string;
  summary: ApodSummary;
  fetchedAt: string;
}
