import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import AppTabs from '@/components/app-tabs';
import { takePendingInvite } from '@/lib/inviteLinks';

export default function TabsLayout() {
  const router = useRouter();

  // An invite link opened before signing in (#82) continues here once signed in.
  useEffect(() => {
    void takePendingInvite().then((token) => {
      if (token) router.push(`/join/${token}` as Href);
    });
  }, [router]);

  return <AppTabs />;
}
