import type { CelebrationInsight } from '../types';

export interface InsightResult {
  data: CelebrationInsight | null;
  error: string | null;
}

export const getCelebrationInsight = async (
  country: string,
  language: string = 'English'
): Promise<InsightResult> => {
  try {
    const response = await fetch('/api/insight', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ country, language }),
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        data: null,
        error: payload?.error || 'Unable to load celebration insight.',
      };
    }

    return { data: payload as CelebrationInsight, error: null };
  } catch (error) {
    console.error('Error fetching insight:', error);
    return { data: null, error: 'Unable to reach the insight service.' };
  }
};
