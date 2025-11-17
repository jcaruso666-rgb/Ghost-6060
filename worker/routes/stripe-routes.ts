import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import Stripe from 'stripe';
import { authenticatedOnly } from '../middleware/auth';
import { userSubscriptions } from '../db/schema';
import type { HonoContext } from '../types';

export const stripeRoutes = new Hono<HonoContext>()
  .post('/create-checkout-session', authenticatedOnly, async (c) => {
    const user = c.get('user');
    const db = c.get('db');
    
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const stripe = new Stripe(c.env.STRIPE_SECRET_KEY, {
      apiVersion: '2025-10-29.clover',
    });

    const origin = new URL(c.req.url).origin;

    try {
      let customerId: string | undefined;
      
      const existingSub = await db.query.userSubscriptions.findFirst({
        where: eq(userSubscriptions.userId, user.id),
      });

      if (existingSub?.stripeCustomerId) {
        customerId = existingSub.stripeCustomerId;
      } else {
        const customer = await stripe.customers.create({
          email: user.email,
          metadata: { userId: user.id },
        });
        customerId = customer.id;
      }

      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: 'Ghost Box Pro - Monthly Subscription',
                description: 'Full access to all paranormal investigation features',
              },
              unit_amount: 999,
              recurring: {
                interval: 'month',
              },
            },
            quantity: 1,
          },
        ],
        mode: 'subscription',
        success_url: `${origin}/dashboard?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/ghost-box`,
        metadata: {
          userId: user.id,
        },
      });

      return c.json({ url: session.url });
    } catch (error) {
      console.error('Stripe checkout error:', error);
      return c.json({ error: 'Failed to create checkout session' }, 500);
    }
  })
  
  .post('/create-portal-session', authenticatedOnly, async (c) => {
    const user = c.get('user');
    const db = c.get('db');
    
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const stripe = new Stripe(c.env.STRIPE_SECRET_KEY, {
      apiVersion: '2025-10-29.clover',
    });

    const origin = new URL(c.req.url).origin;

    try {
      const subscription = await db.query.userSubscriptions.findFirst({
        where: eq(userSubscriptions.userId, user.id),
      });

      if (!subscription?.stripeCustomerId) {
        return c.json({ error: 'No subscription found' }, 404);
      }

      const session = await stripe.billingPortal.sessions.create({
        customer: subscription.stripeCustomerId,
        return_url: `${origin}/dashboard`,
      });

      return c.json({ url: session.url });
    } catch (error) {
      console.error('Stripe portal error:', error);
      return c.json({ error: 'Failed to create portal session' }, 500);
    }
  })

  .get('/subscription-status', authenticatedOnly, async (c) => {
    const user = c.get('user');
    const db = c.get('db');
    
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    try {
      const subscription = await db.query.userSubscriptions.findFirst({
        where: eq(userSubscriptions.userId, user.id),
      });

      if (!subscription) {
        return c.json({ 
          hasAccess: false, 
          isLifetime: false,
          status: 'none',
        });
      }

      const hasAccess = subscription.isLifetime || 
                       subscription.status === 'active' || 
                       subscription.status === 'trialing';

      return c.json({
        hasAccess,
        isLifetime: subscription.isLifetime,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        promoCode: subscription.promoCode,
      });
    } catch (error) {
      console.error('Subscription status error:', error);
      return c.json({ error: 'Failed to fetch subscription status' }, 500);
    }
  })

  .post('/webhook', async (c) => {
    const stripe = new Stripe(c.env.STRIPE_SECRET_KEY, {
      apiVersion: '2025-10-29.clover',
    });
    
    const db = c.get('db');
    const sig = c.req.header('stripe-signature');
    const body = await c.req.text();

    if (!sig) {
      return c.json({ error: 'No signature' }, 400);
    }

    try {
      const event = stripe.webhooks.constructEvent(
        body,
        sig,
        c.env.STRIPE_WEBHOOK_SECRET
      );

      switch (event.type) {
        case 'checkout.session.completed': {
          const session = event.data.object as Stripe.Checkout.Session;
          const userId = session.metadata?.userId;
          const customerId = session.customer as string;
          const subscriptionId = session.subscription as string;

          if (userId && subscriptionId) {
            const subscriptionResponse = await stripe.subscriptions.retrieve(subscriptionId);
            const subscription = subscriptionResponse as any;
            
            await db.insert(userSubscriptions).values({
              id: crypto.randomUUID(),
              userId,
              stripeCustomerId: customerId,
              stripeSubscriptionId: subscriptionId,
              stripePriceId: subscription.items.data[0]?.price.id || '',
              status: subscription.status,
              currentPeriodEnd: new Date((subscription.current_period_end || Date.now() / 1000) * 1000),
              isLifetime: false,
            }).onConflictDoUpdate({
              target: userSubscriptions.userId,
              set: {
                stripeCustomerId: customerId,
                stripeSubscriptionId: subscriptionId,
                stripePriceId: subscription.items.data[0]?.price.id || '',
                status: subscription.status,
                currentPeriodEnd: new Date((subscription.current_period_end || Date.now() / 1000) * 1000),
                updatedAt: new Date(),
              },
            });
          }
          break;
        }

        case 'customer.subscription.updated':
        case 'customer.subscription.deleted': {
          const subscription = event.data.object as any;
          const customerId = subscription.customer as string;

          const existingSub = await db.query.userSubscriptions.findFirst({
            where: eq(userSubscriptions.stripeCustomerId, customerId),
          });

          if (existingSub) {
            await db.update(userSubscriptions)
              .set({
                status: subscription.status,
                currentPeriodEnd: new Date((subscription.current_period_end || Date.now() / 1000) * 1000),
                cancelAtPeriodEnd: subscription.cancel_at_period_end,
                updatedAt: new Date(),
              })
              .where(eq(userSubscriptions.stripeCustomerId, customerId));
          }
          break;
        }

        case 'invoice.payment_failed': {
          const invoice = event.data.object as Stripe.Invoice;
          const customerId = invoice.customer as string;

          const existingSub = await db.query.userSubscriptions.findFirst({
            where: eq(userSubscriptions.stripeCustomerId, customerId),
          });

          if (existingSub) {
            await db.update(userSubscriptions)
              .set({
                status: 'past_due',
                updatedAt: new Date(),
              })
              .where(eq(userSubscriptions.stripeCustomerId, customerId));
          }
          break;
        }
      }

      return c.json({ received: true });
    } catch (error) {
      console.error('Webhook error:', error);
      return c.json({ error: 'Webhook processing failed' }, 400);
    }
  });
