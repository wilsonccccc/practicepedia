// Limits on the remote server's own Jev key (JEV_API_KEY or TYPESAFE_API_KEY).
// A caller who brings their own key in X-Jev-Key is never counted here. Over a
// limit, routing falls back to keywords: the request still succeeds.

/** Per-address calls per minute, plus a total per UTC day. 0 means no limit. */
export class JevBudget {
  constructor({ perIpPerMinute = 10, perDay = 1000, now = () => Date.now() } = {}) {
    Object.assign(this, { perIpPerMinute, perDay, now });
    this.minuteStart = now();
    this.perIp = new Map();
    this.day = utcDay(now());
    this.dayCount = 0;
  }

  /** Take one server-key Jev call for ip. Returns { ok, reason } (reason: 'ip' or 'day'). */
  take(ip) {
    const t = this.now();
    if (t - this.minuteStart >= 60_000) {
      this.minuteStart = t;
      this.perIp.clear();
    }
    const d = utcDay(t);
    if (d !== this.day) {
      this.day = d;
      this.dayCount = 0;
    }
    const used = this.perIp.get(ip) || 0;
    if (this.perIpPerMinute > 0 && used >= this.perIpPerMinute) return { ok: false, reason: 'ip' };
    if (this.perDay > 0 && this.dayCount >= this.perDay) return { ok: false, reason: 'day' };
    this.perIp.set(ip, used + 1);
    this.dayCount += 1;
    return { ok: true, reason: null };
  }

  /** Counts for /health (no addresses). */
  usage() {
    return { used_today: this.dayCount, per_day: this.perDay, per_ip_per_minute: this.perIpPerMinute };
  }
}

function utcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}
