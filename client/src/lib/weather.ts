import { useCallback, useState } from "react";

export type Weather = {
  temperature: number;
  feelsLike: number;
  code: number;
  hours: { time: string; temperature: number; code: number }[];
  place: string;
};
type State =
  | { status: "idle" | "locating" | "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; weather: Weather };

export function weatherLabel(code: number) {
  if (code === 0) return "Clear sky";
  if (code >= 1 && code <= 3) return "Partly cloudy";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code === 85 || code === 86) return "Snow showers";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Unknown conditions";
}

/** Index of the hour containing `now`; readings arrive every 15 minutes. */
export const hourIndex = (hours: string[], now: string) =>
  Math.max(
    0,
    hours.findIndex(hour => hour.slice(0, 13) === now.slice(0, 13))
  );

async function placeName(latitude: number, longitude: number) {
  try {
    const query = new URLSearchParams({
      format: "jsonv2",
      lat: String(latitude),
      lon: String(longitude),
      zoom: "10",
    });
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${query}`
    );
    const { address } = (await response.json()) as {
      address?: Record<string, string | undefined>;
    };
    const place =
      address?.city ?? address?.town ?? address?.village ?? address?.county;
    return [place, address?.country].filter(Boolean).join(", ");
  } catch {
    return "";
  }
}

async function fetchWeather(
  latitude: number,
  longitude: number
): Promise<Weather> {
  const query = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,apparent_temperature,weather_code",
    hourly: "temperature_2m,weather_code",
    forecast_days: "2",
    timezone: "auto",
  });
  const [response, place] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?${query}`),
    placeName(latitude, longitude),
  ]);
  if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
  const data = (await response.json()) as {
    current: {
      time: string;
      temperature_2m: number;
      apparent_temperature: number;
      weather_code: number;
    };
    hourly: {
      time: string[];
      temperature_2m: number[];
      weather_code: number[];
    };
  };
  const start = hourIndex(data.hourly.time, data.current.time);
  return {
    temperature: Math.round(data.current.temperature_2m),
    feelsLike: Math.round(data.current.apparent_temperature),
    code: data.current.weather_code,
    hours: data.hourly.time.slice(start, start + 8).map((time, index) => ({
      time: time.slice(11, 16),
      temperature: Math.round(data.hourly.temperature_2m[start + index]),
      code: data.hourly.weather_code[start + index],
    })),
    place: place || "Your location",
  };
}

/** Location is requested only when `request` is called by a click. */
export function useWeather() {
  const [state, setState] = useState<State>({ status: "idle" });
  const request = useCallback(() => {
    if (!navigator.geolocation) {
      setState({
        status: "error",
        message: "This browser cannot share a location.",
      });
      return;
    }
    setState({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setState({ status: "loading" });
        fetchWeather(coords.latitude, coords.longitude)
          .then(weather => setState({ status: "ready", weather }))
          .catch((error: Error) =>
            setState({ status: "error", message: error.message })
          );
      },
      error =>
        setState({
          status: "error",
          message:
            error.code === error.PERMISSION_DENIED
              ? "Location access was declined. Allow it in the browser to see a forecast."
              : "Your location could not be determined.",
        }),
      { timeout: 12_000, maximumAge: 300_000 }
    );
  }, []);
  return { state, request };
}
