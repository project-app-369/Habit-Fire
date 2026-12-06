"use client";
import { useEffect, useState } from "react";
import { Quote } from "lucide-react";
import type { getJourney } from "@habit-fire/db";
import { api } from "@/lib/api";
import { useLocale } from "../i18n/LocaleProvider";
const quotes = [['Một việc nhỏ. Làm đến nơi.', 'One small thing. Done well.'], ['Giữ nhịp. Tiến xa.', 'Keep your rhythm. Go further.'], ['Bắt đầu từ bước tiếp theo.', 'Start with the next step.']];
export function DailyInspiration() {
  const { localeTag } = useLocale();
  const [quote, setQuote] = useState('');
  const [day, setDay] = useState(0);
  useEffect(() => {
    let active = true;
    setDay(Math.floor(Date.now() / 86400000));
    api<Awaited<ReturnType<typeof getJourney>>>('/api/journey').then(({ document }) => {
      if (!active) return;
      const plan = document.chapter.plan;
      setQuote(plan.inspirations.find(i => i.quote.trim())?.quote.trim() || plan.why.trim());
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const text = quote || quotes[day % quotes.length]![localeTag.startsWith('vi') ? 0 : 1];
  return <blockquote className={`daily-inspiration ${text.length > 120 ? 'is-long' : ''}`}>
    <Quote size={20} strokeWidth={1.6} aria-hidden="true" /><p>{text}</p>
  </blockquote>;
}
