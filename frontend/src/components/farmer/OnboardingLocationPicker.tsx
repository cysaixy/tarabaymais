import React, { useRef, useEffect } from "react";
import "../../lib/leafletFix";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";

// Approximate center of Cagayan Valley
const CAGAYAN_CENTER: [number, number] = [17.6137, 121.7271];

/** Map controller — handles click-to-pin and marker management. */
function LocationMapController({
  mapRef,
  markerRef,
  value,
  onChange,
}: {
  mapRef: React.MutableRefObject<L.Map | null>;
  markerRef: React.MutableRefObject<L.Marker | null>;
  value: { latitude: number; longitude: number } | null;
  onChange: (v: { latitude: number; longitude: number }) => void;
}) {
  const map = useMap();

  useEffect(() => {
    mapRef.current = map;
    return () => {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
    };
  }, [map, mapRef, markerRef]);

  useEffect(() => {
    const placeMarker = (latlng: L.LatLng) => {
      if (!markerRef.current) {
        markerRef.current = L.marker(latlng, { draggable: true }).addTo(map);
        markerRef.current.on("dragend", () => {
          const pos = markerRef.current!.getLatLng();
          onChange({ latitude: pos.lat, longitude: pos.lng });
        });
      } else {
        markerRef.current.setLatLng(latlng);
      }
      onChange({ latitude: latlng.lat, longitude: latlng.lng });
    };

    if (value && markerRef.current) {
      markerRef.current.setLatLng([value.latitude, value.longitude]);
    } else if (value && !markerRef.current) {
      placeMarker(L.latLng(value.latitude, value.longitude));
    }

    map.on("click", (e: L.LeafletMouseEvent) => placeMarker(e.latlng));
    return () => { map.off("click"); };
  }, [map, value, onChange, markerRef]);

  return null;
}

/** Mini-map that lets the farmer drag a pin to set coordinates. */
export function OnboardingLocationPicker({
  value,
  onChange,
}: {
  value: { latitude: number; longitude: number } | null;
  onChange: (v: { latitude: number; longitude: number }) => void;
}) {
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  return (
    <div className="w-full rounded-2xl border-2 border-guhit bg-white overflow-hidden" style={{ height: 200 }}>
      <MapContainer
        center={value ? [value.latitude, value.longitude] : CAGAYAN_CENTER}
        zoom={value ? 13 : 10}
        style={{ width: "100%", height: "100%" }}
      >
        <LocationMapController
          mapRef={mapRef}
          markerRef={markerRef}
          value={value}
          onChange={onChange}
        />
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
      </MapContainer>
    </div>
  );
}
