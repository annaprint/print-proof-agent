// Готовые части llm-pass хранятся в artifacts заказа до успешного завершения проверки.
import { q } from '@/lib/db';
import type { PartStore } from '@/lib/resumable';
import type { EditCandidate } from '@/lib/types';

export const LLM_PART_KIND = 'llm_part';

export function llmPartStore(orderId: number): PartStore<EditCandidate[]> {
  const parts = new Map<string, EditCandidate[]>();
  for (const a of q.listArtifacts(orderId, LLM_PART_KIND)) {
    const { key, edits } = JSON.parse(a.content!);
    parts.set(key, edits);
  }
  return {
    load: (key) => parts.get(key),
    save: (key, edits) => {
      parts.set(key, edits);
      q.saveArtifact(orderId, LLM_PART_KIND, { content: JSON.stringify({ key, edits }) });
    },
  };
}
