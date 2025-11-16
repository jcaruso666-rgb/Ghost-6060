import { useState } from 'react';
import { motion } from 'framer-motion';
import { Crown, Sparkles, Lock, Check, Gift } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useSubscription } from '@/hooks/use-subscription';
import { toast } from 'sonner';

interface PaywallProps {
  title?: string;
  description?: string;
}

export function Paywall({ title, description }: PaywallProps) {
  const { createCheckoutSession, redeemPromoCode, isRedeeming } = useSubscription();
  const [promoCode, setPromoCode] = useState('');
  const [showPromoInput, setShowPromoInput] = useState(false);

  const handlePromoRedeem = async () => {
    if (!promoCode.trim()) {
      toast.error('Please enter a promo code');
      return;
    }

    try {
      const result = await redeemPromoCode(promoCode);
      if ('success' in result && result.success) {
        toast.success(result.message || 'Promo code redeemed successfully!');
        setPromoCode('');
        setShowPromoInput(false);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to redeem promo code');
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-2xl"
      >
        <Card className="border-2 border-purple-500/20 bg-card/50 backdrop-blur">
          <CardHeader className="text-center space-y-4">
            <motion.div
              animate={{
                scale: [1, 1.1, 1],
                rotate: [0, 5, -5, 0],
              }}
              transition={{
                duration: 3,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="flex justify-center"
            >
              <Lock className="h-16 w-16 text-purple-500" />
            </motion.div>
            <div>
              <CardTitle className="text-3xl mb-2">
                {title || 'Premium Feature'}
              </CardTitle>
              <CardDescription className="text-base">
                {description || 'Unlock full access to Ghost Box Pro paranormal investigation tools'}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="rounded-lg border bg-purple-500/5 p-6 space-y-4">
              <div className="flex items-center gap-3 mb-4">
                <Crown className="h-6 w-6 text-purple-500" />
                <div>
                  <h3 className="font-semibold text-lg">Ghost Box Pro - Premium</h3>
                  <p className="text-sm text-muted-foreground">$9.99/month</p>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-purple-500" />
                  Real-time RF frequency scanner
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-purple-500" />
                  Advanced white noise generator
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-purple-500" />
                  Professional EMF detector
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-purple-500" />
                  Unlimited session recording
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-purple-500" />
                  Spirit response word bank
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-purple-500" />
                  Visual spectrum analyzer
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-purple-500" />
                  Multiple scanning modes
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-purple-500" />
                  Priority support
                </div>
              </div>
            </div>

            <Button
              onClick={() => createCheckoutSession()}
              size="lg"
              className="w-full"
            >
              <Sparkles className="h-4 w-4 mr-2" />
              Subscribe for $9.99/month
            </Button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">
                  Or
                </span>
              </div>
            </div>

            {!showPromoInput ? (
              <Button
                variant="outline"
                onClick={() => setShowPromoInput(true)}
                className="w-full"
              >
                <Gift className="h-4 w-4 mr-2" />
                I have a promo code
              </Button>
            ) : (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="space-y-3"
              >
                <div className="space-y-2">
                  <Label htmlFor="promo-code">Promo Code</Label>
                  <div className="flex gap-2">
                    <Input
                      id="promo-code"
                      placeholder="Enter promo code"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handlePromoRedeem()}
                      className="font-mono uppercase"
                    />
                    <Button
                      onClick={handlePromoRedeem}
                      disabled={isRedeeming || !promoCode.trim()}
                    >
                      {isRedeeming ? 'Redeeming...' : 'Redeem'}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Promo codes grant lifetime access to Ghost Box Pro
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPromoInput(false)}
                  className="w-full"
                >
                  Cancel
                </Button>
              </motion.div>
            )}

            <div className="text-center text-xs text-muted-foreground pt-4 border-t">
              <p>Cancel anytime. No hidden fees.</p>
              <p className="mt-1">All major credit cards accepted via Stripe</p>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
