import { AlertOctagon, Navigation, PauseCircle, ShieldCheck } from 'lucide-react';
import type { FamilyMember } from '../types/models';

export function MemberStateLabel({
  member,
  compact = false,
}: {
  member: Pick<FamilyMember, 'sosActive' | 'sharingState' | 'status'>;
  compact?: boolean;
}) {
  if (member.sosActive) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#EF4444] font-semibold text-xs whitespace-nowrap shrink-0">
        <AlertOctagon className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        SOS Active
      </span>
    );
  }
  if (member.status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#F59E0B] font-medium text-xs whitespace-nowrap shrink-0">
        <PauseCircle className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        Pending Approval
      </span>
    );
  }
  if (member.sharingState === 'active') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#22C55E] font-medium text-xs whitespace-nowrap shrink-0">
        <Navigation className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        Sharing
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[#F59E0B] font-medium text-xs whitespace-nowrap shrink-0">
      <PauseCircle className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      Paused
    </span>
  );
}

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const iconBox =
    size === 'lg' ? 'w-11 h-11 rounded-xl' : size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-9 h-9 rounded-xl';
  const iconSize = size === 'lg' ? 'w-6 h-6' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  const textClass =
    size === 'lg'
      ? 'text-xl font-extrabold tracking-tight'
      : size === 'sm'
        ? 'text-sm font-bold tracking-tight'
        : 'text-base font-extrabold tracking-tight';

  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <div className={`${iconBox} bg-[#16243D] border border-[#2A3F63] text-[#22C55E] flex items-center justify-center shrink-0`}>
        <ShieldCheck className={iconSize} />
      </div>
      <span className={`${textClass} text-[#F8FAFC]`}>FAMILY TRACKER</span>
    </div>
  );
}
