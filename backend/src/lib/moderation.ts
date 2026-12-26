export interface ModerationResult {
  allowed: boolean;
  status: 'APPROVED' | 'REJECTED' | 'FLAGGED';
  reason?: string;
  categories: string[];
}

const BLOCKED_PATTERNS: Array<{ category: string; regex: RegExp; reason: string }> = [
  {
    category: 'HATE',
    regex: /\b(racial slur|ethnic cleansing|kill all|gas them|subhuman)\b/i,
    reason: 'Hate speech is not allowed',
  },
  {
    category: 'HARASSMENT',
    regex: /\b(i will hurt you|i will find you|kill yourself|kys)\b/i,
    reason: 'Harassment or threats are not allowed',
  },
  {
    category: 'SCAM',
    regex:
      /\b(send (me )?(money|crypto|btc|usdt)|double your (money|crypto)|guaranteed profit|free giveaway|click this link to claim|wallet seed phrase)\b/i,
    reason: 'Scam or fraudulent content is not allowed',
  },
  {
    category: 'SPAM',
    regex: /\b(work from home earn|buy followers|cheap loans?|casino bonus)\b/i,
    reason: 'Spam content is not allowed',
  },
];

const URL_PATTERN = /https?:\/\/[^\s]+/gi;

export function moderateText(text: string): ModerationResult {
  const categories = new Set<string>();
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.regex.test(text)) {
      categories.add(rule.category);
      return {
        allowed: false,
        status: 'REJECTED',
        reason: rule.reason,
        categories: [...categories],
      };
    }
  }

  const urls = text.match(URL_PATTERN) ?? [];
  if (urls.length > 5) {
    return {
      allowed: false,
      status: 'REJECTED',
      reason: 'Too many links in one post',
      categories: ['SPAM'],
    };
  }

  if (/(.)\1{12,}/.test(text)) {
    return {
      allowed: false,
      status: 'FLAGGED',
      reason: 'Content looks like spam',
      categories: ['SPAM'],
    };
  }

  return { allowed: true, status: 'APPROVED', categories: [] };
}
