// src/components/auth/ProtectedRoute.tsx
'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ivory">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-stone-line border-t-royal-700" role="status" aria-label="Loading" />
        <p className="text-sm font-medium text-slate-500">Verifying your session…</p>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return <>{children}</>;
}