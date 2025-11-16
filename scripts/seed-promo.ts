import { seedPromoCodes } from '../worker/scripts/seed-promo-codes';

const d1MockDb = {
  prepare: (query: string) => ({
    bind: (...args: unknown[]) => ({
      all: async () => ({ results: [] }),
      run: async () => ({ success: true }),
      first: async () => null,
    }),
  }),
  dump: async () => new ArrayBuffer(0),
  batch: async (statements: unknown[]) => [],
  exec: async (query: string) => ({ count: 0, duration: 0 }),
} as unknown as D1Database;

async function main() {
  console.log('Starting promo code seed...\n');
  await seedPromoCodes(d1MockDb);
  console.log('\n✨ Done! Run migrations and restart the dev server to use the codes.');
}

main().catch(console.error);
