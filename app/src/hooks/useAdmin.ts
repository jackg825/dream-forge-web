'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import type {
  AdminStatsResponse, AdminUser, AllProviderBalancesResponse,
  ListUsersResponse, GetUserTransactionsResponse, UserTier,
} from '@/types';

async function adminCall<T>(name: string, body?: object): Promise<T> {
  if (!functions) throw new Error('Firebase not initialized');
  const response = await httpsCallable<object | undefined, T>(functions, name)(body);
  return response.data;
}

const limit = 50;

export function useAdmin(offset: number) {
  const stats = useQuery({
    queryKey: ['stats'], queryFn: () => adminCall<AdminStatsResponse>('getAdminStats'),
  });
  const members = useQuery({
    queryKey: ['users', offset], queryFn: () => adminCall<ListUsersResponse>('listUsers', { limit, offset }),
  });
  const balances = useQuery({
    queryKey: ['balances'], enabled: false,
    queryFn: () => adminCall<AllProviderBalancesResponse>('checkAllProviderBalances'),
  });
  return { stats, members, balances };
}

export function useTransactions(targetUserId: string, offset: number) {
  return useQuery({
    queryKey: ['transactions', targetUserId, offset],
    queryFn: () => adminCall<GetUserTransactionsResponse>('getUserTransactions', { targetUserId, limit, offset }),
  });
}

type Change = { tier: UserTier } | { amount: number; reason: string };

export function useMemberChange(targetUserId: string, offset: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (change: Change): Promise<Partial<AdminUser>> => {
      if ('tier' in change) {
        await adminCall('updateUserTier', { targetUserId, tier: change.tier });
        return { tier: change.tier };
      }
      const { amount, reason } = change;
      const result = await adminCall<{ newBalance: number }>(amount > 0 ? 'addCredits' : 'deductCredits',
        { targetUserId, amount: Math.abs(amount), reason });
      return { credits: result.newBalance };
    },
    onSuccess: patch => {
      client.setQueryData<ListUsersResponse>(['users', offset], page => page && ({
        ...page, users: page.users.map(member => member.uid === targetUserId ? { ...member, ...patch } : member),
      }));
    },
    onSettled: async () => {
      // A lost response can still mean the credit mutation committed.
      await Promise.all([
        client.invalidateQueries({ queryKey: ['users', offset] }),
        client.invalidateQueries({ queryKey: ['stats'] }),
        client.invalidateQueries({ queryKey: ['transactions', targetUserId] }),
      ]);
    },
  });
}
