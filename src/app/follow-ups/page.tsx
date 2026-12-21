// src/app/follow-ups/page.tsx — meetings held and the follow-ups planned from them.
import type { Metadata } from 'next';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import FollowUpsView from '@/components/followups/FollowUpsView';

export const metadata: Metadata = {
  title: 'Follow-ups · Brihaspathi Meetings',
  description: 'Meetings held and the follow-ups planned from them — overdue, due this week, booked and done.',
};

export default function FollowUpsPage() {
  return (
    <ProtectedRoute>
      <FollowUpsView />
    </ProtectedRoute>
  );
}
