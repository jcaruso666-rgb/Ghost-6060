import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface SubscriptionStatus {
  hasAccess: boolean;
  isLifetime: boolean;
  status: string;
  currentPeriodEnd?: Date;
  cancelAtPeriodEnd?: boolean;
  promoCode?: string;
}

export function useSubscription() {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<SubscriptionStatus>({
    queryKey: ['subscription-status'],
    queryFn: async () => {
      const response = await apiClient.stripe['subscription-status'].$get();
      if (!response.ok) {
        throw new Error('Failed to fetch subscription status');
      }
      return response.json();
    },
  });

  const createCheckoutSession = useMutation({
    mutationFn: async () => {
      const response = await apiClient.stripe['create-checkout-session'].$post();
      if (!response.ok) {
        throw new Error('Failed to create checkout session');
      }
      return response.json();
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
  });

  const createPortalSession = useMutation({
    mutationFn: async () => {
      const response = await apiClient.stripe['create-portal-session'].$post();
      if (!response.ok) {
        throw new Error('Failed to create portal session');
      }
      return response.json();
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
  });

  const redeemPromoCode = useMutation({
    mutationFn: async (code: string) => {
      const response = await apiClient.promo.redeem.$post({
        json: { code },
      });
      const result = await response.json();
      if (!response.ok) {
        const errorResult = result as { error: string };
        throw new Error(errorResult.error || 'Failed to redeem promo code');
      }
      return result as { success: boolean; message: string };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscription-status'] });
    },
  });

  return {
    subscription: data,
    isLoading,
    error,
    hasAccess: data?.hasAccess ?? false,
    isLifetime: data?.isLifetime ?? false,
    createCheckoutSession: createCheckoutSession.mutate,
    createPortalSession: createPortalSession.mutate,
    redeemPromoCode: redeemPromoCode.mutateAsync,
    isRedeeming: redeemPromoCode.isPending,
  };
}
