/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_API_IDENTIFIER?: string;
  readonly VITE_API_PASSWORD?: string;
  readonly VITE_CLOUDINARY_CLOUD_NAME?: string;
  readonly VITE_CLOUDINARY_UPLOAD_PRESET?: string;
  readonly VITE_UPGRADE_WHATSAPP_PHONE?: string;
  readonly VITE_UPGRADE_CONTACT_URL?: string;
  readonly VITE_RENEW_PLAN_URL?: string;
  readonly VITE_USE_SERVICE_AUTH?: string;
  readonly VITE_OBSERVACIONES_ENABLED?: string;
  readonly VITE_OBSERVACIONES_KEY?: string;
  readonly VITE_OBSERVACIONES_API_URL?: string;
  readonly VITE_OBSERVACIONES_WIDGET_URL?: string;
  readonly VITE_OBSERVACIONES_PERFIL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
