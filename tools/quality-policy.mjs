// Placement is independent from input style and offline availability.
export const weights = {control:25, visuals:20, feedback:15, replay:15, stability:10, listing:10, ux:5};
export const screens = ['start','controls','pause','result','retry','error'];
export function tier(score) {
  if (!Number.isInteger(score) || score < 0 || score > 100) return 'review';
  return score >= 80 ? 'showcase' : score >= 70 ? 'casual' : 'exclude';
}
export const missingCopy = g => ['tagline','description','tagline_en','description_en']
  .filter(k => typeof g?.[k] !== 'string' || !g[k].trim());
export function assess(review) {
  const errors = [];
  let score = 0;
  for (const [key,max] of Object.entries(weights)) {
    const value = review?.scores?.[key];
    if (!Number.isInteger(value) || value < 0 || value > max) errors.push('scores.'+key);
    else score += value;
  }
  if (errors.length) score = null;
  errors.push(...missingCopy(review));
  for (const screen of screens) {
    const a = review?.tr?.[screen], b = review?.en?.[screen];
    if (typeof a !== 'string' || !a.trim() || typeof b !== 'string' || !b.trim() || a.trim() === b.trim()) errors.push('tr/en.'+screen);
  }
  for (const key of ['firstTurn','artDirection','mobileFit','audienceFit','languageSwitch','progressPreserved','width320','width390']) {
    if (review?.checks?.[key] !== true) errors.push('checks.'+key);
  }
  if (!['swipe','library'].includes(review?.format)) errors.push('format');
  if (review?.format === 'swipe' && review?.checks?.gestureSafe !== true) errors.push('checks.gestureSafe');
  if (typeof review?.category !== 'string' || !review.category.trim()) errors.push('category');
  const placement = tier(score);
  return {score, placement, errors, readyForReview: errors.length === 0 && placement !== 'exclude'};
}
