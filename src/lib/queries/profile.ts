import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';

export const profileKeys = {
  mine: (userId: string) => ['profile', userId, 'full'] as const,
};

export type MyProfile = { username: string; avatarUrl: string | null };

/** The signed-in user's username and photo (#86). */
export function useMyProfile(userId: string | undefined) {
  return useQuery({
    queryKey: profileKeys.mine(userId ?? ''),
    queryFn: async (): Promise<MyProfile> => {
      const { data, error } = await supabase.from('profiles').select('username, avatar_url').eq('id', userId!).single();
      if (error) throw error;
      return { username: data.username, avatarUrl: data.avatar_url };
    },
    enabled: !!userId,
  });
}
