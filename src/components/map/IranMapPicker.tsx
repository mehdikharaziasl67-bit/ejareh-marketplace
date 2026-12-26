import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import { findNearestIranCity, getCityInfo } from '../../constants/iranCities';
import { toPersianDigits } from '../../utils/format';

export interface MapLocationChange {
  lat: number;
  lng: number;
  detectedCity?: string;
  detectedNeighborhood?: string;
  detectedAddress?: string;
  source: 'click' | 'drag' | 'gps' | 'search';
}

interface IranMapPickerProps {
  city: string;
  neighborhood?: string;
  lat?: number | null;
  lng?: number | null;
  readOnly?: boolean;
  heightClassName?: string;
  autoLocateOnMount?: boolean;
  onLocationChange?: (loc: MapLocationChange) => void;
}

function createTealPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'ejareh-map-pin',
    iconSize: [38, 46],
    iconAnchor: [19, 44],
    html: `<div style="position:relative;width:38px;height:46px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 4px 8px rgba(15,118,110,0.38));">
      <svg xmlns="http://www.w3.org/2000/svg" width="38" height="46" viewBox="0 0 38 46" fill="none">
        <path d="M19 2C9.611 2 2 9.611 2 19c0 12.1 14.3 23.4 16.05 24.75a1.55 1.55 0 0 0 1.9 0C21.7 42.4 36 31.1 36 19 36 9.611 28.389 2 19 2Z" fill="#0F766E" stroke="#ffffff" stroke-width="2.5"/>
        <circle cx="19" cy="18.5" r="6.5" fill="#ffffff"/>
        <circle cx="19" cy="18.5" r="3" fill="#14B8A6"/>
      </svg>
    </div>`,
  });
}

