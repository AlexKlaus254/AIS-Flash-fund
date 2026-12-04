/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** "false" pauses new pledges. Anything else (or unset) leaves pledging on. */
  readonly VITE_PLEDGING_ENABLED?: string;
  /** Public contact email shown in Help, Terms and Privacy. */
  readonly VITE_CONTACT_EMAIL?: string;
  /** Comma-separated sign-in methods to show: password, email, google, github. */
  readonly VITE_AUTH_METHODS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
