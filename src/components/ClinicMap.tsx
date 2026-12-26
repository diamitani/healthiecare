import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Clinic } from '../types/healthie.ts';

interface ClinicMapProps {
  clinics: Clinic[];
  selectedClinicId: string | null;
  centerCoords: { lat: number; lng: number } | null;
  onSelectClinic: (clinic: Clinic) => void;
  heightClass?: string;
}

function createPinIcon(isSelected: boolean, costType: Clinic['costType']) {
  const fill = isSelected
    ? '#1B2420'
    : costType === 'free'
      ? '#01696f'
      : costType === 'charity_care'
        ? '#A85C2A'
        : '#235A5E';
  const size = isSelected ? 34 : 26;

  return L.divIcon({
    className: 'healthie-pin',
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
    html: `<svg width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 6px rgba(27,36,32,0.28));">
      <path d="M14 2C8.48 2 4 6.48 4 12C4 18.75 14 26 14 26C14 26 24 18.75 24 12C24 6.48 19.52 2 14 2Z" fill="${fill}" stroke="#FDFBF6" stroke-width="2"/>
      <circle cx="14" cy="11.5" r="3.5" fill="#FDFBF6"/>
    </svg>`,
  });
}

export default function ClinicMap({
  clinics,
  selectedClinicId,
  centerCoords,
  onSelectClinic,
  heightClass = 'h-[540px]',
}: ClinicMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectClinic);
  onSelectRef.current = onSelectClinic;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [41.8781, -87.6298], // Chicago default
      zoom: 11,
      scrollWheelZoom: false,
      zoomControl: true,
    });

    // 100% Free Open-Source OpenStreetMap Standard Tiles (no login, no API key)
    const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      crossOrigin: true,
    });

    // Automatic fallback to open Wikimedia/OSM France mirror if standard tile errors
    let fallbackAdded = false;
    osmLayer.on('tileerror', () => {
      if (fallbackAdded || !mapRef.current) return;
      fallbackAdded = true;
      L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors, HOT',
        maxZoom: 19,
      }).addTo(mapRef.current);
    });

    osmLayer.addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Ensure tiles immediately fill the container across layout shifts and route transitions
    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(el);
    const t1 = window.setTimeout(() => map.invalidateSize(), 120);
    const t2 = window.setTimeout(() => map.invalidateSize(), 400);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (centerCoords) {
      L.circleMarker([centerCoords.lat, centerCoords.lng], {
        radius: 7,
        color: '#01696f',
        fillColor: '#01696f',
        fillOpacity: 0.25,
        weight: 2,
      })
        .bindTooltip('Search center', { direction: 'top' })
        .addTo(layer);
    }

    const bounds: L.LatLngTuple[] = [];
    const contiguousBounds: L.LatLngTuple[] = [];
    const useCanvasDots = clinics.length > 150;
    const canvasRenderer = useCanvasDots ? L.canvas({ padding: 0.5 }) : undefined;

    for (const clinic of clinics) {
      if (!Number.isFinite(clinic.lat) || !Number.isFinite(clinic.lng)) continue;
      const isSelected = clinic.id === selectedClinicId;
      bounds.push([clinic.lat, clinic.lng]);
      if (clinic.lat >= 24 && clinic.lat <= 50 && clinic.lng >= -126 && clinic.lng <= -66) {
        contiguousBounds.push([clinic.lat, clinic.lng]);
      }

      const pinFill = isSelected
        ? '#1B2420'
        : clinic.costType === 'free'
          ? '#01696f'
          : clinic.costType === 'charity_care'
            ? '#A85C2A'
            : '#235A5E';

      const marker: L.Layer = useCanvasDots
        ? L.circleMarker([clinic.lat, clinic.lng], {
            renderer: canvasRenderer,
            radius: isSelected ? 7 : 5,
            color: '#FDFBF6',
            weight: 1.25,
            fillColor: pinFill,
            fillOpacity: 0.9,
          })
        : L.marker([clinic.lat, clinic.lng], {
            icon: createPinIcon(isSelected, clinic.costType),
            zIndexOffset: isSelected ? 500 : 0,
          });

      const costLabel =
        clinic.costType === 'free'
          ? 'Free Clinic'
          : clinic.costType === 'charity_care'
            ? 'Hospital Charity Care'
            : 'Sliding-Scale FQHC';

      const popupDiv = document.createElement('div');
      popupDiv.style.minWidth = '215px';
      popupDiv.style.fontFamily = '"Plus Jakarta Sans", sans-serif';

      const metaEl = document.createElement('div');
      metaEl.style.fontSize = '11px';
      metaEl.style.color = '#52605A';
      metaEl.style.marginBottom = '4px';
      metaEl.textContent = `${costLabel} · Up to ${clinic.slidingScaleMaxFpl}% FPL`;

      const titleEl = document.createElement('div');
      titleEl.style.fontFamily = '"Cormorant Garamond", serif';
      titleEl.style.fontSize = '19px';
      titleEl.style.fontWeight = '600';
      titleEl.style.color = '#1B2420';
      titleEl.style.lineHeight = '1.15';
      titleEl.style.marginBottom = '4px';
      titleEl.textContent = clinic.name;

      const addrEl = document.createElement('div');
      addrEl.style.fontSize = '12px';
      addrEl.style.color = '#52605A';
      addrEl.style.marginBottom = '8px';
      addrEl.textContent = `${clinic.address}, ${clinic.city}, ${clinic.state} ${clinic.zip}`;

      const btnEl = document.createElement('button');
      btnEl.type = 'button';
      btnEl.style.background = '#01696f';
      btnEl.style.color = '#FDFBF6';
      btnEl.style.border = 'none';
      btnEl.style.borderRadius = '6px';
      btnEl.style.padding = '7px 12px';
      btnEl.style.fontSize = '12px';
      btnEl.style.fontWeight = '500';
      btnEl.style.cursor = 'pointer';
      btnEl.style.width = '100%';
      btnEl.textContent = 'Open Full Clinic Page';
      btnEl.addEventListener('click', () => {
        onSelectRef.current(clinic);
      });

      popupDiv.append(metaEl, titleEl, addrEl, btnEl);
      marker.bindPopup(popupDiv);
      marker.addTo(layer);
    }

    if (selectedClinicId && clinics.length <= 45) {
      const target = clinics.find((c) => c.id === selectedClinicId);
      if (target && Number.isFinite(target.lat) && Number.isFinite(target.lng)) {
        map.panTo([target.lat, target.lng], { animate: true });
      }
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    } else if (bounds.length > 80 && contiguousBounds.length > 0 && !centerCoords) {
      map.fitBounds(contiguousBounds, { padding: [24, 24], maxZoom: 5 });
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    } else if (centerCoords) {
      map.setView([centerCoords.lat, centerCoords.lng], 11);
    }

    map.invalidateSize();
  }, [clinics, selectedClinicId, centerCoords]);

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-[#E2DACB] bg-[#ECE7DC]">
      <div ref={containerRef} className={`w-full min-h-[380px] ${heightClass}`} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2DACB] bg-[#FDFBF6] px-4 py-2.5 text-xs text-[#52605A]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#01696f]" aria-hidden="true" />
            Free Clinic
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#235A5E]" aria-hidden="true" />
            Sliding-Scale FQHC
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#A85C2A]" aria-hidden="true" />
            Hospital Charity Care
          </span>
        </div>
        <span className="font-mono tabular-nums">
          OpenStreetMap · {clinics.length} location{clinics.length === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  );
}