async function reverseGeocodeFa(lat: number, lng: number): Promise<{
  neighborhood?: string;
  address?: string;
  city?: string;
}> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&accept-language=fa&zoom=16`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return {};
    const data = (await res.json()) as {
      address?: {
        neighbourhood?: string;
        suburb?: string;
        quarter?: string;
        city_district?: string;
        road?: string;
        pedestrian?: string;
        city?: string;
        town?: string;
        village?: string;
        county?: string;
      };
    };
    const addr = data.address;
    if (!addr) return {};
    const neighborhood =
      addr.neighbourhood || addr.suburb || addr.quarter || addr.city_district || undefined;
    const road = addr.road || addr.pedestrian || '';
    const address = [neighborhood, road].filter(Boolean).join('، ') || undefined;
    const city = addr.city || addr.town || addr.county || undefined;
    return { neighborhood, address, city };
  } catch {
    return {};
  }
}

export const IranMapPicker: React.FC<IranMapPickerProps> = ({
  city,
  neighborhood,
  lat,
  lng,
  readOnly = false,
  heightClassName = 'h-72',
  autoLocateOnMount = false,
  onLocationChange,
}) => {
  const cityInfo = getCityInfo(city);
  const effectiveLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : cityInfo.lat;
  const effectiveLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : cityInfo.lng;

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const onLocationChangeRef = useRef(onLocationChange);
  const autoLocateDoneRef = useRef(false);
  const lastCityRef = useRef(city);

  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [statusTone, setStatusTone] = useState<'info' | 'success' | 'warn'>('info');

  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  const moveMarker = useCallback((nextLat: number, nextLng: number, zoom?: number) => {
    const map = mapRef.current;
    const marker = markerRef.current;
    const circle = circleRef.current;
    if (!map || !marker || !circle) return;
    marker.setLatLng([nextLat, nextLng]);
    circle.setLatLng([nextLat, nextLng]);
    if (typeof zoom === 'number') {
      map.setView([nextLat, nextLng], zoom, { animate: true });
    } else {
      map.panTo([nextLat, nextLng], { animate: true });
    }
  }, []);

  const handlePointPicked = useCallback(
    async (nextLat: number, nextLng: number, source: MapLocationChange['source']) => {
      const roundedLat = Number(nextLat.toFixed(6));
      const roundedLng = Number(nextLng.toFixed(6));
      const nearest = findNearestIranCity(roundedLat, roundedLng);
      const detectedCity = nearest.withinIran ? nearest.city.name : undefined;

      onLocationChangeRef.current?.({
        lat: roundedLat,
        lng: roundedLng,
        detectedCity,
        source,
      });

      if (source === 'click' || source === 'drag') {
        const rev = await reverseGeocodeFa(roundedLat, roundedLng);
        if (rev.neighborhood || rev.address) {
          onLocationChangeRef.current?.({
            lat: roundedLat,
            lng: roundedLng,
            detectedCity,
            detectedNeighborhood: rev.neighborhood,
            detectedAddress: rev.address,
            source,
          });
        }
      }
    },
    []
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [effectiveLat, effectiveLng],
      zoom: cityInfo.zoom ?? 13,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const circle = L.circle([effectiveLat, effectiveLng], {
      radius: 350,
      color: '#0F766E',
      fillColor: '#14B8A6',
      fillOpacity: 0.16,
      weight: 1.5,
    }).addTo(map);

    const marker = L.marker([effectiveLat, effectiveLng], {
      icon: createTealPinIcon(),
      draggable: !readOnly,
    }).addTo(map);

    if (!readOnly) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        const { lat: clickLat, lng: clickLng } = e.latlng;
        marker.setLatLng([clickLat, clickLng]);
        circle.setLatLng([clickLat, clickLng]);
        setStatusTone('success');
        setStatusMsg('موقعیت جدید روی نقشه انتخاب شد.');
        void handlePointPicked(clickLat, clickLng, 'click');
      });

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        circle.setLatLng(pos);
        setStatusTone('success');
        setStatusMsg('نشانگر به موقعیت جدید منتقل شد.');
        void handlePointPicked(pos.lat, pos.lng, 'drag');
      });
    }

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    // Ensure proper tile sizing after layout paint
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  // Sync marker when external lat/lng props change
  useEffect(() => {
    if (!mapRef.current || !markerRef.current || !circleRef.current) return;
    if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
      const current = markerRef.current.getLatLng();
      const diff = Math.abs(current.lat - lat) + Math.abs(current.lng - lng);
      if (diff > 0.0001) {
        moveMarker(lat, lng);
      }
    }
  }, [lat, lng, moveMarker]);

  // Pan/zoom to new city when user picks a different city from the dropdown
  useEffect(() => {
    if (lastCityRef.current === city) return;
    lastCityRef.current = city;
    const target = getCityInfo(city);
    // Only snap to city center if current marker is far (> 35km) from the newly selected city
    const currentPos = markerRef.current?.getLatLng();
    if (currentPos) {
      const near = findNearestIranCity(currentPos.lat, currentPos.lng);
      if (near.city.name === target.name && near.distanceKm < 35) {
        return;
      }
    }
    moveMarker(target.lat, target.lng, target.zoom ?? 12);
  }, [city, moveMarker]);

  const detectCurrentLocation = useCallback(
    (isAuto = false) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        if (!isAuto) {
          setStatusTone('warn');
          setStatusMsg('مرورگر شما از موقعیت‌یاب (GPS) پشتیبانی نمی‌کند؛ لطفاً شهر و نقطه را دستی انتخاب کنید.');
        }
        return;
      }

      setLocating(true);
      setStatusTone('info');
      setStatusMsg('در حال تشخیص موقعیت فعلی شما...');

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const userLat = Number(pos.coords.latitude.toFixed(6));
          const userLng = Number(pos.coords.longitude.toFixed(6));
          const nearest = findNearestIranCity(userLat, userLng);

          if (!nearest.withinIran) {
            setLocating(false);
            setStatusTone('warn');
            setStatusMsg(
              'موقعیت GPS خارج از ایران تشخیص داده شد (احتمالاً فیلترشکن روشن است). لطفاً VPN را خاموش کنید یا شهر را از لیست انتخاب نمایید.'
            );
            return;
          }

          lastCityRef.current = nearest.city.name;
          moveMarker(userLat, userLng, 15);
          onLocationChangeRef.current?.({
            lat: userLat,
            lng: userLng,
            detectedCity: nearest.city.name,
            source: 'gps',
          });

          const rev = await reverseGeocodeFa(userLat, userLng);
          if (rev.neighborhood || rev.address) {
            onLocationChangeRef.current?.({
              lat: userLat,
              lng: userLng,
              detectedCity: nearest.city.name,
              detectedNeighborhood: rev.neighborhood,
              detectedAddress: rev.address,
              source: 'gps',
            });
          }

          setLocating(false);
          setStatusTone('success');
          setStatusMsg(
            `موقعیت فعلی شما در «${nearest.city.name}${
              rev.neighborhood ? ` · ${rev.neighborhood}` : ''
            }» شناسایی و روی نقشه فعال شد.`
          );
        },
        (err) => {
          setLocating(false);
          if (isAuto) {
            setStatusMsg('');
            return;
          }
          setStatusTone('warn');
          if (err.code === err.PERMISSION_DENIED) {
            setStatusMsg(
              'دسترسی موقعیت مکانی در مرورگر رد شد. از آیکون قفل کنار آدرس سایت اجازه Location را فعال کنید یا شهر را دستی انتخاب کنید.'
            );
          } else {
            setStatusMsg('دریافت موقعیت GPS زمان‌بر یا ناموفق بود؛ می‌توانید شهر و نقطه روی نقشه را دستی انتخاب کنید.');
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000,
        }
      );
    },
    [moveMarker]
  );

  // Auto-detect current location once when entering Step 5 if requested
  useEffect(() => {
    if (!autoLocateOnMount || readOnly || autoLocateDoneRef.current) return;
    autoLocateDoneRef.current = true;
    detectCurrentLocation(true);
  }, [autoLocateOnMount, readOnly, detectCurrentLocation]);

  const handleSearchAddress = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setStatusTone('info');
    setStatusMsg(`در حال جستجوی «${q}» روی نقشه...`);
    try {
      const fullQuery = `${q}، ${city}، ایران`;
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        fullQuery
      )}&countrycodes=ir&limit=1&accept-language=fa`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      const results = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name?: string;
      }>;
      if (!results || results.length === 0) {
        setStatusTone('warn');
        setStatusMsg(`مکانی با عنوان «${q}» در ${city} یافت نشد؛ می‌توانید مستقیماً روی نقشه کلیک کنید.`);
        return;
      }
      const foundLat = Number(Number(results[0].lat).toFixed(6));
      const foundLng = Number(Number(results[0].lon).toFixed(6));
      const nearest = findNearestIranCity(foundLat, foundLng);
      moveMarker(foundLat, foundLng, 15);
      onLocationChangeRef.current?.({
        lat: foundLat,
        lng: foundLng,
        detectedCity: nearest.withinIran ? nearest.city.name : undefined,
        detectedNeighborhood: q,
        source: 'search',
      });
      setStatusTone('success');
      setStatusMsg(`موقعیت «${q}» روی نقشه انتخاب شد.`);
    } catch {
      setStatusTone('warn');
      setStatusMsg('جستجوی نقشه با خطا مواجه شد؛ لطفاً نقطه را مستقیماً روی نقشه کلیک یا جابه‌جا کنید.');
    } finally {
      setSearching(false);
    }
  };

  const googleMapsRouteUrl = `https://www.google.com/maps/dir/?api=1&destination=${effectiveLat},${effectiveLng}`;
  const neshanUrl = `https://neshan.org/maps/@${effectiveLat},${effectiveLng},15z`;
  const baladUrl = `https://balad.ir/location?latitude=${effectiveLat}&longitude=${effectiveLng}&zoom=15`;

  return (
    <div className="space-y-2.5">
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearchAddress();
                }
              }}
              placeholder={`جستجوی خیابان یا محله در ${city} (مثلاً میدان کاج)`}
              className="w-full h-10 pr-3.5 pl-20 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] text-xs outline-none focus:border-[#14B8A6]"
            />
            <button
              type="button"
              disabled={searching}
              onClick={() => void handleSearchAddress()}
              className="absolute left-1.5 top-1.5 h-7 px-2.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-[#0F766E] hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
            >
              {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>جستجو</span>
            </button>
          </div>

          <button
            type="button"
            disabled={locating}
            onClick={() => detectCurrentLocation(false)}
            className="h-10 px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
          >
            {locating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Crosshair className="w-4 h-4" />
            )}
            <span>{locating ? 'در حال مکان‌یابی...' : 'تشخیص موقعیت فعلی من (GPS)'}</span>
          </button>
        </div>
      )}

      {statusMsg && (
        <div
          className={`px-3 py-2 rounded-xl text-xs border ${
            statusTone === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : statusTone === 'warn'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
              : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900 text-sky-800 dark:text-sky-300'
          }`}
        >
          {statusMsg}
        </div>
      )}

      <div className="relative rounded-2xl overflow-hidden border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-100 dark:bg-slate-900">
        <div ref={mapContainerRef} className={`w-full ${heightClassName} z-0`} />

        <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-[400] px-2.5 py-1 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shadow-xs">
          <MapPin className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
          <span>
            {city}
            {neighborhood ? ` · ${neighborhood}` : ''}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span dir="ltr" className="tabular-nums font-mono">
          {toPersianDigits(effectiveLat.toFixed(4))}, {toPersianDigits(effectiveLng.toFixed(4))}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-semibold">
            <Navigation className="w-3 h-3 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>مسیریابی:</span>
          </span>
          <a
            href={neshanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] font-semibold"
          >
            <span>نشان</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
          <a
            href={baladUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] font-semibold"
          >
            <span>بلد</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
          <a
            href={googleMapsRouteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] font-semibold"
          >
            <span>گوگل‌مپ</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>
    </div>
  );
};
