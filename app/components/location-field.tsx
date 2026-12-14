import { useEffect, useRef, useState } from "react";
import type { HomeLocation } from "../../src/db/d1/settings";

export function LocationField({ location }: { location: HomeLocation & { saved: boolean } }) {
  const initial = location.city ? `${location.city}, ${location.state}` : "";
  const [place, setPlace] = useState(location.saved ? initial : "");
  const [options, setOptions] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!location.saved) detect();
    return () => pending.current?.abort();
  }, [location.saved]);

  function resetLookup() {
    pending.current?.abort();
    pending.current = new AbortController();
    setOptions([]);
    setStatus("");
    return pending.current.signal;
  }

  async function lookup(params: Record<string, string>, signal: AbortSignal) {
    if (signal.aborted) return;
    try {
      const response = await fetch("/api/locations", { method: "POST", body: new URLSearchParams(params), signal });
      if (!response.ok) throw new Error();
      const results: string[] = await response.json();
      if (signal.aborted) return;
      if (!results.length) setStatus("No matching city found. Enter your city and state manually.");
      else if (params.query) setOptions(results);
      else {
        setPlace(results[0]);
        setStatus("Check the detected city before saving.");
      }
    } catch {
      if (!signal.aborted) setStatus("Location lookup unavailable. Enter your city and state manually.");
    }
  }

  function search(value: string) {
    setPlace(value);
    const signal = resetLookup();
    const query = value.trim();
    if (query.length < 3 || options.includes(query)) return;
    const timer = window.setTimeout(() => lookup({ query }, signal), 400);
    signal.addEventListener("abort", () => window.clearTimeout(timer));
  }

  function detect() {
    const signal = resetLookup();
    const fallback = () => {
      if (!signal.aborted) setStatus("Couldn’t detect your location. Start typing your city to search.");
    };
    if (!navigator.geolocation) return fallback();
    setStatus("Finding your city…");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      void lookup({ lat: coords.latitude.toFixed(2), lon: coords.longitude.toFixed(2) }, signal);
    }, fallback, { timeout: 10000, maximumAge: 60000 });
  }

  return <div className="wide-field location-field">
    <div className="location-heading">
      <label htmlFor="place">Home city and state</label>
      <button className="text-action" type="button" onClick={detect}>Use my location</button>
    </div>
    <input id="place" name="place" list="cities" value={place} onChange={event => search(event.target.value)}
      placeholder={initial || "Portland, OR"} autoComplete="off" maxLength={100} required={location.saved} aria-describedby="location-status" />
    <datalist id="cities">{options.map(option => <option key={option} value={option} />)}</datalist>
    <small id="location-status" role="status">{status || `${location.saved ? "Saved" : initial ? "Estimated" : "Default"} time zone · ${location.timezone}`}</small>
  </div>;
}
