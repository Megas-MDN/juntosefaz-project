import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { server: 'src/server.ts', 'db/migrate': 'src/db/migrate.ts', 'db/seed': 'src/db/seed.ts' },
  format: 'esm',
  target: 'node24',
  splitting: false,
  sourcemap: true,
  clean: true,
  noExternal: ['@livraria/shared'],
});
