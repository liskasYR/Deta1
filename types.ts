
export type Role = 'user' | 'assistant';

export type LPTModel = 'LPT-1' | 'LPT-1.5' | 'LPT-2' | 'LPT-2.5' | 'LPT-3' | 'LPT-3.5';

export interface Message {
  id: string;
  role: Role;
  content: string;
  image?: string; // Base64 encoded image from user upload or AI generation
  sources?: { uri: string, title: string }[];
}

export interface ModelDetails {
  id: LPTModel;
  name: string;
  geminiModel: string;
  description: string;
  capabilities: ('chat' | 'search' | 'image-analysis')[];
}
