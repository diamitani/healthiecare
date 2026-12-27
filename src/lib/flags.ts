/** Forms stay hidden until submissions have somewhere durable to go. */
export const FORMS_ENABLED = false;

/** Import tools use routes that only the local dev server (server.ts) serves. */
export const DEV_TOOLS = Boolean(import.meta.env?.DEV);
