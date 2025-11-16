import { Hono } from 'hono';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { eq } from 'drizzle-orm';
import { authenticatedOnly } from '../middleware/auth';
import { promoCodes, userSubscriptions } from '../db/schema';
import type { HonoContext } from '../types';

const redeemSchema = z.object({
  code: z.string().min(1),
});

export const promoRoutes = new Hono<HonoContext>()
  .post(
    '/redeem',
    authenticatedOnly,
    zValidator('json', redeemSchema),
    async (c) => {
      const user = c.get('user');
      const db = c.get('db');
      
      if (!user) {
        return c.json({ error: 'Unauthorized' }, 401);
      }

      const { code } = c.req.valid('json');
      const upperCode = code.toUpperCase().trim();

      try {
        const existingSub = await db.query.userSubscriptions.findFirst({
          where: eq(userSubscriptions.userId, user.id),
        });

        if (existingSub?.isLifetime) {
          return c.json({ 
            error: 'You already have lifetime access',
            success: false,
          }, 400);
        }

        if (existingSub?.status === 'active' || existingSub?.status === 'trialing') {
          return c.json({ 
            error: 'You already have an active subscription',
            success: false,
          }, 400);
        }

        const promoCode = await db.query.promoCodes.findFirst({
          where: eq(promoCodes.code, upperCode),
        });

        if (!promoCode) {
          return c.json({ 
            error: 'Invalid promo code',
            success: false,
          }, 400);
        }

        if (promoCode.isUsed) {
          return c.json({ 
            error: 'This promo code has already been used',
            success: false,
          }, 400);
        }

        await db.update(promoCodes)
          .set({
            isUsed: true,
            usedBy: user.id,
            usedAt: new Date(),
          })
          .where(eq(promoCodes.id, promoCode.id));

        if (existingSub) {
          await db.update(userSubscriptions)
            .set({
              isLifetime: true,
              status: 'active',
              promoCode: upperCode,
              updatedAt: new Date(),
            })
            .where(eq(userSubscriptions.userId, user.id));
        } else {
          await db.insert(userSubscriptions).values({
            id: crypto.randomUUID(),
            userId: user.id,
            isLifetime: true,
            status: 'active',
            promoCode: upperCode,
          });
        }

        return c.json({ 
          success: true,
          message: 'Congratulations! You now have lifetime access to Ghost Box Pro!',
        });
      } catch (error) {
        console.error('Promo code redemption error:', error);
        return c.json({ 
          error: 'Failed to redeem promo code',
          success: false,
        }, 500);
      }
    }
  )

  .get('/validate', authenticatedOnly, async (c) => {
    const user = c.get('user');
    const db = c.get('db');
    const code = c.req.query('code');
    
    if (!user || !code) {
      return c.json({ valid: false }, 400);
    }

    const upperCode = code.toUpperCase().trim();

    try {
      const promoCode = await db.query.promoCodes.findFirst({
        where: eq(promoCodes.code, upperCode),
      });

      if (!promoCode || promoCode.isUsed) {
        return c.json({ valid: false });
      }

      return c.json({ valid: true });
    } catch (error) {
      console.error('Promo code validation error:', error);
      return c.json({ valid: false }, 500);
    }
  });
