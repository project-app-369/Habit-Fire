import type { Locale } from "./i18n/index.js";

/**
 * The pool of short, kind lines shown as the app's daily motto. One message runs through all
 * of them: you do not need to be perfect, you only need to keep going, one small thing at a time.
 * Every line exists in every interface language, and none of them judge a missed day.
 *
 * To add a line: append it at the end with a new id (never reuse or renumber ids, so a saved
 * favourite or analytics event keeps pointing at the same words) and fill in every language.
 */
export const QUOTE_TAGS = ["keep-going", "one-thing", "small-steps", "comeback", "be-kind"] as const;
export type QuoteTag = (typeof QUOTE_TAGS)[number];

export type Quote = {
  /** Stable id, e.g. "q01". */
  id: string;
  tag: QuoteTag;
  text: Record<Locale, string>;
};

const q = (id: string, tag: QuoteTag, en: string, vi: string): Quote => ({ id, tag, text: { en, vi } });

export const QUOTES: readonly Quote[] = [
  // keep-going: steady beats intense
  q("q01", "keep-going", "No need to be perfect. Just keep going every day.", "Không cần hoàn hảo. Chỉ cần bước tiếp mỗi ngày."),
  q("q02", "keep-going", "Keep going. Slow still counts.", "Cứ đi tiếp. Chậm vẫn là đi."),
  q("q03", "keep-going", "Showing up is the whole trick.", "Có mặt mỗi ngày đã là bí quyết."),
  q("q04", "keep-going", "Steady wins over intense.", "Đều đặn thắng dồn dập."),
  q("q05", "keep-going", "A little every day adds up to a lot.", "Mỗi ngày một chút, lâu dần thành nhiều."),
  q("q06", "keep-going", "You don't have to feel ready. Just begin.", "Không cần thấy sẵn sàng. Cứ bắt đầu thôi."),
  q("q07", "keep-going", "Consistency is quiet. Do it anyway.", "Kiên trì thì lặng lẽ. Cứ làm thôi."),
  q("q08", "keep-going", "Today is another chance to show up.", "Hôm nay lại là một dịp để có mặt."),
  q("q09", "keep-going", "Progress, not perfection.", "Tiến bộ, không phải hoàn hảo."),
  q("q10", "keep-going", "Keep the fire small and keep it lit.", "Giữ ngọn lửa nhỏ, nhưng đừng để tắt."),
  q("q11", "keep-going", "Habits grow in ordinary days.", "Thói quen lớn lên từ những ngày bình thường."),
  q("q12", "keep-going", "Motivation comes and goes. Routine stays.", "Hứng thú đến rồi đi. Thói quen ở lại."),
  q("q13", "keep-going", "Do it on the easy days and the hard ones.", "Làm cả vào ngày dễ lẫn ngày khó."),
  q("q14", "keep-going", "Far is reached one day at a time.", "Đường xa đi từng ngày rồi cũng tới."),
  q("q15", "keep-going", "Keep going. Future you is grateful.", "Cứ tiếp tục. Bạn của sau này sẽ cảm ơn."),
  q("q16", "keep-going", "You're building something, even when it's quiet.", "Bạn đang xây điều gì đó, kể cả khi chẳng ai thấy."),
  q("q17", "keep-going", "Good enough, done today, beats perfect someday.", "Đủ tốt và làm hôm nay hơn hoàn hảo mà để mai."),

  // one-thing: focus on the next step only
  q("q18", "one-thing", "One thing at a time.", "Từng việc một thôi."),
  q("q19", "one-thing", "Just the next step. Nothing more.", "Chỉ bước tiếp theo. Vậy là đủ."),
  q("q20", "one-thing", "Finish one thing, then breathe.", "Xong một việc, rồi hít thở."),
  q("q21", "one-thing", "You can't do it all today. Do this one.", "Hôm nay không làm hết được. Làm việc này đã."),
  q("q22", "one-thing", "Pick one. Start there.", "Chọn một việc. Bắt đầu từ đó."),
  q("q23", "one-thing", "Focus on now. The rest can wait.", "Tập trung vào lúc này. Phần còn lại chờ được."),
  q("q24", "one-thing", "A full list is fine. One item is enough.", "Danh sách dài cũng được. Làm một mục là đủ."),
  q("q25", "one-thing", "Do one thing well, then the next.", "Làm tốt một việc, rồi tới việc kế."),
  q("q26", "one-thing", "Busy is not the goal. Done is.", "Bận rộn không phải mục tiêu. Làm xong mới là."),
  q("q27", "one-thing", "Close the other tabs. Start with this.", "Gác chuyện khác lại. Bắt đầu với việc này."),
  q("q28", "one-thing", "What is the one thing for today?", "Hôm nay, một việc quan trọng nhất là gì?"),
  q("q29", "one-thing", "One page. One rep. One glass of water.", "Một trang sách. Một lần tập. Một cốc nước."),
  q("q30", "one-thing", "Stay with this moment. It's enough.", "Ở lại với lúc này. Vậy là đủ."),
  q("q31", "one-thing", "Don't carry the whole week. Just today.", "Đừng gánh cả tuần. Chỉ hôm nay thôi."),
  q("q32", "one-thing", "Start small, finish, then choose again.", "Bắt đầu nhỏ, làm xong, rồi chọn tiếp."),

  // small-steps: tiny wins count
  q("q33", "small-steps", "Small steps still move you forward.", "Bước nhỏ vẫn đưa bạn đi tới."),
  q("q34", "small-steps", "Two minutes is a real start.", "Hai phút cũng là một khởi đầu thật."),
  q("q35", "small-steps", "Tiny today, solid tomorrow.", "Nhỏ hôm nay, vững ngày mai."),
  q("q36", "small-steps", "A small win is still a win.", "Thắng nhỏ vẫn là thắng."),
  q("q37", "small-steps", "Make it so easy you can't say no.", "Làm nó dễ đến mức không thể từ chối."),
  q("q38", "small-steps", "The minimum version counts.", "Phiên bản tối thiểu vẫn được tính."),
  q("q39", "small-steps", "Little by little becomes a lot.", "Góp gió thành bão."),
  q("q40", "small-steps", "Drops of water fill the jar.", "Tích tiểu thành đại."),
  q("q41", "small-steps", "Do less, but do it today.", "Làm ít thôi, nhưng làm hôm nay."),
  q("q42", "small-steps", "One percent better is still better.", "Tốt hơn một chút vẫn là tốt hơn."),
  q("q43", "small-steps", "A short walk is still a walk.", "Đi bộ ngắn vẫn là đi bộ."),
  q("q44", "small-steps", "Lower the bar. Keep the streak of trying.", "Hạ mức xuống. Giữ thói quen thử mỗi ngày."),
  q("q45", "small-steps", "Start where you are, with what you have.", "Bắt đầu từ nơi bạn đứng, với những gì bạn có."),
  q("q46", "small-steps", "Big changes are small habits, repeated.", "Thay đổi lớn là thói quen nhỏ lặp lại."),
  q("q47", "small-steps", "Even a spark keeps the fire going.", "Một đốm lửa nhỏ cũng giữ được ngọn lửa."),
  q("q48", "small-steps", "Tick one box. That's today's win.", "Đánh dấu một ô. Đó là chiến thắng hôm nay."),
  q("q49", "small-steps", "Half done is more than not started.", "Làm được nửa vẫn hơn chưa bắt đầu."),

  // comeback: returning after a missed day
  q("q50", "comeback", "Missed a day? Just start again today.", "Lỡ một ngày? Hôm nay bắt đầu lại thôi."),
  q("q51", "comeback", "A missed day is a pause, not the end.", "Lỡ một ngày là tạm dừng, không phải kết thúc."),
  q("q52", "comeback", "Welcome back. Pick up where you are.", "Chào mừng quay lại. Tiếp tục từ chỗ bạn đang đứng."),
  q("q53", "comeback", "Never miss twice. Once is just life.", "Đừng lỡ hai lần. Một lần thì ai cũng có."),
  q("q54", "comeback", "Falling off is normal. Coming back is the skill.", "Chệch nhịp là bình thường. Quay lại mới là kỹ năng."),
  q("q55", "comeback", "Today is a clean page.", "Hôm nay là một trang mới."),
  q("q56", "comeback", "The best time to restart is now.", "Lúc tốt nhất để bắt đầu lại là bây giờ."),
  q("q57", "comeback", "You didn't fail. You paused.", "Bạn không thất bại. Bạn chỉ tạm nghỉ."),
  q("q58", "comeback", "A broken streak doesn't break you.", "Chuỗi đứt không có nghĩa bạn gục ngã."),
  q("q59", "comeback", "Begin again, as many times as it takes.", "Bắt đầu lại, bao nhiêu lần cũng được."),
  q("q60", "comeback", "Off track is still on the map.", "Lệch đường vẫn còn trên bản đồ."),
  q("q61", "comeback", "Yesterday is done. Today is yours.", "Hôm qua đã qua. Hôm nay là của bạn."),
  q("q62", "comeback", "Coming back counts more than never slipping.", "Biết quay lại quý hơn chưa từng vấp."),
  q("q63", "comeback", "Rekindle it. One small step is enough.", "Nhóm lại ngọn lửa. Một bước nhỏ là đủ."),
  q("q64", "comeback", "No catching up needed. Just today.", "Không cần bù lại. Chỉ cần hôm nay."),
  q("q65", "comeback", "Rough week? Start with one easy win.", "Tuần vất vả? Bắt đầu bằng một việc dễ."),

  // be-kind: self-compassion, no guilt
  q("q66", "be-kind", "Be kind to yourself. You're learning.", "Hãy dịu dàng với chính mình. Bạn đang học."),
  q("q67", "be-kind", "Rest is part of the plan.", "Nghỉ ngơi cũng là một phần kế hoạch."),
  q("q68", "be-kind", "You're doing better than you think.", "Bạn đang làm tốt hơn bạn nghĩ."),
  q("q69", "be-kind", "Done is better than perfect.", "Xong còn hơn hoàn hảo."),
  q("q70", "be-kind", "Go easy. Gentle still gets there.", "Từ từ thôi. Nhẹ nhàng rồi cũng tới."),
  q("q71", "be-kind", "Your pace is the right pace.", "Nhịp của bạn là nhịp đúng."),
  q("q72", "be-kind", "No guilt. Just the next small step.", "Không áy náy. Chỉ cần bước nhỏ tiếp theo."),
  q("q73", "be-kind", "Some days, trying is the win.", "Có những ngày, cố gắng đã là chiến thắng."),
  q("q74", "be-kind", "Perfect isn't the goal. Better is.", "Mục tiêu không phải hoàn hảo, mà là tốt hơn."),
  q("q75", "be-kind", "Notice what you did, not what you didn't.", "Nhìn vào điều đã làm, đừng nhìn điều chưa làm."),
  q("q76", "be-kind", "You don't need to earn a rest day.", "Bạn không cần phải xứng đáng mới được nghỉ."),
  q("q77", "be-kind", "Be proud of the small things too.", "Hãy tự hào cả về những điều nhỏ."),
  q("q78", "be-kind", "Compare yourself to yesterday, not to others.", "So với chính mình hôm qua, đừng so với người khác."),
  q("q79", "be-kind", "Breathe. You have time.", "Hít thở. Bạn còn thời gian."),
  q("q80", "be-kind", "Growth is messy. That's okay.", "Trưởng thành thì lộn xộn. Không sao cả."),
];

