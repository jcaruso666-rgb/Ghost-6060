import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Crown, CreditCard, Calendar, Check, Sparkles } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useSubscription } from '@/hooks/use-subscription';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

export default function SubscriptionPage() {
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();
  const { subscription, isLoading, createPortalSession } = useSubscription();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth/login');
    }
  }, [user, authLoading, navigate]);

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen bg-background py-12 px-4">
        <div className="container mx-auto max-w-4xl">
          <Skeleton className="h-12 w-64 mb-8" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (!user) return null;

  const formatDate = (date: Date | undefined) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <div className="min-h-screen bg-background py-12 px-4">
      <div className="container mx-auto max-w-4xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-8"
        >
          <div>
            <h1 className="text-4xl font-bold mb-2">Subscription Management</h1>
            <p className="text-muted-foreground">
              Manage your Ghost Box Pro subscription
            </p>
          </div>

          <Card className="border-2">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {subscription?.isLifetime ? (
                    <Crown className="h-8 w-8 text-yellow-500" />
                  ) : subscription?.hasAccess ? (
                    <Sparkles className="h-8 w-8 text-purple-500" />
                  ) : (
                    <CreditCard className="h-8 w-8 text-muted-foreground" />
                  )}
                  <div>
                    <CardTitle>Subscription Status</CardTitle>
                    <CardDescription>
                      {user.email}
                    </CardDescription>
                  </div>
                </div>
                {subscription?.isLifetime && (
                  <Badge variant="secondary" className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20">
                    <Crown className="h-3 w-3 mr-1" />
                    Lifetime
                  </Badge>
                )}
                {!subscription?.isLifetime && subscription?.hasAccess && (
                  <Badge variant="secondary" className="bg-purple-500/10 text-purple-500 border-purple-500/20">
                    <Check className="h-3 w-3 mr-1" />
                    Active
                  </Badge>
                )}
                {!subscription?.hasAccess && (
                  <Badge variant="outline" className="text-muted-foreground">
                    Free
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {subscription?.isLifetime ? (
                <div className="rounded-lg border bg-yellow-500/5 p-6 space-y-2">
                  <div className="flex items-center gap-2 text-yellow-500 font-semibold text-lg">
                    <Crown className="h-5 w-5" />
                    Lifetime Access - Premium Member
                  </div>
                  <p className="text-sm text-muted-foreground">
                    You have unlimited access to all Ghost Box Pro features forever!
                  </p>
                  {subscription.promoCode && (
                    <p className="text-xs text-muted-foreground">
                      Activated with promo code: <span className="font-mono font-semibold">{subscription.promoCode}</span>
                    </p>
                  )}
                </div>
              ) : subscription?.hasAccess ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-lg border bg-card p-4">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                        <Calendar className="h-4 w-4" />
                        Next Billing Date
                      </div>
                      <p className="font-semibold">
                        {formatDate(subscription.currentPeriodEnd)}
                      </p>
                    </div>
                    <div className="rounded-lg border bg-card p-4">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                        <CreditCard className="h-4 w-4" />
                        Monthly Charge
                      </div>
                      <p className="font-semibold">$9.99 USD</p>
                    </div>
                  </div>

                  {subscription.cancelAtPeriodEnd && (
                    <div className="rounded-lg border border-orange-500/20 bg-orange-500/5 p-4">
                      <p className="text-sm text-orange-500">
                        Your subscription will be cancelled on {formatDate(subscription.currentPeriodEnd)}
                      </p>
                    </div>
                  )}

                  <Button
                    onClick={() => createPortalSession()}
                    variant="outline"
                    className="w-full"
                  >
                    <CreditCard className="h-4 w-4 mr-2" />
                    Manage Billing & Payment
                  </Button>
                </div>
              ) : (
                <div className="rounded-lg border bg-card p-6 space-y-4">
                  <div>
                    <h3 className="font-semibold text-lg mb-2">Free Account</h3>
                    <p className="text-sm text-muted-foreground">
                      Upgrade to Ghost Box Pro to unlock all paranormal investigation features
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-purple-500" />
                      Full access to RF scanner
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-purple-500" />
                      Advanced EMF detection
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-purple-500" />
                      Unlimited session recording
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-purple-500" />
                      Priority support
                    </div>
                  </div>
                  <Button
                    onClick={() => navigate('/ghost-box')}
                    className="w-full"
                    size="lg"
                  >
                    <Sparkles className="h-4 w-4 mr-2" />
                    View Upgrade Options
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Account Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between py-2 border-b">
                <span className="text-sm text-muted-foreground">Email</span>
                <span className="text-sm font-medium">{user.email}</span>
              </div>
              <div className="flex justify-between py-2 border-b">
                <span className="text-sm text-muted-foreground">Name</span>
                <span className="text-sm font-medium">{user.name || 'Not set'}</span>
              </div>
              <div className="flex justify-between py-2 border-b">
                <span className="text-sm text-muted-foreground">Role</span>
                <span className="text-sm font-medium capitalize">{user.role || 'user'}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-sm text-muted-foreground">Account Type</span>
                <span className="text-sm font-medium">
                  {subscription?.isLifetime
                    ? 'Lifetime Premium'
                    : subscription?.hasAccess
                    ? 'Premium Subscriber'
                    : 'Free'}
                </span>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-center">
            <Button
              variant="ghost"
              onClick={() => navigate('/ghost-box')}
            >
              Back to Ghost Box
            </Button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
