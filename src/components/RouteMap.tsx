"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type RouteStopMarker = {
  stopNo: number;
  code: string;
  label: string;
  sub?: string;
  lat: number;
  lng: number;
};

type Props = {
  start: { lat: number; lng: number; label: string };
  stops: RouteStopMarker[];
  focusedCode?: string | null;
  onSelectStop?: (code: string) => void;
};

const GOOGLE_STREET_URL = "https://mt{s}.google.com/vt/lyrs=m&hl=th&gl=th&x={x}&y={y}&z={z}";
const OSM_STREET_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

export default function RouteMap({ start, stops, focusedCode, onSelectStop }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tile = useRef<L.TileLayer | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markersByCode = useRef<Map<string, L.Marker>>(new Map());
  const onSelectRef = useRef(onSelectStop);
  onSelectRef.current = onSelectStop;

  const [useFallback, setUseFallback] = useState(false);
  const errCount = useRef(0);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { center: [start.lat, start.lng], zoom: 15, zoomControl: true, attributionControl: true });
    const tl = L.tileLayer(GOOGLE_STREET_URL, {
      subdomains: ["0", "1", "2", "3"],
      maxZoom: 21,
      attribution: "Google Maps",
    });
    tl.on("tileerror", () => {
      errCount.current += 1;
      if (errCount.current >= 4) setUseFallback(true);
    });
    tile.current = tl.addTo(m);
    map.current = m;
    setTimeout(() => m.invalidateSize(), 120);
    return () => {
      m.remove();
      map.current = null;
      tile.current = null;
      layer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !useFallback) return;
    tile.current?.remove();
    tile.current = L.tileLayer(OSM_STREET_URL, {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(m);
  }, [useFallback]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layer.current?.remove();
    markersByCode.current.clear();
    const lg = L.layerGroup().addTo(m);
    layer.current = lg;

    const pts: [number, number][] = [[start.lat, start.lng]];

    // Start marker (Shop / Rider GPS)
    const startMk = L.marker([start.lat, start.lng], {
      icon: L.divIcon({
        className: "yg-pin",
        html: `<div style="display:inline-flex;align-items:center;gap:4px;background:#456f52;color:#fff;border:2px solid #fff;border-radius:999px;padding:3px 9px;font:700 11px var(--font-anuphan),sans-serif;white-space:nowrap;box-shadow:0 3px 8px rgba(0,0,0,.25)">${esc(start.label)}</div>`,
        iconSize: [0, 0],
        iconAnchor: [24, 14],
      }),
    }).addTo(lg);
    startMk.bindPopup(`<b>จุดเริ่มต้น</b><br/>${esc(start.label)}`);

    // Stop markers in delivery sequence
    stops.forEach((s) => {
      pts.push([s.lat, s.lng]);
      const isFirst = s.stopNo === 1;
      const bg = isFirst ? "#c45d32" : "#4a2f1e";
      const mk = L.marker([s.lat, s.lng], {
        icon: L.divIcon({
          className: "yg-pin",
          html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:999px;background:${bg};color:#fff;border:2.5px solid #fff;font:700 13px var(--font-mali),sans-serif;box-shadow:0 3px 8px rgba(0,0,0,.28)">${s.stopNo}</div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        }),
      }).addTo(lg);
      mk.bindPopup(`<b>ส่งจุดที่ ${s.stopNo}: ${esc(s.label)}</b>${s.sub ? `<br/>${esc(s.sub)}` : ""}`);
      mk.on("click", () => onSelectRef.current?.(s.code));
      markersByCode.current.set(s.code, mk);
    });

    // Connected delivery path polyline
    if (pts.length >= 2) {
      L.polyline(pts, {
        color: "#c45d32",
        weight: 4,
        opacity: 0.85,
        dashArray: "8 6",
      }).addTo(lg);
    }

    if (pts.length >= 2) {
      m.fitBounds(L.latLngBounds(pts), { padding: [38, 38], maxZoom: 17 });
    } else {
      m.setView([start.lat, start.lng], 16);
    }
  }, [start.lat, start.lng, start.label, stops]);

  useEffect(() => {
    if (!focusedCode || !map.current) return;
    const mk = markersByCode.current.get(focusedCode);
    if (mk) {
      map.current.panTo(mk.getLatLng());
      mk.openPopup();
    }
  }, [focusedCode]);

  return (
    <div
      ref={el}
      className="h-[240px] w-full overflow-hidden rounded-2xl border border-cream-300 shadow-soft sm:h-[280px]"
    />
  );
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
