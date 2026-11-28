/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LLM_API_KEY?: string;
  readonly VITE_STT_API_KEY?: string;
  readonly VITE_STT_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
