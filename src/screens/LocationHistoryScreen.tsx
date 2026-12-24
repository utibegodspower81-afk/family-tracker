import { useEffect, useMemo, useState } from 'react';
import { Clock, MapPin, RefreshCw, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { clearMyLocationHistory, fetchMemberLocationHistory } from '../services/databaseService';
import { AppScreen, type LocationPoint } from '../types/models';
import { formatCoords, formatExactTimestamp, formatRelativeTime } from '../utils/formatters';

export function LocationHistoryScreen() {
  const { user, family, approvedMembers, selectedMemberUid, navigate, pushToast } = useApp();

  const [memberUid, setMemberUid] = useState<string>(selectedMemberUid || user?.uid || '');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [points, setPoints] = useState<LocationPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const familyId = family?.id || '';

  useEffect(() => {
    if (selectedMemberUid && approvedMembers.some((m) => m.uid === selectedMemberUid)) {
      setMemberUid(selectedMemberUid);
    } else if (!memberUid && user?.uid) {
      setMemberUid(user.uid);
    }
  }, [selectedMemberUid, approvedMembers, memberUid, user?.uid]);

  const loadHistory = async (targetUid: string) => {
    if (!familyId || !targetUid) return;
    setLoading(true);
    try {
      const items = await fetchMemberLocationHistory(familyId, targetUid, 100);
      setPoints(items);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load location history.', 'error');
      setPoints([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!familyId || !memberUid) return;
    void loadHistory(memberUid);
  }, [familyId, memberUid]);

  const filteredPoints = useMemo(() => {
    if (!dateFilter) return points;
    return points.filter((p) => p.recordedAtIso.slice(0, 10) === dateFilter);
  }, [points, dateFilter]);

  if (!family || !user) return null;

  const isOwnHistory = memberUid === user.uid;
  const targetMember = approvedMembers.find((m) => m.uid === memberUid);

  const handleClearMyHistory = async () => {
    setClearing(true);
    try {
      const deletedCount = await clearMyLocationHistory(family.id, user.uid);
      setPoints([]);
      setConfirmClear(false);
      pushToast(
        deletedCount > 0
          ? `Deleted ${deletedCount} recorded location point${deletedCount > 1 ? 's' : ''}.`
          : 'No saved location points to delete.',
        'success'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not delete history.', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Location History</h1>
          <p className="text-sm text-[#94A3B8]">
            Opted-in real browser GPS breadcrumbs only. No synthetic routes are ever generated.
          </p>
        </div>

        <button
          onClick={() => loadHistory(memberUid)}
          disabled={loading}
          className="min-h-[42px] px-4 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-2 hover:bg-[#1E2F4D] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Controls Bar */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="space-y-1.5 flex-1 max-w-xs">
            <label htmlFor="history-member" className="block text-xs font-medium text-[#CBD5E1]">
              Family member
            </label>
            <select
              id="history-member"
              value={memberUid}
              onChange={(e) => {
                setMemberUid(e.target.value);
                setConfirmClear(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
            >
              {approvedMembers.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.displayName} {m.uid === user.uid ? '(You)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="history-date" className="block text-xs font-medium text-[#CBD5E1]">
              Filter by date
            </label>
            <div className="flex items-center gap-2">
              <input
                id="history-date"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
              />
              {dateFilter && (
                <button
                  onClick={() => setDateFilter('')}
                  className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {isOwnHistory && points.length > 0 && (
          <div className="shrink-0">
            {!confirmClear ? (
              <button
                onClick={() => setConfirmClear(true)}
                className="min-h-[44px] px-4 rounded-xl bg-[#2A1215] border border-[#EF4444]/40 text-xs font-semibold text-[#FECACA] inline-flex items-center gap-2 hover:bg-[#3B171B] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                Delete My History
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  disabled={clearing}
                  onClick={handleClearMyHistory}
                  className="min-h-[44px] px-4 rounded-xl bg-[#EF4444] text-white text-xs font-bold hover:bg-[#DC2626] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {clearing ? 'Deleting…' : 'Confirm Delete'}
                </button>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#16243D] text-xs font-medium text-[#CBD5E1] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* History List / Table */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1E2F4D] flex items-center justify-between">
          <h2 className="text-base font-bold text-[#F8FAFC]">
            {targetMember?.displayName || 'Member'} ·{' '}
            <span className="font-mono tabular-nums text-[#94A3B8]">
              {filteredPoints.length} point{filteredPoints.length === 1 ? '' : 's'}
            </span>
          </h2>
          <button
            onClick={() => navigate(AppScreen.LIVE_MAP, { memberUid })}
            className="text-xs font-semibold text-[#22C55E] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            View on Map
          </button>
        </div>

        {loading ? (
          <div className="px-5 py-12 text-center text-sm text-[#94A3B8]">
            Loading recorded GPS fixes…
          </div>
        ) : filteredPoints.length === 0 ? (
          <div className="px-5 py-12 text-center space-y-2">
            <Clock className="w-8 h-8 text-[#64748B] mx-auto" />
            <p className="text-sm font-semibold text-[#CBD5E1]">No GPS fixes recorded</p>
            <p className="text-xs text-[#94A3B8] max-w-sm mx-auto leading-relaxed">
              {dateFilter
                ? 'No real location points matched the selected date.'
                : targetMember && !targetMember.historyEnabled
                  ? `${targetMember.displayName} currently has optional location history turned off.`
                  : 'Location breadcrumbs are saved only after a member enables both live sharing and optional history.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-[#1E2F4D] text-[#94A3B8] text-xs">
                <tr>
                  <th className="py-3 px-5 font-medium">Recorded</th>
                  <th className="py-3 px-5 font-medium">Coordinates</th>
                  <th className="py-3 px-5 font-medium">Accuracy</th>
                  <th className="py-3 px-5 font-medium">Precision</th>
                  <th className="py-3 px-5 font-medium">Expires (TTL)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2F4D]">
                {filteredPoints.map((pt) => {
                  const expiresIso = pt.expiresAt?.toDate?.()?.toISOString() || '';
                  return (
                    <tr key={pt.id} className="hover:bg-[#132038]/50">
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <p className="text-[#F8FAFC] font-medium">
                          {formatExactTimestamp(pt.recordedAtIso)}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {formatRelativeTime(pt.recordedAtIso)}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 font-mono tabular-nums text-[#CBD5E1] whitespace-nowrap">
                        {formatCoords(pt.lat, pt.lng, pt.precision)}
                      </td>
                      <td className="py-3.5 px-5 font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
                        ±{pt.accuracyMeters}m
                      </td>
                      <td className="py-3.5 px-5 capitalize text-[#94A3B8] whitespace-nowrap">
                        {pt.precision}
                      </td>
                      <td className="py-3.5 px-5 text-[#94A3B8] whitespace-nowrap font-mono tabular-nums text-xs">
                        {expiresIso ? formatExactTimestamp(expiresIso) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
