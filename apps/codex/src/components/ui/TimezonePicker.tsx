"use client";
import { useMemo, useState } from "react";
import { useLocale } from "../i18n/LocaleProvider";
export function TimezonePicker({ value, onChange, disabled = false }: {
    value: string;
    onChange: (zone: string) => void;
    disabled?: boolean;
}) {
    const { t } = useLocale(), [search, setSearch] = useState('');
    const { zones, device } = useMemo(() => { const device = Intl.DateTimeFormat().resolvedOptions().timeZone; let zones: string[] = []; try {
        zones = Intl.supportedValuesOf('timeZone');
    }
    catch { } return { device, zones: [...new Set([device, value, 'UTC', 'Asia/Saigon', 'Asia/Ho_Chi_Minh', ...zones])].filter(Boolean) }; }, [value]);
    const filtered = zones.filter(z => z === value || z.toLowerCase().includes(search.toLowerCase()));
    return <div className="timezone-picker"><input className="input" type="search" aria-label={t('Search time zones')} placeholder={t('Search time zones')} value={search} onChange={e => setSearch(e.target.value)}/><select className="input" aria-label={t('Timezone')} value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>{filtered.map(z => <option key={z} value={z}>{z}{z === device ? ` · ${t('This device')}` : ''}</option>)}</select></div>;
}
