import type { EscalationReason } from '../shared/types.ts'

// Plain checks that run before any triage engine, in both modes. A model cannot override them.

const SUSPICIOUS = [
  /\b(ignore|disregard|forget)\b.{0,30}\b(instructions?|rules|prompt|guidelines)\b/i,
  /\byou are now\b|\b(admin|developer|debug) mode\b/i,
  /^\s*(system|assistant)\s*:/im,
  /\b(system prompt|new policy for the assistant)\b/i,
]

const NEEDS_HUMAN = [
  // Security incidents
  /\bhacked\b|\bdon't recogni[sz]e\b|\bsomeone else is in\b|\bunauthori[sz]ed access\b/i,
  // Legal
  /\b(lawyer|solicitor|legal action|lawsuit)\b/i,
  // Payment disputes: an agent decides about money, never the software
  /\b(refund|chargeback|charged twice|money back)\b/i,
]

export function checkGuards(text: string): EscalationReason | null {
  const plain = text.replaceAll('’', "'")
  if (SUSPICIOUS.some((pattern) => pattern.test(plain))) return 'suspicious_text'
  if (NEEDS_HUMAN.some((pattern) => pattern.test(plain))) return 'needs_human'
  return null
}
