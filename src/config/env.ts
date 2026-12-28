/** Central place for environment settings. Override with environment variables in CI. */
const port = Number(process.env.PORT ?? 3100);

export const env = {
  port,
  baseURL: process.env.BASE_URL ?? `http://localhost:${port}`,
  authDir: '.auth',
} as const;