/** Whole days since 1970-01-01 for a YYYY-MM-DD logical date (timezone-free). */
function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Math.floor(Date.UTC(y, (m ?? 1) - 1, d ?? 1) / 86_400_000);
}

/** Small deterministic PRNG (mulberry32) so every device shows the same line on the same day. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The order quotes appear in during one full cycle through the pool. */
function cycleOrder(cycle: number, size: number, salt: number): number[] {
  const order = Array.from({ length: size }, (_, i) => i);
  const next = rng(cycle * 2654435761 + salt);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/**
 * The quote for a logical date (YYYY-MM-DD, as the server's `today`). Walks the whole pool in a
 * shuffled order before any line comes back, so a line never shows two days running and never
 * repeats within one pass. The same date always gives the same quote. `salt` (e.g. a hash of the
 * user id) gives each person their own order; leave it out and everyone sees the same line.
 */
export function quoteForDate(isoDate: string, options: { salt?: number; pool?: readonly Quote[] } = {}): Quote {
  const pool = options.pool ?? QUOTES;
  const salt = options.salt ?? 0;
  if (pool.length === 0) throw new Error("quote pool is empty");
  if (pool.length === 1) return pool[0]!;
  const day = dayNumber(isoDate);
  const size = pool.length;
  // Two lines: just alternate (the seam swap below needs at least three to leave the last line alone).
  if (size === 2) return pool[(((day + salt) % 2) + 2) % 2]!;
  const cycle = Math.floor(day / size);
  const pos = ((day % size) + size) % size;
  const order = cycleOrder(cycle, size, salt);
  // Seam between passes: if this pass would open with the line the last pass closed on, swap
  // its first two lines so the same quote never appears on two days in a row.
  const prevLast = cycleOrder(cycle - 1, size, salt)[size - 1];
  if (order[0] === prevLast) [order[0], order[1]] = [order[1]!, order[0]!];
  return pool[order[pos]!]!;
}

/** The text of a quote in a language, falling back to English. */
export function quoteText(quote: Quote, locale: Locale): string {
  return quote.text[locale] ?? quote.text.en;
}

/** All quotes with a tag, e.g. to show comeback lines after a missed day. */
export function quotesByTag(tag: QuoteTag): Quote[] {
  return QUOTES.filter((x) => x.tag === tag);
}

/** Parts of the day that choose which kind of line fits: begin, keep going, wind down, rest. */
export type DayPart = "morning" | "afternoon" | "evening" | "night";

export function dayPartForHour(hour: number): DayPart {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 11) return "morning";
  if (h >= 11 && h < 17) return "afternoon";
  if (h >= 17 && h < 22) return "evening";
  return "night";
}

/** Which tags read right at each part of the day (mornings start small, evenings are kind). */
export const DAY_PART_TAGS: Record<DayPart, readonly QuoteTag[]> = {
  morning: ["one-thing", "small-steps"],
  afternoon: ["keep-going", "comeback"],
  evening: ["keep-going", "be-kind"],
  night: ["be-kind"],
};

/**
 * The quote for a date and hour: still one deterministic line per date and part of the day,
 * but drawn from the tags that fit that moment. Falls back to the whole pool if a tag set is empty.
 */
export function quoteForMoment(isoDate: string, hour: number, options: { salt?: number } = {}): Quote {
  const part = dayPartForHour(hour);
  const tags = DAY_PART_TAGS[part];
  const pool = QUOTES.filter((x) => tags.includes(x.tag));
  const salt = (options.salt ?? 0) + ["morning", "afternoon", "evening", "night"].indexOf(part) * 7919;
  return quoteForDate(isoDate, { pool: pool.length > 0 ? pool : QUOTES, salt });
}
