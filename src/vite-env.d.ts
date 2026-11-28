/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TRACK1_API_URL?: string;
  readonly VITE_TRACK1_LLM_ENABLED?: string;
  readonly VITE_TRACK1_STT_ENABLED?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
