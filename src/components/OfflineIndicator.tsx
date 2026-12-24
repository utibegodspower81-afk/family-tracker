import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-4 left-4 right-4 sm:right-auto z-50 flex items-center gap-2 rounded-xl bg-[#281E0B] border border-[#F59E0B]/60 px-3.5 py-2 text-xs font-semibold text-[#FDE68A] shadow-xl"
    >
      <WifiOff className="w-4 h-4 text-[#F59E0B] shrink-0" />
      <span>Offline — live GPS updates resume when reconnected.</span>
    </div>
  );
}
