"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, MapPin, Search, X } from "lucide-react";

export type LatLng = { lat: number; lng: number };

type Props = {
  center: LatLng;
  value: LatLng | null;
  onChange: (p: LatLng) => void;
  circle?: { lat: number; lng: number; radiusKm: number } | null;
  flyTo?: { lat: number; lng: number; n: number; setPin?: boolean } | null;
  heightClass?: string;
  shopPin?: LatLng | null;
  markers?: { name: string; lat: number; lng: number }[];
  googleMapsKey?: string;
};

type Hit = { label: string; sub?: string; lat?: number; lng?: number; placeId?: string; local?: boolean };

const pinHtml = (color: string, kind: "drop" | "shop" = "drop") => `
<div style="position:relative;width:32px;height:42px">
  <svg viewBox="0 0 32 42" width="32" height="42" style="filter:drop-shadow(0 3px 4px rgba(74,47,30,.28))">
    <path d="M16 1C8.3 1 2 7.2 2 15c0 10.2 14 25.5 14 25.5S30 25.2 30 15C30 7.2 23.7 1 16 1z" fill="${color}" stroke="#fff" stroke-width="2.5"/>
    ${kind === "shop"
      ? `<path d="M10.5 15.5L16 11l5.5 4.5v5h-3.5v-3.5h-4v3.5h-3.5z" fill="#fff"/>`
      : `<circle cx="16" cy="15" r="5" fill="#fff"/>`}
  </svg>
</div>`;

const GOOGLE_STREET_URL = "https://mt{s}.google.com/vt/lyrs=m&hl=th&gl=th&x={x}&y={y}&z={z}";
const GOOGLE_SAT_URL = "https://mt{s}.google.com/vt/lyrs=y&hl=th&gl=th&x={x}&y={y}&z={z}";
const OSM_STREET_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ESRI_SAT_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GWindow = Window & { google?: any; __ygGmapsPromise?: Promise<any>; gm_authFailure?: () => void };

