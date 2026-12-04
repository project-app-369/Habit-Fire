"use client";
import { useEffect, useState } from "react";
import type { getJourney } from "@habit-fire/db";
import { api } from "@/lib/api";
import { useLocale } from "../i18n/LocaleProvider";
const quotes = [['Một việc nhỏ, làm đến nơi.', 'One small thing, done with care.'], ['Giữ nhịp hôm nay. Ngày mai sẽ nhẹ hơn.', 'Keep your rhythm today. Tomorrow gets easier.'], ['Tiến bộ bắt đầu từ bước tiếp theo.', 'Progress begins with the next step.']];
export function DailyInspiration() { const { localeTag } = useLocale(), [quote, setQuote] = useState(''); useEffect(() => { let active = true; api<Awaited<ReturnType<typeof getJourney>>>('/api/journey').then(data => { if (active)
    setQuote(data.document.chapter.plan.inspirations.find(i => i.quote.trim())?.quote ?? data.document.chapter.plan.why); }).catch(() => { }); return () => { active = false; }; }, []); const vi = localeTag.startsWith('vi'); return <blockquote className="daily-inspiration">{quote || quotes[Math.floor(Date.now() / 86400000) % quotes.length]![vi ? 0 : 1]}</blockquote>; }
