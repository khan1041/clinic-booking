

const DAILY_LIMIT = 25;
const MINUTE_LIMIT = 6;

interface UserUsage {
  dayKey: string;
  dailyCount: number;
  minuteTimestamps: number[];
}

const usageMap = new Map<string, UserUsage>();

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function checkAndConsumeChatQuota(userId: string): {
  allowed: boolean;
  reason?: string;
  remainingDaily: number;
} {
  const now = Date.now();
  const today = getTodayKey();
  const current = usageMap.get(userId) || {
    dayKey: today,
    dailyCount: 0,
    minuteTimestamps: [],
  };

  if (current.dayKey !== today) {
    current.dayKey = today;
    current.dailyCount = 0;
    current.minuteTimestamps = [];
  }

  current.minuteTimestamps = current.minuteTimestamps.filter(
    (ts) => now - ts < 60_000
  );

  if (current.minuteTimestamps.length >= MINUTE_LIMIT) {
    return {
      allowed: false,
      reason: "এক মিনিটে খুব বেশি মেসেজ পাঠানো হয়েছে। একটু পরে চেষ্টা করুন।",
      remainingDaily: Math.max(0, DAILY_LIMIT - current.dailyCount),
    };
  }

  if (current.dailyCount >= DAILY_LIMIT) {
    return {
      allowed: false,
      reason: `আজকের দৈনিক মেসেজ লিমিট (${DAILY_LIMIT}টি) শেষ হয়ে গেছে।`,
      remainingDaily: 0,
    };
  }

  current.dailyCount += 1;
  current.minuteTimestamps.push(now);
  usageMap.set(userId, current);

  return {
    allowed: true,
    remainingDaily: DAILY_LIMIT - current.dailyCount,
  };
}