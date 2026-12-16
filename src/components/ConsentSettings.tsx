'use client';

// "Cookie settings": the way back to the consent question. Withdrawing has to
// be as easy as agreeing, so once the visitor has answered, this reopens the
// banner (and drops the pixel if it was running). Renders nothing when no
// pixel is configured or the question has not been answered yet — the banner
// is already showing then.

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import {
  adsPixelId,
  getServerSnapshot,
  getSnapshot,
  reopenConsent,
  subscribe,
} from '@/lib/consent';

export default function ConsentSettings({ className }: { className?: string }) {
  const t = useTranslations('consent');
  const answer = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (!adsPixelId()) return null;
  if (answer === undefined || answer === null) return null;

  return (
    <button type="button" onClick={reopenConsent} className={className}>
      {t('settings')}
    </button>
  );
}
