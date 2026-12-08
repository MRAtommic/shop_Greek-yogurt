"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type LatLng = { lat: number; lng: number };

type Props = {
  center: LatLng;
  value: LatLng | null;
  onChange: (p: LatLng) => void;
  /** circle drawn around the shop (delivery radius) */
  circle?: { lat: number; lng: number; radiusKm: number } | null;
  /** change `n` to fly the map to a point (and move the pin when `setPin`) */
  flyTo?: { lat: number; lng: number; n: number; setPin?: boolean } | null;
  height?: number;
  shopPin?: LatLng | null;
  /** extra dorm markers (clickable) */
  markers?: { name: string; lat: number; lng: number }[];
};

const pinHtml = (color: string, emoji?: string) => `
<div style="position:relative;width:34px;height:44px">
  <svg viewBox="0 0 34 44" width="34" height="44" style="filter:drop-shadow(0 3px 3px rgba(74,47,30,.35))">
    <path d="M17 1C8.7 1 2 7.6 2 15.8 2 26.5 17 43 17 43s15-16.5 15-27.2C32 7.6 25.3 1 17 1z" fill="${color}" stroke="#fff" stroke-width="2.5"/>
    <circle cx="17" cy="16" r="8" fill="#fff"/>
  </svg>
  <div style="position:absolute;top:7px;left:0;width:34px;text-align:center;font-size:15px;line-height:18px">${emoji ?? "🥣"}</div>
</div>`;

export default function MapPicker({ center, value, onChange, circle, flyTo, height = 320, shopPin, markers }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pin = useRef<L.Marker | null>(null);
  const ring = useRef<L.Circle | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // init once
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { center: [center.lat, center.lng], zoom: 16, zoomControl: true, attributionControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);

    const place = (p: LatLng) => {
      if (!pin.current) {
        pin.current = L.marker([p.lat, p.lng], {
          draggable: true,
          icon: L.divIcon({ className: "yg-pin", html: pinHtml("#c45d32"), iconSize: [34, 44], iconAnchor: [17, 43] }),
        }).addTo(m);
        pin.current.on("dragend", () => {
          const ll = pin.current!.getLatLng();
          onChangeRef.current({ lat: ll.lat, lng: ll.lng });
        });
      } else pin.current.setLatLng([p.lat, p.lng]);
    };
    (m as unknown as { _place: typeof place })._place = place;

    m.on("click", (e: L.LeafletMouseEvent) => {
      place({ lat: e.latlng.lat, lng: e.latlng.lng });
      onChangeRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    map.current = m;
    setTimeout(() => m.invalidateSize(), 150);
    return () => {
      m.remove();
      map.current = null;
      pin.current = null;
      ring.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // sync pin with value
  useEffect(() => {
    const m = map.current as (L.Map & { _place?: (p: LatLng) => void }) | null;
    if (!m || !value) return;
    m._place?.(value);
  }, [value]);

  // radius circle
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    ring.current?.remove();
    ring.current = null;
    if (circle && circle.radiusKm > 0) {
      ring.current = L.circle([circle.lat, circle.lng], {
        radius: circle.radiusKm * 1000,
        color: "#d99626",
        weight: 2,
        dashArray: "6 6",
        fillColor: "#ebb042",
        fillOpacity: 0.08,
      }).addTo(m);
    }
  }, [circle?.lat, circle?.lng, circle?.radiusKm]); // eslint-disable-line react-hooks/exhaustive-deps

  // shop + dorm markers
  const layer = useRef<L.LayerGroup | null>(null);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layer.current?.remove();
    const lg = L.layerGroup().addTo(m);
    layer.current = lg;
    if (shopPin) {
      L.marker([shopPin.lat, shopPin.lng], {
        interactive: false,
        icon: L.divIcon({ className: "yg-pin", html: pinHtml("#456f52", "🏠"), iconSize: [34, 44], iconAnchor: [17, 43] }),
      }).addTo(lg);
    }
    (markers ?? []).forEach((d) => {
      const mk = L.marker([d.lat, d.lng], {
        icon: L.divIcon({
          className: "yg-pin",
          html: `<div style="background:#fff;border:2px solid #ebb042;border-radius:999px;padding:2px 8px;font:600 11px var(--font-anuphan),sans-serif;color:#4a2f1e;white-space:nowrap;box-shadow:0 2px 6px rgba(74,47,30,.2)">🏢 ${d.name}</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 10],
        }),
      }).addTo(lg);
      mk.on("click", () => {
        (m as L.Map & { _place?: (p: LatLng) => void })._place?.(d);
        onChangeRef.current({ lat: d.lat, lng: d.lng });
      });
    });
  }, [shopPin?.lat, shopPin?.lng, JSON.stringify(markers)]); // eslint-disable-line react-hooks/exhaustive-deps

  // fly to
  useEffect(() => {
    const m = map.current as (L.Map & { _place?: (p: LatLng) => void }) | null;
    if (!m || !flyTo) return;
    m.flyTo([flyTo.lat, flyTo.lng], Math.max(m.getZoom(), 17), { duration: 0.6 });
    if (flyTo.setPin) m._place?.(flyTo);
  }, [flyTo?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} style={{ height }} className="w-full border border-cream-300 shadow-soft" />;
}