function loadGoogleMaps(key: string) {
  const w = window as GWindow;
  if (w.google?.maps) return Promise.resolve(w.google);
  if (!w.__ygGmapsPromise) {
    w.__ygGmapsPromise = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places&language=th&region=TH`;
      s.async = true;
      s.onload = () => (w.google?.maps ? res(w.google) : rej(new Error("Google Maps unavailable")));
      s.onerror = () => rej(new Error("Failed to load Google Maps"));
      document.head.appendChild(s);
    });
  }
  return w.__ygGmapsPromise;
}

export default function MapPicker(props: Props) {
  const key = (props.googleMapsKey || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim();
  const [gmapsReady, setGmapsReady] = useState(false);
  const [gmapsFailed, setGmapsFailed] = useState(false);

  useEffect(() => {
    if (!key) { setGmapsReady(false); setGmapsFailed(false); return; }
    let live = true;
    const w = window as GWindow;
    w.gm_authFailure = () => { if (live) setGmapsFailed(true); };
    loadGoogleMaps(key)
      .then(() => { if (live) { setGmapsReady(true); setGmapsFailed(false); } })
      .catch(() => { if (live) setGmapsFailed(true); });
    return () => { live = false; };
  }, [key]);

  if (key && gmapsReady && !gmapsFailed) {
    return <GoogleMapView {...props} />;
  }
  return <LeafletMapView {...props} />;
}

/* ==================== Google Maps View (when API Key is configured) ==================== */
function GoogleMapView({
  center,
  value,
  onChange,
  circle,
  flyTo,
  heightClass = "h-[260px] sm:h-[320px]",
  shopPin,
  markers,
}: Props) {
  const el = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pinRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ringRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const extraRef = useRef<any[]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [sat, setSat] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState("");
  const skipNextAuto = useRef(false);

  useEffect(() => {
    const g = (window as GWindow).google;
    if (!el.current || !g?.maps || mapRef.current) return;
    const m = new g.maps.Map(el.current, {
      center,
      zoom: 16,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      gestureHandling: "greedy",
    });

    const place = (p: LatLng) => {
      if (!pinRef.current) {
        pinRef.current = new g.maps.Marker({ position: p, map: m, draggable: true });
        pinRef.current.addListener("dragend", () => {
          const ll = pinRef.current.getPosition();
          onChangeRef.current({ lat: ll.lat(), lng: ll.lng() });
        });
      } else {
        pinRef.current.setPosition(p);
      }
    };
    m.__place = place;

    m.addListener("click", (e: { latLng: { lat: () => number; lng: () => number } }) => {
      const p = { lat: e.latLng.lat(), lng: e.latLng.lng() };
      place(p);
      onChangeRef.current(p);
    });
    mapRef.current = m;
    return () => {
      pinRef.current?.setMap(null);
      ringRef.current?.setMap(null);
      extraRef.current.forEach((x) => x.setMap(null));
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (value && mapRef.current?.__place) mapRef.current.__place(value);
  }, [value]);

  useEffect(() => {
    const g = (window as GWindow).google;
    const m = mapRef.current;
    if (!g?.maps || !m) return;
    ringRef.current?.setMap(null);
    if (circle && circle.radiusKm > 0) {
      ringRef.current = new g.maps.Circle({
        map: m,
        center: { lat: circle.lat, lng: circle.lng },
        radius: circle.radiusKm * 1000,
        strokeColor: "#d99626",
        strokeOpacity: 0.85,
        strokeWeight: 2,
        fillColor: "#ebb042",
        fillOpacity: 0.08,
        clickable: false,
      });
    }
  }, [circle?.lat, circle?.lng, circle?.radiusKm]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = (window as GWindow).google;
    const m = mapRef.current;
    if (!g?.maps || !m) return;
    extraRef.current.forEach((x) => x.setMap(null));
    extraRef.current = [];
    if (shopPin) {
      extraRef.current.push(
        new g.maps.Marker({
          position: shopPin,
          map: m,
          title: "ร้าน",
          icon: { path: g.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#456f52", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 },
        })
      );
    }
    (markers ?? []).forEach((d) => {
      const mk = new g.maps.Marker({ position: { lat: d.lat, lng: d.lng }, map: m, title: d.name, label: { text: d.name, fontSize: "11px" } });
      mk.addListener("click", () => {
        m.__place?.({ lat: d.lat, lng: d.lng });
        onChangeRef.current({ lat: d.lat, lng: d.lng });
      });
      extraRef.current.push(mk);
    });
  }, [shopPin?.lat, shopPin?.lng, JSON.stringify(markers)]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !flyTo) return;
    m.panTo({ lat: flyTo.lat, lng: flyTo.lng });
    if ((m.getZoom() ?? 0) < 17) m.setZoom(17);
    if (flyTo.setPin) m.__place?.({ lat: flyTo.lat, lng: flyTo.lng });
  }, [flyTo?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    mapRef.current?.setMapTypeId(sat ? "hybrid" : "roadmap");
  }, [sat]);

  useEffect(() => {
    const term = q.trim();
    if (skipNextAuto.current) { skipNextAuto.current = false; return; }
    if (term.length < 2) { setHits([]); setSearchErr(""); return; }

    const localHits: Hit[] = (markers ?? [])
      .filter((d) => d.name.toLowerCase().includes(term.toLowerCase()))
      .slice(0, 3)
      .map((d) => ({ label: d.name, sub: "จุดแนะนำใกล้ร้าน", lat: d.lat, lng: d.lng, local: true }));
    if (localHits.length) setHits(localHits);

    const t = setTimeout(() => {
      const g = (window as GWindow).google;
      if (!g?.maps) return;
      const runGeoFallback = () => {
        const geo = new g.maps.Geocoder();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        geo.geocode({ address: term, region: "TH" }, (results: any[], st: string) => {
          setSearching(false);
          if (st === "OK" && results?.length) {
            const gHits: Hit[] = results.slice(0, 5).map((r) => ({
              label: r.formatted_address,
              lat: r.geometry.location.lat(),
              lng: r.geometry.location.lng(),
            }));
            setHits([...localHits, ...gHits].slice(0, 6));
            setSearchErr("");
          } else {
            setHits(localHits);
          }
        });
      };

      setSearching(true);
      if (g.maps.places?.AutocompleteService) {
        const svc = new g.maps.places.AutocompleteService();
        svc.getPlacePredictions(
          {
            input: term,
            componentRestrictions: { country: "th" },
            locationBias: new g.maps.LatLng(center.lat, center.lng),
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (preds: any[] | null, status: string) => {
            if (status === "OK" && preds?.length) {
              setSearching(false);
              const gHits: Hit[] = preds.slice(0, 5).map((p) => ({
                label: p.structured_formatting?.main_text || p.description,
                sub: p.structured_formatting?.secondary_text || "",
                placeId: p.place_id,
              }));
              setHits([...localHits, ...gHits].slice(0, 6));
              setSearchErr("");
            } else {
              runGeoFallback();
            }
          }
        );
      } else {
        runGeoFallback();
      }
    }, 260);
    return () => clearTimeout(t);
  }, [q, center.lat, center.lng, markers]);

  function searchPlace(e: React.FormEvent) {
    e.preventDefault();
    const g = (window as GWindow).google;
    if (!q.trim() || !g?.maps) return;
    setSearching(true);
    setSearchErr("");
    setHits([]);
    const geo = new g.maps.Geocoder();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    geo.geocode({ address: q.trim(), region: "TH" }, (results: any[], status: string) => {
      setSearching(false);
      if (status === "OK" && results?.length) {
        setHits(
          results.slice(0, 5).map((r) => ({
            label: r.formatted_address,
            lat: r.geometry.location.lat(),
            lng: r.geometry.location.lng(),
          }))
        );
      } else {
        setSearchErr("ไม่พบสถานที่นี้ ลองพิมพ์ชื่อหอหรือซอยใกล้เคียงนะคะ");
      }
    });
  }

  function applyCoords(p: LatLng) {
    mapRef.current?.panTo(p);
    mapRef.current?.setZoom(17);
    mapRef.current?.__place?.(p);
    onChangeRef.current(p);
  }

  function pickHit(h: Hit) {
    skipNextAuto.current = true;
    setHits([]);
    setSearchErr("");
    setQ(h.sub ? `${h.label} (${h.sub})` : h.label);
    if (h.lat != null && h.lng != null) {
      applyCoords({ lat: h.lat, lng: h.lng });
      return;
    }
    const g = (window as GWindow).google;
    if (h.placeId && g?.maps) {
      setSearching(true);
      const geo = new g.maps.Geocoder();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      geo.geocode({ placeId: h.placeId }, (results: any[], status: string) => {
        setSearching(false);
        if (status === "OK" && results?.[0]?.geometry?.location) {
          applyCoords({ lat: results[0].geometry.location.lat(), lng: results[0].geometry.location.lng() });
        } else {
          setSearchErr("ดึงพิกัดสถานที่นี้ไม่สำเร็จ ลองเลือกอันอื่นหรือปักหมุดบนแผนที่นะคะ");
        }
      });
    }
  }

  return (
    <div className="space-y-2">
      <SearchBar q={q} setQ={setQ} onSearch={searchPlace} searching={searching} hits={hits} err={searchErr} onPick={pickHit} />
      <div className="relative">
        <div ref={el} className={`w-full overflow-hidden rounded-2xl border border-cream-300 shadow-soft ${heightClass}`} />
        <div className="absolute right-2.5 top-2.5 z-10 flex overflow-hidden rounded-full border border-cream-300 bg-white/95 text-xs font-semibold shadow-card">
          <button type="button" onClick={() => setSat(false)} className={`px-3 py-1.5 ${!sat ? "bg-cocoa-800 text-white" : "text-cocoa-600"}`}>
            แผนที่
          </button>
          <button type="button" onClick={() => setSat(true)} className={`px-3 py-1.5 ${sat ? "bg-cocoa-800 text-white" : "text-cocoa-600"}`}>
            ดาวเทียม
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            const c = mapRef.current?.getCenter();
            if (!c) return;
            const p = { lat: c.lat(), lng: c.lng() };
            mapRef.current?.__place?.(p);
            onChangeRef.current(p);
          }}
          className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-cream-300 bg-white/95 px-3 py-1.5 text-xs font-semibold text-cocoa-800 shadow-card hover:bg-white"
        >
          <Crosshair className="h-3.5 w-3.5 text-[#EA4335]" /> ปักหมุดตรงกลางจอ
        </button>
      </div>
    </div>
  );
}

/* ==================== Google Maps Tile View (Zero-key default + Search + Satellite) ==================== */
function LeafletMapView({
  center,
  value,
  onChange,
  circle,
  flyTo,
  heightClass = "h-[260px] sm:h-[320px]",
  shopPin,
  markers,
}: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tile = useRef<L.TileLayer | null>(null);
  const pin = useRef<L.Marker | null>(null);
  const ring = useRef<L.Circle | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [sat, setSat] = useState(false);
  const [useFallbackTiles, setUseFallbackTiles] = useState(false);
  const tileErrCount = useRef(0);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState("");
  const skipNextAuto = useRef(false);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { center: [center.lat, center.lng], zoom: 16, zoomControl: true, attributionControl: true });
    const tl = L.tileLayer(GOOGLE_STREET_URL, {
      subdomains: ["0", "1", "2", "3"],
      maxZoom: 21,
      attribution: "Google Maps",
    });
    tl.on("tileerror", () => {
      tileErrCount.current += 1;
      if (tileErrCount.current >= 4) setUseFallbackTiles(true);
    });
    tile.current = tl.addTo(m);

    const place = (p: LatLng) => {
      if (!pin.current) {
        pin.current = L.marker([p.lat, p.lng], {
          draggable: true,
          icon: L.divIcon({ className: "yg-pin", html: pinHtml("#EA4335"), iconSize: [32, 42], iconAnchor: [16, 41] }),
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
      tile.current = null;
      pin.current = null;
      ring.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // swap street / satellite Google Maps tiles (with OSM fallback if blocked)
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    tile.current?.remove();
    const url = useFallbackTiles
      ? (sat ? ESRI_SAT_URL : OSM_STREET_URL)
      : (sat ? GOOGLE_SAT_URL : GOOGLE_STREET_URL);
    const tl = L.tileLayer(url, {
      ...(useFallbackTiles ? {} : { subdomains: ["0", "1", "2", "3"] }),
      maxZoom: useFallbackTiles ? 19 : 21,
      attribution: useFallbackTiles
        ? (sat ? "&copy; Esri" : "&copy; OpenStreetMap")
        : "Google Maps",
    });
    if (!useFallbackTiles) {
      tl.on("tileerror", () => {
        tileErrCount.current += 1;
        if (tileErrCount.current >= 4) setUseFallbackTiles(true);
      });
    }
    tile.current = tl.addTo(m);
  }, [sat, useFallbackTiles]);

  useEffect(() => {
    const m = map.current as (L.Map & { _place?: (p: LatLng) => void }) | null;
    if (!m || !value) return;
    m._place?.(value);
  }, [value]);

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
        icon: L.divIcon({ className: "yg-pin", html: pinHtml("#456f52", "shop"), iconSize: [32, 42], iconAnchor: [16, 41] }),
      }).addTo(lg);
    }
    (markers ?? []).forEach((d) => {
      const mk = L.marker([d.lat, d.lng], {
        icon: L.divIcon({
          className: "yg-pin",
          html: `<div style="background:#fff;border:1.5px solid #d99626;border-radius:999px;padding:3px 10px;font:600 11px var(--font-anuphan),sans-serif;color:#4a2f1e;white-space:nowrap;box-shadow:0 2px 8px rgba(74,47,30,.14)">${d.name}</div>`,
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

  useEffect(() => {
    const m = map.current as (L.Map & { _place?: (p: LatLng) => void }) | null;
    if (!m || !flyTo) return;
    m.flyTo([flyTo.lat, flyTo.lng], Math.max(m.getZoom(), 17), { duration: 0.6 });
    if (flyTo.setPin) m._place?.(flyTo);
  }, [flyTo?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  async function runFreeSearch(term: string, signal?: AbortSignal, showEmptyErr = false) {
    const localHits: Hit[] = (markers ?? [])
      .filter((d) => d.name.toLowerCase().includes(term.toLowerCase()))
      .slice(0, 3)
      .map((d) => ({ label: d.name, sub: "จุดแนะนำใกล้ร้าน", lat: d.lat, lng: d.lng, local: true }));

    if (localHits.length) setHits(localHits);
    setSearching(true);
    setSearchErr("");
    try {
      let remoteHits: Hit[] = [];
      try {
        const pr = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(term)}&lat=${center.lat}&lon=${center.lng}&limit=6`,
          { signal }
        );
        if (pr.ok) {
          const pj = (await pr.json()) as {
            features?: {
              geometry?: { coordinates?: [number, number] };
              properties?: { name?: string; street?: string; district?: string; city?: string; state?: string; countrycode?: string; country?: string };
            }[];
          };
          const feats = (pj.features ?? []).filter((f) => {
            const cc = f.properties?.countrycode;
            const c = f.properties?.country ?? "";
            return !cc || cc === "TH" || c === "Thailand" || c.includes("ไทย");
          });
          remoteHits = feats
            .map((f) => {
              const coords = f.geometry?.coordinates;
              const prp = f.properties ?? {};
              const title = prp.name || prp.street || prp.district || prp.city || "";
              const sub = [prp.street !== title ? prp.street : "", prp.district, prp.city, prp.state]
                .filter(Boolean)
                .join(", ");
              return coords && title
                ? { label: title, sub: sub || undefined, lat: coords[1], lng: coords[0] }
                : null;
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
      }

      if (remoteHits.length < 3) {
        const vb = `${center.lng - 0.35},${center.lat - 0.35},${center.lng + 0.35},${center.lat + 0.35}`;
        const r = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&countrycodes=th&accept-language=th&viewbox=${vb}&limit=5&q=${encodeURIComponent(term)}`,
          { signal }
        );
        if (r.ok) {
          const data = (await r.json()) as { display_name: string; lat: string; lon: string }[];
          const nomHits: Hit[] = data.map((d) => {
            const parts = d.display_name.split(",").map((s) => s.trim());
            return {
              label: parts[0] || d.display_name,
              sub: parts.slice(1, 4).join(", ") || undefined,
              lat: Number(d.lat),
              lng: Number(d.lon),
            };
          });
          // Put Nominatim Thai hits alongside Photon while deduplicating matching names/positions
          for (const nh of nomHits) {
            const dupHit = remoteHits.some(
              (rh) =>
                rh.label === nh.label ||
                (rh.lat != null && rh.lng != null && nh.lat != null && nh.lng != null &&
                  Math.abs(rh.lat - nh.lat) < 0.0005 && Math.abs(rh.lng - nh.lng) < 0.0005)
            );
            if (!dupHit) remoteHits.push(nh);
          }
        }
      }

      const combined = [...localHits, ...remoteHits].slice(0, 6);
      setHits(combined);
      if (!combined.length && showEmptyErr) {
        setSearchErr("ไม่พบสถานที่นี้ ลองพิมพ์ชื่อถนน ซอย หรือมหาลัยใกล้เคียงนะคะ");
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      if (showEmptyErr) setSearchErr("ค้นหาไม่สำเร็จ ลองเลื่อนแผนที่แล้วแตะปักหมุดได้เลยค่ะ");
    } finally {
      if (!signal?.aborted) setSearching(false);
    }
  }

  useEffect(() => {
    const term = q.trim();
    if (skipNextAuto.current) { skipNextAuto.current = false; return; }
    if (term.length < 2) { setHits([]); setSearchErr(""); return; }
    const ac = new AbortController();
    const t = setTimeout(() => { runFreeSearch(term, ac.signal, false); }, 350);
    return () => { clearTimeout(t); ac.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, center.lat, center.lng, JSON.stringify(markers)]);

  async function searchPlace(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    await runFreeSearch(term, undefined, true);
  }

  function pickHit(h: Hit) {
    if (h.lat == null || h.lng == null) return;
    skipNextAuto.current = true;
    setHits([]);
    setSearchErr("");
    setQ(h.sub ? `${h.label} (${h.sub})` : h.label);
    const p = { lat: h.lat, lng: h.lng };
    const m = map.current as (L.Map & { _place?: (p: LatLng) => void }) | null;
    m?.flyTo([p.lat, p.lng], 17, { duration: 0.6 });
    m?._place?.(p);
    onChangeRef.current(p);
  }

  return (
    <div className="space-y-2">
      <SearchBar q={q} setQ={setQ} onSearch={searchPlace} searching={searching} hits={hits} err={searchErr} onPick={pickHit} />
      <div className="relative">
        <div ref={el} className={`w-full border border-cream-300 shadow-soft ${heightClass}`} />
        <div className="absolute right-2.5 top-2.5 z-[400] flex overflow-hidden rounded-full border border-cream-300 bg-white/95 text-xs font-semibold shadow-card">
          <button type="button" onClick={() => setSat(false)} className={`px-3 py-1.5 ${!sat ? "bg-cocoa-800 text-white" : "text-cocoa-600"}`}>
            แผนที่
          </button>
          <button type="button" onClick={() => setSat(true)} className={`px-3 py-1.5 ${sat ? "bg-cocoa-800 text-white" : "text-cocoa-600"}`}>
            ดาวเทียม
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            const m = map.current as (L.Map & { _place?: (p: LatLng) => void }) | null;
            if (!m) return;
            const c = m.getCenter();
            const p = { lat: c.lat, lng: c.lng };
            m._place?.(p);
            onChangeRef.current(p);
          }}
          className="absolute bottom-3 left-3 z-[400] inline-flex items-center gap-1.5 rounded-full border border-cream-300 bg-white/95 px-3 py-1.5 text-xs font-semibold text-cocoa-800 shadow-card hover:bg-white"
        >
          <Crosshair className="h-3.5 w-3.5 text-[#EA4335]" /> ปักหมุดตรงกลางจอ
        </button>
      </div>
    </div>
  );
}

function SearchBar({
  q,
  setQ,
  onSearch,
  searching,
  hits,
  err,
  onPick,
}: {
  q: string;
  setQ: (v: string) => void;
  onSearch: (e: React.FormEvent) => void;
  searching: boolean;
  hits: Hit[];
  err: string;
  onPick: (h: Hit) => void;
}) {
  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cocoa-400" />
          <input
            type="text"
            className="field !py-2 !pl-9 !pr-8 text-sm"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onSearch(e); } }}
            placeholder="พิมพ์ชื่อหอ ซอย หรือสถานที่ (ค้นหาให้อัตโนมัติ)…"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-cocoa-400 hover:bg-cream-200 hover:text-cocoa-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <button type="button" onClick={onSearch} disabled={!q.trim() || searching} className="btn-soft btn-sm shrink-0">
          {searching ? "ค้นหา…" : "ค้นหา"}
        </button>
      </div>
      {err && <p className="mt-1 text-xs text-cocoa-500">{err}</p>}
      {hits.length > 0 && (
        <div className="absolute inset-x-0 top-full z-[500] mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-cream-300 bg-white shadow-float">
          {hits.map((h, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onPick(h)}
              className="flex w-full items-start gap-2.5 border-b border-cream-200 px-3.5 py-2.5 text-left last:border-0 hover:bg-cream-50"
            >
              <MapPin className={`mt-0.5 h-4 w-4 shrink-0 ${h.local ? "text-caramel-500" : "text-cocoa-400"}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-cocoa-800">{h.label}</span>
                {h.sub && <span className="block truncate text-[11px] text-cocoa-400">{h.sub}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
