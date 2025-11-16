import { useQuery } from '@tanstack/react-query';
import { authClient } from '@/lib/auth';

export interface User {
  id: string;
  name: string;
  email: string;
  role?: string;
  emailVerified: boolean;
  image?: string;
  createdAt: Date;
  updatedAt: Date;
}

export function useAuth() {
  const { data: session, isLoading, error } = useQuery({
    queryKey: ['session'],
    queryFn: async () => {
      const { data } = await authClient.getSession();
      return data;
    },
  });

  return {
    user: session?.user as User | null,
    session: session?.session,
    isLoading,
    error,
  };
}
