import type { RecommendationEvaluationMetrics, Track } from '@relax/shared-types';

export class RecommendationEvaluator {
  evaluate(
    recommendedIds: string[],
    relevantIds: Set<string>,
    catalogTracks: Track[],
    k = 10
  ): RecommendationEvaluationMetrics {
    const topK = recommendedIds.slice(0, k);
    if (topK.length === 0) {
      return {
        precisionAtK: 0,
        recallAtK: 0,
        ndcgAtK: 0,
        hitRate: 0,
        intraListDiversity: 0,
        novelty: 0,
      };
    }

    let hits = 0;
    let dcg = 0;
    for (let i = 0; i < topK.length; i++) {
      if (relevantIds.has(topK[i])) {
        hits++;
        dcg += 1 / Math.log2(i + 2);
      }
    }

    const idealCount = Math.min(k, relevantIds.size);
    let idcg = 0;
    for (let i = 0; i < idealCount; i++) {
      idcg += 1 / Math.log2(i + 2);
    }

    const trackMap = new Map(catalogTracks.map((t) => [t.id, t]));
    const uniqueArtists = new Set<string>();
    for (const id of topK) {
      const artist = trackMap.get(id)?.artists[0]?.name;
      if (artist) uniqueArtists.add(artist.toLowerCase());
    }

    return {
      precisionAtK: Math.round((hits / topK.length) * 1000) / 1000,
      recallAtK: relevantIds.size > 0 ? Math.round((hits / relevantIds.size) * 1000) / 1000 : 0,
      ndcgAtK: idcg > 0 ? Math.round((dcg / idcg) * 1000) / 1000 : 0,
      hitRate: hits > 0 ? 1 : 0,
      intraListDiversity: Math.round((uniqueArtists.size / topK.length) * 1000) / 1000,
      novelty: Math.round(((topK.length - hits) / topK.length) * 1000) / 1000,
    };
  }
}
