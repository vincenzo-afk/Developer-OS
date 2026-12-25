import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  MapPin,
  Sun,
} from "lucide-react";
import { useWeather, weatherLabel } from "@/lib/weather";

function Icon({ code, size }: { code: number; size: number }) {
  const label = weatherLabel(code);
  const Symbol =
    label === "Clear sky"
      ? Sun
      : label === "Fog"
        ? CloudFog
        : label === "Drizzle"
          ? CloudDrizzle
          : label.startsWith("Rain")
            ? CloudRain
            : label.startsWith("Snow")
              ? CloudSnow
              : label === "Thunderstorm"
                ? CloudLightning
                : Cloud;
  return <Symbol size={size} strokeWidth={1.4} aria-hidden="true" />;
}

export default function Weather() {
  const { state, request } = useWeather();
  if (state.status !== "ready") {
    const busy = state.status === "locating" || state.status === "loading";
    return (
      <div className="page handoff">
        <MapPin size={34} aria-hidden="true" />
        <h2>Weather where you are</h2>
        <p role="status">
          {state.status === "error"
            ? state.message
            : "Your coordinates go to Open-Meteo for the forecast and OpenStreetMap for the place name. This site does not store them."}
        </p>
        <button className="button primary" disabled={busy} onClick={request}>
          {state.status === "locating"
            ? "Waiting for permission…"
            : busy
              ? "Loading forecast…"
              : "Use my location"}
        </button>
      </div>
    );
  }
  const { weather } = state;
  return (
    <div className="page weather">
      <h2>{weather.place}</h2>
      <div className="weather-now">
        <Icon code={weather.code} size={72} />
        <strong>{weather.temperature}°C</strong>
        <p>
          {weatherLabel(weather.code)}
          <br />
          <small>Feels like {weather.feelsLike}°C</small>
        </p>
      </div>
      <ol>
        {weather.hours.map(hour => (
          <li key={hour.time}>
            <span>{hour.time}</span>
            <Icon code={hour.code} size={22} />
            <b>{hour.temperature}°</b>
          </li>
        ))}
      </ol>
      <p className="note">Forecast by Open-Meteo.</p>
    </div>
  );
}
