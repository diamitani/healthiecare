/** Public forms, delivered by email (see forms.ts). */
export const FORMS_ENABLED = true;

/** Import tools use routes that only the local dev server (server.ts) serves. */
export const DEV_TOOLS = Boolean(import.meta.env?.DEV);
