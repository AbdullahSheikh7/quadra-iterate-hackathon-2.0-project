import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { badRequest, serviceUnavailable } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { sanitizeText } from '../../lib/sanitize.js';
import type { AuthContext } from '../../types/auth.js';

export interface AiResult {
  output: string;
  provider: 'gemini' | 'local';
  model: string;
  disclaimer: string;
}

const DISCLAIMER =
  'AI-generated guidance is a starting point, not professional advice. Verify important decisions with your university.';

async function callGemini(system: string, prompt: string): Promise<string | undefined> {
  if (!env.GEMINI_API_KEY) return undefined;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.GEMINI_MODEL,
  )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 700 },
      }),
    });
    if (!response.ok) {
      logger.warn({ status: response.status }, 'Gemini request failed; using local fallback');
      return undefined;
    }
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('')
      .trim();
    return text || undefined;
  } catch (error) {
    logger.warn({ err: error }, 'Gemini request error; using local fallback');
    return undefined;
  }
}

async function resolve(
  providerResult: string | undefined,
  local: () => string,
  model: string,
): Promise<AiResult> {
  if (providerResult) {
    return { output: providerResult, provider: 'gemini', model, disclaimer: DISCLAIMER };
  }
  return { output: local(), provider: 'local', model: 'quadra-rules-v1', disclaimer: DISCLAIMER };
}

function titleCase(value: string): string {
  return value.replace(/\b\w/g, (character) => character.toUpperCase());
}

export async function careerGuidance(
  auth: AuthContext,
  input: { interests: string[]; skills?: string[]; targetRole?: string },
): Promise<AiResult> {
  const interests = input.interests
    .map((interest) => sanitizeText(interest, 60))
    .filter(Boolean)
    .slice(0, 12);
  if (interests.length === 0) throw badRequest('List at least one interest');
  const skills = (input.skills ?? [])
    .map((skill) => sanitizeText(skill, 60))
    .filter(Boolean)
    .slice(0, 12);
  const prompt = `A university student in Pakistan is exploring careers.
Interests: ${interests.join(', ')}.
Skills: ${skills.length ? skills.join(', ') : 'not specified'}.
Target role: ${input.targetRole ?? 'not specified'}.
Give 4 concrete career paths, each with: role, why it fits, 3 skills to build, and one portfolio project. Keep it concise and practical.`;
  const gemini = await callGemini(
    'You are a concise university career adviser for students in Pakistan. Use plain language and actionable steps.',
    prompt,
  );
  return resolve(
    gemini,
    () => {
      const primary = titleCase(interests[0] ?? 'technology');
      const secondary = titleCase(interests[1] ?? skills[0] ?? 'communication');
      return [
        `1. ${primary} analyst — fits your interest in ${primary.toLowerCase()}. Build: data literacy, Excel/SQL, stakeholder writing. Project: analyse a public campus dataset and publish a short report.`,
        `2. ${secondary} associate — combines ${secondary.toLowerCase()} with teamwork. Build: domain research, presentation, client communication. Project: create a 10-slide briefing for a local business.`,
        `3. Product associate — turns user problems into features. Build: user interviews, wireframing, prioritisation. Project: prototype an app that solves one campus pain point.`,
        `4. Community and partnerships — leverages your campus network. Build: event planning, CRM basics, negotiation. Project: run a small society event and report outcomes.`,
      ].join('\n\n');
    },
    env.GEMINI_MODEL,
  );
}

export async function generateBio(
  auth: AuthContext,
  input: { role?: string; interests?: string[]; tone?: 'professional' | 'friendly' | 'concise' },
): Promise<AiResult> {
  const role = input.role ? sanitizeText(input.role, 80) : 'university student';
  const interests = (input.interests ?? [])
    .map((interest) => sanitizeText(interest, 40))
    .filter(Boolean);
  const tone = input.tone ?? 'professional';
  const prompt = `Write a ${tone} QUADRA profile bio (max 60 words) for a ${role} interested in ${
    interests.join(', ') || 'campus life'
  }. Include one line on what they are looking for. No hashtags.`;
  const gemini = await callGemini(
    'You write short, authentic university profile bios. Never invent achievements.',
    prompt,
  );
  return resolve(
    gemini,
    () => {
      const focus = interests.length
        ? interests.join(', ')
        : 'learning, building, and meeting people';
      if (tone === 'friendly') {
        return `${titleCase(role)} here. I am into ${focus}. Always up for a chai, a side project, or a good campus event. Say hi if you want to collaborate.`;
      }
      if (tone === 'concise') {
        return `${titleCase(role)} · ${focus}. Open to collaboration and campus opportunities.`;
      }
      return `${titleCase(role)} focused on ${focus}. I enjoy turning ideas into practical projects and learning from people across campus. Open to internships, research, and collaboration.`;
    },
    env.GEMINI_MODEL,
  );
}

