// Loads .env when there is one. Variables that are already set win.
try {
  process.loadEnvFile()
} catch {
  // No .env file: run in demo mode with the defaults.
}
export {}
