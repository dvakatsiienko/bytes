import { fileURLToPath } from 'node:url';

// resolved from here, so an app needs no plugin in its own manifest
export const plugin = (name: string, specifier: string) => ({
  name,
  specifier: fileURLToPath(import.meta.resolve(specifier)),
});