export async function studyPlan(
  auth: AuthContext,
  input: { subject: string; hoursPerDay: number; days: number; goals?: string },
): Promise<AiResult> {
  const subject = sanitizeText(input.subject, 120);
  if (!subject) throw badRequest('Subject is required');
  if (input.hoursPerDay < 0.5 || input.hoursPerDay > 12)
    throw badRequest('Hours per day must be between 0.5 and 12');
  if (input.days < 1 || input.days > 60) throw badRequest('Days must be between 1 and 60');
  const prompt = `Create a ${input.days}-day study plan for ${subject}, ${input.hoursPerDay} hours per day. Goal: ${
    input.goals ?? 'exam preparation'
  }. Use day-by-day blocks with revision checkpoints.`;
  const gemini = await callGemini(
    'You are a study-skills coach. Produce realistic, spaced-repetition based plans.',
    prompt,
  );
  return resolve(
    gemini,
    () => {
      const lines: string[] = [];
      for (let day = 1; day <= input.days; day += 1) {
        const phase =
          day === 1
            ? 'Map the syllabus and diagnose weak areas'
            : day % 7 === 0
              ? 'Review, practise past questions, and rest'
              : day % 3 === 0
                ? 'Active recall and mixed practice'
                : 'Learn new material and take notes';
        lines.push(
          `Day ${day} (${input.hoursPerDay}h): ${phase}. Break: 10 minutes every 50 minutes.`,
        );
      }
      return lines.join('\n');
    },
    env.GEMINI_MODEL,
  );
}

export async function summarizeText(auth: AuthContext, text: string): Promise<AiResult> {
  const clean = sanitizeText(text, 12_000);
  if (clean.length < 80) throw badRequest('Provide at least a short paragraph to summarise');
  const gemini = await callGemini(
    'Summarise faithfully. Never add facts that are not in the source.',
    `Summarise the following in 5 bullet points and one action item:\n\n${clean}`,
  );
  return resolve(
    gemini,
    () => {
      const sentences = clean
        .split(/(?<=[.!?])\s+/)
        .map((sentence) => sentence.trim())
        .filter(Boolean);
      const picks = [
        sentences[0],
        sentences[Math.floor(sentences.length / 3)],
        sentences[Math.floor((2 * sentences.length) / 3)],
        sentences[sentences.length - 1],
      ].filter(Boolean);
      return [
        ...picks.slice(0, 4).map((sentence, index) => `• Key point ${index + 1}: ${sentence}`),
        '• Action: verify the source and note any deadlines or names.',
      ].join('\n');
    },
    env.GEMINI_MODEL,
  );
}

export async function campusAssistant(auth: AuthContext, question: string): Promise<AiResult> {
  const clean = sanitizeText(question, 500);
  if (!clean) throw badRequest('Ask a question');
  const [notices, openLabs, events, listings] = await Promise.all([
    prisma.notice.findMany({
      where: { universityId: auth.universityId },
      orderBy: { publishedAt: 'desc' },
      take: 8,
      select: { title: true, category: true, body: true, publishedAt: true },
    }),
    prisma.facultyLab.findMany({
      where: { universityId: auth.universityId, status: 'OPEN' },
      take: 6,
      select: { title: true, description: true },
    }),
    prisma.societyEvent.findMany({
      where: { society: { universityId: auth.universityId }, startsAt: { gte: new Date() } },
      orderBy: { startsAt: 'asc' },
      take: 6,
      select: { title: true, startsAt: true, location: true },
    }),
    prisma.listing.findMany({
      where: { universityId: auth.universityId, status: 'ACTIVE', deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: { title: true, priceCents: true, category: true },
    }),
  ]);

  const context = [
    `Notices: ${notices.map((notice) => `${notice.title} (${notice.category})`).join('; ') || 'none'}`,
    `Open labs: ${openLabs.map((lab) => lab.title).join('; ') || 'none'}`,
    `Upcoming events: ${events.map((event) => `${event.title} at ${event.location ?? 'TBD'} on ${event.startsAt.toISOString()}`).join('; ') || 'none'}`,
    `Marketplace: ${listings.map((listing) => `${listing.title} (${listing.category}, ${listing.priceCents / 100} PKR)`).join('; ') || 'none'}`,
  ].join('\n');

  const gemini = await callGemini(
    'You are the QUADRA campus assistant. Answer only from the supplied campus context. If the answer is not in context, say so and suggest where to check.',
    `Campus context:\n${context}\n\nStudent question: ${clean}`,
  );
  return resolve(
    gemini,
    () => {
      const lower = clean.toLowerCase();
      if (lower.includes('event')) {
        return events.length
          ? `Upcoming events:\n${events.map((event) => `• ${event.title} — ${event.startsAt.toDateString()} at ${event.location ?? 'TBD'}`).join('\n')}`
          : 'No upcoming events are listed right now. Check the societies page later.';
      }
      if (lower.includes('lab') || lower.includes('research')) {
        return openLabs.length
          ? `Open labs:\n${openLabs.map((lab) => `• ${lab.title}: ${lab.description.slice(0, 120)}`).join('\n')}`
          : 'No faculty labs are open right now. Check the Hub again soon.';
      }
      if (lower.includes('notice') || lower.includes('exam') || lower.includes('scholarship')) {
        return notices.length
          ? `Recent notices:\n${notices
              .slice(0, 5)
              .map((notice) => `• [${notice.category}] ${notice.title}`)
              .join('\n')}`
          : 'No notices have been published yet.';
      }
      if (lower.includes('buy') || lower.includes('sell') || lower.includes('market')) {
        return listings.length
          ? `Recent marketplace listings:\n${listings.map((listing) => `• ${listing.title} — ${(listing.priceCents / 100).toFixed(0)} PKR`).join('\n')}`
          : 'No active marketplace listings yet.';
      }
      return `Here is what is happening on your campus:\n${context}`;
    },
    env.GEMINI_MODEL,
  );
}

export function assertAiConfigured(): void {
  if (env.NODE_ENV === 'production' && !env.GEMINI_API_KEY) {
    throw serviceUnavailable('AI features are not configured on this server');
  }
}
