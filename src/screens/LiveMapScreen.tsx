import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  LocateFixed,
  MapPinOff,
  Maximize2,
  Navigation,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppScreen, type FamilyMember } from '../types/models';
import { MemberStateLabel } from '../components/StatusIndicators';
import {
  formatCoords,
  formatExactTimestamp,
  formatRelativeTime,
  getInitials,
} from '../utils/formatters';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

// Neutral world overview strictly when zero approved members have shared a real GPS fix yet.
// We never render a fake member marker at this coordinate.
const NEUTRAL_OVERVIEW_CENTER = { lat: 20, lng: 0 };

type MapLoadStatus = 'loading' | 'ready' | 'error';

interface MapsCircleInstance {
  setMap: (map: unknown) => void;
  setCenter: (center: { lat: number; lng: number }) => void;
  setRadius: (radius: number) => void;
  setOptions: (options: { fillColor: string; strokeColor: string }) => void;
}

interface MapsBoundsInstance {
  extend: (point: { lat: number; lng: number }) => void;
}

interface MapsLibLike {
  Circle?: new (options: {
    map: unknown;
    center: { lat: number; lng: number };
    radius: number;
    fillColor: string;
    fillOpacity: number;
    strokeColor: string;
    strokeOpacity: number;
    strokeWeight: number;
    clickable: boolean;
  }) => MapsCircleInstance;
}

interface CoreLibLike {
  LatLngBounds?: new () => MapsBoundsInstance;
}

function hasValidRealGps(member: FamilyMember | null | undefined): member is FamilyMember {
  if (!member) return false;
  if (!member.hasLocation || member.lastLocationSource !== 'browser-gps') return false;
  if (!Number.isFinite(member.lastLat) || !Number.isFinite(member.lastLng)) return false;
  if (member.lastLat < -90 || member.lastLat > 90) return false;
  if (member.lastLng < -180 || member.lastLng > 180) return false;
  if (member.lastLat === 0 && member.lastLng === 0) return false;
  return true;
}

function buildGoogleMapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}

