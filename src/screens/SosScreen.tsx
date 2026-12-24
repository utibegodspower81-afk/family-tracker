import { useEffect, useRef, useState } from 'react';
import { AlertOctagon, CheckCircle2, MapPin, PhoneCall, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { resolveSosAlert, triggerSosAlert } from '../services/databaseService';
import { requestSingleRealFix } from '../services/locationService';
import { AppScreen, LIMITS, type RealGpsFix, type SosAlert } from '../types/models';
import { formatCoords, formatExactTimestamp, formatRelativeTime } from '../utils/formatters';

const HOLD_DURATION_MS = 1500;

export function SosScreen() {
  const {
    user,
    family,
    ownMembership,
    isAdmin,
    sosAlerts,
    activeSosAlerts,
    navigate,
    pushToast,
  } = useApp();

  const [note, setNote] = useState('');
  const [holdProgress, setHoldProgress] = useState(0);
  const [sending, setSending] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) window.cancelAnimationFrame(holdTimerRef.current);
    };
  }, []);

  if (!family || !ownMembership || !user) return null;

  const fireSos = async () => {
    if (sending) return;
    setSending(true);
    try {
      let realFix: RealGpsFix | null = null;
      try {
        realFix = await requestSingleRealFix({ enableHighAccuracy: true, timeoutMs: 8000 });
      } catch {
        // Do NOT block an emergency alert if GPS is unavailable; honestly record locationAvailable: false
        realFix = null;
      }

      await triggerSosAlert({
        familyId: family.id,
        uid: user.uid,
        displayName: ownMembership.displayName,
        note,
        fix: realFix,
      });

      setNote('');
      pushToast(
        realFix
          ? 'SOS alert sent with your real GPS location.'
          : 'SOS alert sent (GPS location was unavailable).',
        'error'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to send SOS alert.', 'error');
    } finally {
      setSending(false);
      setHoldProgress(0);
    }
  };

  const startHold = () => {
    if (sending) return;
    holdStartRef.current = performance.now();
    const tick = (now: number) => {
      const elapsed = now - holdStartRef.current;
      const pct = Math.min(1, elapsed / HOLD_DURATION_MS);
      setHoldProgress(pct);
      if (pct >= 1) {
        holdTimerRef.current = null;
        void fireSos();
      } else {
        holdTimerRef.current = window.requestAnimationFrame(tick);
      }
    };
    holdTimerRef.current = window.requestAnimationFrame(tick);
  };

  const cancelHold = () => {
    if (holdTimerRef.current) {
      window.cancelAnimationFrame(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (!sending) setHoldProgress(0);
  };

  const handleResolve = async (alert: SosAlert) => {
    setResolvingId(alert.id);
    try {
      await resolveSosAlert({
        familyId: family.id,
        alert,
        resolverUid: user.uid,
        resolverName: ownMembership.displayName,
        currentActiveSosCount: family.activeSosCount,
      });
      pushToast('SOS alert marked as resolved.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not resolve SOS alert.', 'error');
    } finally {
      setResolvingId(null);
    }
  };

  const resolvedHistory = sosAlerts.filter((a) => a.status === 'resolved').slice(0, 8);
  const ringCircumference = 2 * Math.PI * 66;
  const ringOffset = ringCircumference * (1 - holdProgress);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F8FAFC]">
          Emergency SOS
        </h1>
        <p className="text-sm text-[#94A3B8]">
          Hold the button for 1.5 seconds to alert all approved members of {family.name}.
        </p>
      </div>

      {/* Emergency Services Notice (Compliance & Safety) */}
      <div className="p-4 rounded-2xl bg-[#2A1215] border border-[#EF4444]/40 flex items-start gap-3">
        <PhoneCall className="w-5 h-5 text-[#FCA5A5] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[#FECACA] leading-relaxed">
          FAMILY TRACKER is a personal family check-in tool and is <strong>not</strong> a
          replacement for emergency services. In a life-threatening emergency, call your local
          emergency number (911, 112, or 999) immediately.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Hold-to-Trigger SOS Control */}
        <section className="lg:col-span-5 bg-[#0F1A2E] border border-[#1E2F4D] rounded-3xl p-6 flex flex-col items-center text-center space-y-5">
          <div className="w-full space-y-1.5 text-left">
            <label htmlFor="sos-note" className="block text-xs font-medium text-[#CBD5E1]">
              Emergency note <span className="text-[#64748B]">(optional)</span>
            </label>
            <textarea
              id="sos-note"
              rows={2}
              maxLength={LIMITS.SOS_NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Flat tire on Highway 4, waiting near exit 12."
              className="w-full p-3 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#EF4444] resize-none"
            />
          </div>

          <div className="relative w-40 h-40 flex items-center justify-center select-none">
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 150 150">
              <circle
                cx="75"
                cy="75"
                r="66"
                fill="none"
                stroke="#1E2F4D"
                strokeWidth="7"
              />
              <circle
                cx="75"
                cy="75"
                r="66"
                fill="none"
                stroke="#EF4444"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <button
              type="button"
              disabled={sending}
              onPointerDown={startHold}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              aria-label="Hold to send emergency SOS alert"
              className="w-30 h-30 rounded-full bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 text-white flex flex-col items-center justify-center gap-1 shadow-xl shadow-[#EF4444]/25 transition-transform cursor-pointer touch-none disabled:opacity-60"
            >
              <AlertOctagon className="w-8 h-8" />
              <span className="text-sm font-extrabold tracking-wide">
                {sending ? 'SENDING' : 'HOLD SOS'}
              </span>
            </button>
          </div>

          <p className="text-xs text-[#94A3B8] max-w-xs leading-relaxed">
            Your real browser GPS position is attached if available. If GPS is denied or offline,
            the alert still goes out marked &ldquo;Location unavailable.&rdquo;
          </p>
        </section>

        {/* Active & Resolved Alerts Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Active SOS */}
          <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1E2F4D] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#F8FAFC]">
                Active Alerts ({activeSosAlerts.length})
              </h2>
            </div>

            {activeSosAlerts.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#22C55E] mx-auto" />
                <p className="text-sm font-semibold text-[#F8FAFC]">No active SOS alerts</p>
                <p className="text-xs text-[#94A3B8]">All members are currently marked safe.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#1E2F4D]">
                {activeSosAlerts.map((alert) => {
                  const canResolve = alert.triggeredByUid === user.uid || isAdmin;
                  return (
                    <div key={alert.id} className="p-5 bg-[#2A1215]/40 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-base font-bold text-[#FECACA]">
                            SOS Active · {alert.triggeredByName}
                          </p>
                          <p className="text-xs text-[#FCA5A5]/80">
                            Triggered {formatRelativeTime(alert.createdAt)} ·{' '}
                            {formatExactTimestamp(alert.createdAt)}
                          </p>
                        </div>
                        {canResolve && (
                          <button
                            disabled={resolvingId === alert.id}
                            onClick={() => handleResolve(alert)}
                            className="min-h-[40px] px-4 rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-bold hover:bg-[#16A34A] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                          >
                            {resolvingId === alert.id ? 'Resolving…' : 'Mark Safe'}
                          </button>
                        )}
                      </div>

                      {alert.note && (
                        <p className="text-sm text-[#F8FAFC] leading-relaxed">{alert.note}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        {alert.locationAvailable ? (
                          <>
                            <span className="font-mono tabular-nums text-[#F8FAFC]">
                              {formatCoords(alert.lat, alert.lng)} · ±{alert.accuracyMeters}m
                            </span>
                            <button
                              onClick={() =>
                                navigate(AppScreen.LIVE_MAP, { memberUid: alert.triggeredByUid })
                              }
                              className="inline-flex items-center gap-1 text-[#FCA5A5] font-semibold hover:underline cursor-pointer"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              Show on Map
                            </button>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[#FDE68A]">
                            <ShieldAlert className="w-4 h-4" />
                            GPS location was unavailable when triggered
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Resolved History */}
          {resolvedHistory.length > 0 && (
            <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#1E2F4D]">
                <h2 className="text-sm font-bold text-[#CBD5E1]">Recently Resolved</h2>
              </div>
              <div className="divide-y divide-[#1E2F4D]">
                {resolvedHistory.map((alert) => (
                  <div key={alert.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F8FAFC] truncate">
                        {alert.triggeredByName}
                      </p>
                      <p className="text-xs text-[#94A3B8] truncate">
                        Resolved by {alert.resolvedByName || 'Member'} ·{' '}
                        {formatExactTimestamp(alert.resolvedAtIso)}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#22C55E] shrink-0">Resolved</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
