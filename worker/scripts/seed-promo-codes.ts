import { createDb } from '../db';
import { promoCodes } from '../db/schema';

const PROMO_CODES = [
  'GHOSTHUNTER2024',
  'PARANORMAL-VIP',
  'SPIRITFREE',
  'SUPERNATURAL',
];

export async function seedPromoCodes(d1: D1Database) {
  const db = createDb(d1);

  console.log('🎫 Seeding promo codes...');

  for (const code of PROMO_CODES) {
    try {
      const existing = await db.query.promoCodes.findFirst({
        where: (codes, { eq }) => eq(codes.code, code),
      });

      if (!existing) {
        await db.insert(promoCodes).values({
          id: crypto.randomUUID(),
          code,
          isUsed: false,
        });
        console.log(`✅ Created promo code: ${code}`);
      } else {
        console.log(`⏭️  Promo code already exists: ${code}`);
      }
    } catch (error) {
      console.error(`❌ Failed to create promo code ${code}:`, error);
    }
  }

  console.log('✨ Promo codes seeding complete!');
}