function AccuracyCircle({
  center,
  radiusMeters,
  color,
}: {
  center: { lat: number; lng: number } | null;
  radiusMeters: number;
  color: string;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps') as unknown as MapsLibLike | null;
  const circleRef = useRef<MapsCircleInstance | null>(null);

  const lat = center?.lat ?? null;
  const lng = center?.lng ?? null;

  useEffect(() => {
    const CircleCtor = mapsLib?.Circle;
    if (!map || lat === null || lng === null || !CircleCtor) {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
      return;
    }

    if (!circleRef.current) {
      circleRef.current = new CircleCtor({
        map,
        center: { lat, lng },
        radius: Math.max(radiusMeters, 15),
        fillColor: color,
        fillOpacity: 0.16,
        strokeColor: color,
        strokeOpacity: 0.65,
        strokeWeight: 1.5,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter({ lat, lng });
      circleRef.current.setRadius(Math.max(radiusMeters, 15));
      circleRef.current.setOptions({
        fillColor: color,
        strokeColor: color,
      });
    }

    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, [map, mapsLib, lat, lng, radiusMeters, color]);

  return null;
}

function MapCameraController({
  focusRequest,
  membersWithLocation,
  followTarget,
  onReady,
}: {
  focusRequest: {
    id: number;
    mode: 'member' | 'fitAll';
    lat?: number;
    lng?: number;
    zoom?: number;
  } | null;
  membersWithLocation: FamilyMember[];
  followTarget: { uid: string; lat: number; lng: number; precision: 'exact' | 'approximate' } | null;
  onReady: () => void;
}) {
  const map = useMap();
  const coreLib = useMapsLibrary('core') as unknown as CoreLibLike | null;
  const lastHandledIdRef = useRef<number>(0);
  const readySignaledRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    if (map && !readySignaledRef.current) {
      readySignaledRef.current = true;
      onReadyRef.current();
    }
  }, [map]);

  // Explicit one-shot pan/zoom/fit commands
  useEffect(() => {
    if (!map || !focusRequest || focusRequest.id === lastHandledIdRef.current) return;

    if (
      focusRequest.mode === 'member' &&
      typeof focusRequest.lat === 'number' &&
      typeof focusRequest.lng === 'number'
    ) {
      lastHandledIdRef.current = focusRequest.id;
      map.panTo({ lat: focusRequest.lat, lng: focusRequest.lng });
      const targetZoom = focusRequest.zoom ?? 16;
      if ((map.getZoom() ?? 2) < targetZoom - 1 || (map.getZoom() ?? 2) > 19) {
        map.setZoom(targetZoom);
      }
      return;
    }

    if (focusRequest.mode === 'fitAll' && membersWithLocation.length > 0) {
      if (membersWithLocation.length === 1) {
        lastHandledIdRef.current = focusRequest.id;
        const only = membersWithLocation[0];
        map.panTo({ lat: only.lastLat, lng: only.lastLng });
        map.setZoom(only.sharingPrecision === 'approximate' ? 13 : 16);
      } else if (coreLib?.LatLngBounds) {
        lastHandledIdRef.current = focusRequest.id;
        const bounds = new coreLib.LatLngBounds();
        membersWithLocation.forEach((m) => {
          bounds.extend({ lat: m.lastLat, lng: m.lastLng });
        });
        map.fitBounds(bounds as unknown as Parameters<typeof map.fitBounds>[0], {
          top: 90,
          bottom: 90,
          left: 60,
          right: 60,
        });
      }
    }
  }, [map, coreLib, focusRequest, membersWithLocation]);

  // Continuous camera follow when user enables Follow Mode
  const followLat = followTarget?.lat ?? null;
  const followLng = followTarget?.lng ?? null;
  const followUid = followTarget?.uid ?? null;
  const followPrecision = followTarget?.precision ?? 'exact';

  useEffect(() => {
    if (!map || !followUid || followLat === null || followLng === null) return;
    map.panTo({ lat: followLat, lng: followLng });
    const minZoom = followPrecision === 'approximate' ? 13 : 15;
    if ((map.getZoom() ?? 2) < minZoom) {
      map.setZoom(minZoom);
    }
  }, [map, followUid, followLat, followLng, followPrecision]);

  return null;
}

export function LiveMapScreen() {
  const {
    approvedMembers,
    ownMembership,
    selectedMemberUid,
    navigate,
    gpsState,
    requestManualGpsFix,
    toggleSharing,
    wakeLock,
    pushToast,
  } = useApp();

  const [focusedUid, setFocusedUid] = useState<string | null>(selectedMemberUid);
  const [openInfoUid, setOpenInfoUid] = useState<string | null>(null);
  const [followMode, setFollowMode] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [mapStatus, setMapStatus] = useState<MapLoadStatus>(MAPS_API_KEY ? 'loading' : 'error');
  const [mapErrorDetail, setMapErrorDetail] = useState<string | null>(
    MAPS_API_KEY ? null : 'Google Maps API key is not configured for this preview.'
  );
  const [focusRequest, setFocusRequest] = useState<{
    id: number;
    mode: 'member' | 'fitAll';
    lat?: number;
    lng?: number;
    zoom?: number;
  } | null>(null);
  const reqCounterRef = useRef(1);

  const membersWithLocation = useMemo(
    () => approvedMembers.filter((m) => hasValidRealGps(m)),
    [approvedMembers]
  );

  const activeMember = useMemo(() => {
    if (focusedUid) {
      return approvedMembers.find((m) => m.uid === focusedUid) ?? null;
    }
    if (membersWithLocation.length > 0) return membersWithLocation[0];
    return ownMembership;
  }, [focusedUid, approvedMembers, membersWithLocation, ownMembership]);

  const infoMember = useMemo(() => {
    if (!openInfoUid) return null;
    const found = approvedMembers.find((m) => m.uid === openInfoUid);
    return hasValidRealGps(found) ? found : null;
  }, [openInfoUid, approvedMembers]);

  // Listen for Google Maps auth/quota events and guard against stuck tile loads
  useEffect(() => {
    if (!MAPS_API_KEY) {
      setMapStatus('error');
      setMapErrorDetail('Google Maps API key is not configured for this preview.');
      return;
    }

    const onQuotaExceeded = () => {
      setMapStatus('error');
      setMapErrorDetail(
        'Google Maps could not load (API quota or authorization limit reached). Member coordinates remain live below.'
      );
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);

    const timer = window.setTimeout(() => {
      setMapStatus((prev) => {
        if (prev === 'loading') {
          setMapErrorDetail(
            'Google Maps tiles took too long to load. Check your connection or ad blocker—live member coordinates remain available below.'
          );
          return 'error';
        }
        return prev;
      });
    }, 12000);

    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
      window.clearTimeout(timer);
    };
  }, []);

  // Center on member requested from navigation
  useEffect(() => {
    if (!selectedMemberUid) return;
    setFocusedUid(selectedMemberUid);
    const target = approvedMembers.find((m) => m.uid === selectedMemberUid);
    if (hasValidRealGps(target)) {
      setOpenInfoUid(target.uid);
      reqCounterRef.current += 1;
      setFocusRequest({
        id: reqCounterRef.current,
        mode: 'member',
        lat: target.lastLat,
        lng: target.lastLng,
        zoom: target.sharingPrecision === 'approximate' ? 13 : 16,
      });
    }
  }, [selectedMemberUid, approvedMembers]);

  // Initial auto-fit once real member fixes exist
  const initialFitDoneRef = useRef(false);
  useEffect(() => {
    if (initialFitDoneRef.current || membersWithLocation.length === 0) return;
    initialFitDoneRef.current = true;
    reqCounterRef.current += 1;
    setFocusRequest({ id: reqCounterRef.current, mode: 'fitAll' });
  }, [membersWithLocation.length]);

  const handleSelectMember = (member: FamilyMember, openCallout = true) => {
    setFocusedUid(member.uid);
    if (hasValidRealGps(member)) {
      if (openCallout) setOpenInfoUid(member.uid);
      reqCounterRef.current += 1;
      setFocusRequest({
        id: reqCounterRef.current,
        mode: 'member',
        lat: member.lastLat,
        lng: member.lastLng,
        zoom: member.sharingPrecision === 'approximate' ? 13 : 16,
      });
    } else {
      setOpenInfoUid(null);
      setFollowMode(false);
    }
  };

  const handleFitAll = () => {
    setFollowMode(false);
    if (membersWithLocation.length === 0) {
      pushToast('No family members have shared a real GPS location yet.', 'info');
      return;
    }
    reqCounterRef.current += 1;
    setFocusRequest({ id: reqCounterRef.current, mode: 'fitAll' });
  };

  const handleRefreshMyGps = async () => {
    setRefreshing(true);
    try {
      await requestManualGpsFix(true);
      if (ownMembership) {
        setFocusedUid(ownMembership.uid);
        setOpenInfoUid(ownMembership.uid);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopyCoords = async (member: FamilyMember) => {
    if (!hasValidRealGps(member)) return;
    const text = formatCoords(member.lastLat, member.lastLng, member.sharingPrecision);
    try {
      await navigator.clipboard.writeText(text);
      pushToast(`Copied ${member.displayName.split(' ')[0]}'s coordinates.`, 'success');
    } catch {
      pushToast(`Coordinates: ${text}`, 'info');
    }
  };

  const defaultCenter =
    membersWithLocation.length > 0
      ? { lat: membersWithLocation[0].lastLat, lng: membersWithLocation[0].lastLng }
      : NEUTRAL_OVERVIEW_CENTER;
  const defaultZoom =
    membersWithLocation.length > 0
      ? membersWithLocation[0].sharingPrecision === 'approximate'
        ? 13
        : 15
      : 2;

  const activeMarkerColor = activeMember?.sosActive
    ? '#EF4444'
    : activeMember?.sharingState === 'active'
      ? '#22C55E'
      : '#F59E0B';

  const followTarget =
    followMode && hasValidRealGps(activeMember)
      ? {
          uid: activeMember.uid,
          lat: activeMember.lastLat,
          lng: activeMember.lastLng,
          precision: activeMember.sharingPrecision,
        }
      : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row w-full relative overflow-hidden">
      {/* Explicit-Height Map Stage (prevents 0x0 Flexbox collapse) */}
      <div
        className={`relative w-full shrink-0 lg:shrink lg:h-screen lg:min-h-[600px] lg:flex-1 bg-[#070D19] transition-[height] duration-200 ${
          mapExpanded ? 'h-[calc(100vh-7.25rem)] min-h-[420px]' : 'h-[56vh] min-h-[380px]'
        }`}
      >
        {/* Inner Absolute Layer Guarantees Non-Zero Pixel Dimensions for Google Maps */}
        <div className="absolute inset-0">
          {MAPS_API_KEY && mapStatus !== 'error' ? (
            <APIProvider
              apiKey={MAPS_API_KEY}
              onError={() => {
                setMapStatus('error');
                setMapErrorDetail(
                  'Failed to load Google Maps SDK. Check your connection or API key settings—live member coordinates remain accessible below.'
                );
              }}
            >
              <GoogleMap
                style={{ width: '100%', height: '100%' }}
                defaultCenter={defaultCenter}
                defaultZoom={defaultZoom}
                mapId="DEMO_MAP_ID"
                colorScheme="DARK"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                gestureHandling="greedy"
                disableDefaultUI
                zoomControl
                onTilesLoaded={() => {
                  setMapStatus('ready');
                  setMapErrorDetail(null);
                }}
                onDragstart={() => {
                  if (followMode) setFollowMode(false);
                }}
                onClick={() => setOpenInfoUid(null)}
              >
                <MapCameraController
                  focusRequest={focusRequest}
                  membersWithLocation={membersWithLocation}
                  followTarget={followTarget}
                  onReady={() => {
                    setMapStatus('ready');
                    setMapErrorDetail(null);
                  }}
                />

                {hasValidRealGps(activeMember) && (
                  <AccuracyCircle
                    center={{ lat: activeMember.lastLat, lng: activeMember.lastLng }}
                    radiusMeters={activeMember.lastAccuracyMeters}
                    color={activeMarkerColor}
                  />
                )}

                {membersWithLocation.map((member) => {
                  const isSelected = activeMember?.uid === member.uid;
                  const bg = member.sosActive
                    ? 'bg-[#EF4444] text-white border-white'
                    : member.sharingState === 'active'
                      ? 'bg-[#22C55E] text-[#052E16] border-[#052E16]'
                      : 'bg-[#F59E0B] text-[#451A03] border-[#451A03]';

                  return (
                    <AdvancedMarker
                      key={member.uid}
                      position={{ lat: member.lastLat, lng: member.lastLng }}
                      title={`${member.displayName} (${member.sosActive ? 'SOS Active' : member.sharingState})`}
                      zIndex={member.sosActive ? 50 : isSelected ? 40 : 20}
                      onClick={() => handleSelectMember(member, true)}
                    >
                      <div
                        className={`relative flex flex-col items-center transition-transform cursor-pointer ${
                          isSelected ? 'scale-110' : 'scale-100'
                        }`}
                      >
                        {member.sosActive && (
                          <span className="absolute -top-1 w-12 h-12 rounded-full bg-[#EF4444]/40 animate-ping pointer-events-none" />
                        )}
                        <div
                          className={`relative w-10 h-10 rounded-full border-2 font-extrabold text-xs flex items-center justify-center shadow-lg ${bg}`}
                        >
                          {getInitials(member.displayName)}
                        </div>
                        <span className="mt-1 px-2 py-0.5 rounded-md bg-[#070D19]/92 border border-[#1E2F4D] text-[11px] font-semibold text-[#F8FAFC] whitespace-nowrap shadow">
                          {member.displayName.split(' ')[0]}
                        </span>
                      </div>
                    </AdvancedMarker>
                  );
                })}

                {infoMember && (
                  <InfoWindow
                    position={{ lat: infoMember.lastLat, lng: infoMember.lastLng }}
                    pixelOffset={[0, -56]}
                    headerDisabled
                    onCloseClick={() => setOpenInfoUid(null)}
                  >
                    <div className="p-1.5 min-w-[210px] max-w-[250px] text-[#0F172A] space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate leading-tight">
                            {infoMember.displayName}
                          </p>
                          <p
                            className={`text-[11px] font-semibold mt-0.5 ${
                              infoMember.sosActive
                                ? 'text-[#DC2626]'
                                : infoMember.sharingState === 'active'
                                  ? 'text-[#16A34A]'
                                  : 'text-[#B45309]'
                            }`}
                          >
                            {infoMember.sosActive
                              ? 'SOS Active'
                              : infoMember.sharingState === 'active'
                                ? 'Sharing Live'
                                : 'Paused (Last Fix)'}{' '}
                            · {infoMember.sharingPrecision === 'exact' ? 'Exact GPS' : 'Approx (~1 km)'}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-lg bg-[#F1F5F9] px-2.5 py-2 space-y-0.5 text-[11px]">
                        <p className="font-mono font-semibold tabular-nums text-[#0F172A]">
                          {formatCoords(
                            infoMember.lastLat,
                            infoMember.lastLng,
                            infoMember.sharingPrecision
                          )}
                        </p>
                        <p className="text-[#475569] tabular-nums">
                          ±{infoMember.lastAccuracyMeters}m · {formatRelativeTime(infoMember.lastLocationAtIso)} (
                          {formatExactTimestamp(infoMember.lastLocationAtIso)})
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyCoords(infoMember)}
                          className="flex-1 min-h-[32px] px-2 rounded-md bg-[#E2E8F0] hover:bg-[#CBD5E1] text-[#0F172A] text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          Copy
                        </button>
                        <a
                          href={buildGoogleMapsLink(infoMember.lastLat, infoMember.lastLng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-h-[32px] px-2 rounded-md bg-[#0F1A2E] hover:bg-[#1E2F4D] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Open Maps
                        </a>
                      </div>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </APIProvider>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3 bg-[#070D19]">
              {MAPS_API_KEY ? (
                <AlertTriangle className="w-9 h-9 text-[#F59E0B]" />
              ) : (
                <MapPinOff className="w-9 h-9 text-[#F59E0B]" />
              )}
              <h2 className="text-base sm:text-lg font-bold text-[#F8FAFC]">
                {MAPS_API_KEY ? 'Map display unavailable' : 'Google Maps key unavailable'}
              </h2>
              <p className="text-xs sm:text-sm text-[#94A3B8] max-w-md leading-relaxed">
                {mapErrorDetail ||
                  'Live GPS coordinates remain accessible in the member list below, with one-tap Open in Google Maps links.'}
              </p>
              {MAPS_API_KEY && (
                <button
                  type="button"
                  onClick={() => {
                    setMapStatus('loading');
                    setMapErrorDetail(null);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] hover:bg-[#1E2F4D] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Map
                </button>
              )}
            </div>
          )}
        </div>

        {/* Non-blocking Loading Indicator while SDK/tiles initialize */}
        {mapStatus === 'loading' && MAPS_API_KEY && (
          <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none bg-[#070D19]/75">
            <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#0F1A2E] border border-[#1E2F4D] text-xs font-medium text-[#CBD5E1] shadow-lg">
              <RefreshCw className="w-4 h-4 text-[#22C55E] animate-spin" />
              Loading live dark map…
            </div>
          </div>
        )}

        {/* Top-Left Live Pin Summary */}
        <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
          <div className="px-3 py-1.5 rounded-xl bg-[#0F1A2E]/92 backdrop-blur-md border border-[#1E2F4D] text-xs font-semibold text-[#F8FAFC] shadow-lg tabular-nums flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                membersWithLocation.length > 0 ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'
              }`}
            />
            {membersWithLocation.length} live pin{membersWithLocation.length === 1 ? '' : 's'}
          </div>
          {followMode && activeMember && (
            <div className="px-2.5 py-1.5 rounded-xl bg-[#0C2417]/95 border border-[#22C55E]/50 text-[11px] font-semibold text-[#86EFAC] shadow-lg flex items-center gap-1">
              <Compass className="w-3.5 h-3.5" />
              Following {activeMember.displayName.split(' ')[0]}
            </div>
          )}
          {wakeLock.isActive && (
            <div className="px-2.5 py-1.5 rounded-xl bg-[#0C2417]/95 border border-[#22C55E]/50 text-[11px] font-semibold text-[#86EFAC] shadow-lg flex items-center gap-1">
              <Sun className="w-3.5 h-3.5" />
              Screen awake
            </div>
          )}
        </div>

        {/* Top-Right Overlay Controls */}
        <div className="absolute top-3 right-3 z-20 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleFitAll}
            aria-label="Fit all members on map"
            title="Fit all members"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0F1A2E]/95 border border-[#2A3F63] text-[#F8FAFC] flex items-center justify-center hover:bg-[#16243D] transition-colors shadow-lg cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRefreshMyGps}
            disabled={refreshing}
            aria-label="Update my GPS position"
            title="Update my GPS now"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0F1A2E]/95 border border-[#2A3F63] text-[#22C55E] flex items-center justify-center hover:bg-[#16243D] transition-colors shadow-lg disabled:opacity-50 cursor-pointer"
          >
            {refreshing ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <LocateFixed className="w-4 h-4" />
            )}
          </button>
          {wakeLock.supported && (
            <button
              type="button"
              onClick={() => {
                const next = !wakeLock.enabled;
                wakeLock.setEnabled(next);
                pushToast(
                  next
                    ? 'Screen will stay awake while this map stays open.'
                    : 'Keep screen awake turned off.',
                  'info'
                );
              }}
              aria-pressed={wakeLock.enabled}
              aria-label={wakeLock.enabled ? 'Turn off keep screen awake' : 'Keep screen awake'}
              title={wakeLock.enabled ? 'Keep screen awake: On' : 'Keep screen awake: Off'}
              className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center transition-colors shadow-lg cursor-pointer ${
                wakeLock.enabled
                  ? 'bg-[#0C2417]/95 border-[#22C55E]/60 text-[#22C55E] hover:bg-[#123321]'
                  : 'bg-[#0F1A2E]/95 border-[#2A3F63] text-[#CBD5E1] hover:bg-[#16243D]'
              }`}
            >
              <Sun className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMapExpanded((v) => !v)}
            aria-label={mapExpanded ? 'Show member list' : 'Expand map'}
            title={mapExpanded ? 'Show member list' : 'Expand map'}
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl bg-[#0F1A2E]/95 border border-[#2A3F63] text-[#CBD5E1] flex items-center justify-center hover:bg-[#16243D] transition-colors shadow-lg cursor-pointer"
          >
            {mapExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {/* Honest Empty-Location Notice Overlay */}
        {membersWithLocation.length === 0 && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm z-20 bg-[#0F1A2E]/95 backdrop-blur-md border border-[#1E2F4D] rounded-2xl p-4 space-y-2.5 shadow-xl">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
              <Crosshair className="w-4 h-4 text-[#F59E0B]" />
              No live GPS fixes yet
            </div>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              FAMILY TRACKER never fabricates map positions. Start sharing to place your real
              browser GPS pin on the map for approved family members.
            </p>
            <button
              type="button"
              onClick={() =>
                ownMembership?.sharingState === 'active'
                  ? handleRefreshMyGps()
                  : toggleSharing('active')
              }
              className="min-h-[40px] px-4 rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#16A34A] transition-colors cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              {ownMembership?.sharingState === 'active'
                ? 'Request GPS Fix Now'
                : 'Share My Real Location'}
            </button>
          </div>
        )}
      </div>

      {/* Member Sheet / Desktop Side Rail */}
      <aside
        className={`w-full lg:w-[360px] lg:shrink-0 bg-[#0B1324] border-t lg:border-t-0 lg:border-l border-[#1E2F4D] flex flex-col lg:max-h-screen overflow-hidden ${
          mapExpanded ? 'hidden lg:flex' : 'flex-1 min-h-[220px] lg:flex-none'
        }`}
      >
        {/* Selected Member Detail Card */}
        {activeMember && (
          <div className="p-4 border-b border-[#1E2F4D] space-y-3 bg-[#0F1A2E]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-base font-bold text-[#F8FAFC] truncate">
                  {activeMember.displayName}
                </p>
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <MemberStateLabel member={activeMember} compact />
                  <span className="text-xs text-[#64748B]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs text-[#94A3B8]">
                    {activeMember.sharingPrecision === 'exact' ? 'Exact GPS' : 'Approx (~1 km)'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {hasValidRealGps(activeMember) && (
                  <button
                    type="button"
                    onClick={() => setFollowMode((v) => !v)}
                    className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      followMode
                        ? 'bg-[#0C2417] border-[#22C55E]/60 text-[#86EFAC]'
                        : 'bg-[#16243D] border-[#2A3F63] text-[#CBD5E1] hover:text-[#F8FAFC]'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5" />
                    {followMode ? 'Following' : 'Follow'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate(AppScreen.HISTORY, { memberUid: activeMember.uid })}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#16243D] border border-[#2A3F63] text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  History
                </button>
              </div>
            </div>

            {hasValidRealGps(activeMember) ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#070D19] border border-[#1E2F4D]">
                    <p className="text-[#64748B] text-[11px]">
                      {activeMember.sharingPrecision === 'exact' ? 'Exact coordinates' : 'Approx area'}
                    </p>
                    <p className="font-mono tabular-nums text-[#F8FAFC] mt-0.5 truncate">
                      {formatCoords(
                        activeMember.lastLat,
                        activeMember.lastLng,
                        activeMember.sharingPrecision
                      )}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#070D19] border border-[#1E2F4D]">
                    <p className="text-[#64748B] text-[11px]">Updated · Accuracy</p>
                    <p className="font-mono tabular-nums text-[#F8FAFC] mt-0.5 truncate">
                      {formatRelativeTime(activeMember.lastLocationAtIso)} · ±
                      {activeMember.lastAccuracyMeters}m
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyCoords(activeMember)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] inline-flex items-center justify-center gap-1.5 hover:bg-[#1E2F4D] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Coords
                  </button>
                  <a
                    href={buildGoogleMapsLink(activeMember.lastLat, activeMember.lastLng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#16A34A] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open in Maps
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#94A3B8] bg-[#070D19] border border-[#1E2F4D] rounded-xl p-3 leading-relaxed">
                Location unavailable — no real browser GPS fix has been shared by this member yet.
              </p>
            )}

            {gpsState.lastError && activeMember.uid === ownMembership?.uid && (
              <p className="text-[11px] text-[#FDE68A] leading-snug">{gpsState.lastError}</p>
            )}
          </div>
        )}

        {/* Approved Member Selector List with Exact Inline Coordinates */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#1E2F4D]">
          {approvedMembers.map((member) => {
            const selected = activeMember?.uid === member.uid;
            const validFix = hasValidRealGps(member);
            return (
              <button
                key={member.uid}
                type="button"
                onClick={() => handleSelectMember(member, true)}
                className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  selected ? 'bg-[#16243D]/80' : 'hover:bg-[#0F1A2E]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full border-2 text-xs font-bold flex items-center justify-center shrink-0 ${
                      member.sosActive
                        ? 'border-[#EF4444] bg-[#EF4444]/15 text-[#FCA5A5]'
                        : member.sharingState === 'active'
                          ? 'border-[#22C55E]/70 bg-[#22C55E]/10 text-[#86EFAC]'
                          : 'border-[#F59E0B]/70 bg-[#F59E0B]/10 text-[#FDE68A]'
                    }`}
                  >
                    {getInitials(member.displayName)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F8FAFC] truncate">
                      {member.displayName}
                    </p>
                    <p className="text-[11px] text-[#94A3B8] font-mono tabular-nums truncate">
                      {validFix
                        ? `${formatCoords(member.lastLat, member.lastLng, member.sharingPrecision)} · ${formatRelativeTime(member.lastLocationAtIso)}`
                        : 'No real GPS fix shared'}
                    </p>
                  </div>
                </div>
                <MemberStateLabel member={member} compact />
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
