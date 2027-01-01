'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { LoadingPage } from '@/components/ui';

export default function HomePage() {
  const { loading, user, appUser } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (appUser) {
      router.replace(appUser.role === 'admin' ? '/admin' : '/musyrif');
    } else {
      router.replace('/login');
    }
  }, [loading, user, appUser, router]);

  return <LoadingPage label="Membuka aplikasi..." />;
}
