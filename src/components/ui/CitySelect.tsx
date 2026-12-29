import React from 'react';
import { MapPin } from 'lucide-react';
import { IRAN_CITIES, IRAN_PROVINCES } from '../../constants/iranCities';
import { ALL_CITIES_LABEL } from '../../lib/searchCity';

interface CitySelectProps {
  value: string;
  onChange: (city: string) => void;
  className?: string;
}

/** Province-grouped city picker (first option: all cities). */
export const CitySelect: React.FC<CitySelectProps> = ({ value, onChange, className = '' }) => (
  <div
    className={`flex items-center gap-1.5 px-2.5 h-10 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] ${className}`}
  >
    <MapPin className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="انتخاب شهر"
      className="w-full min-w-0 bg-transparent text-sm outline-none cursor-pointer"
    >
      <option value={ALL_CITIES_LABEL} className="text-slate-900">
        {ALL_CITIES_LABEL}
      </option>
      {IRAN_PROVINCES.map((prov) => (
        <optgroup key={prov} label={prov} className="text-slate-900">
          {IRAN_CITIES.filter((c) => c.province === prov).map((c) => (
            <option key={c.name} value={c.name} className="text-slate-900">
              {c.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  </div>
);
