// Account-event creation times are the best available evidence for earlier
// decisions, but they cannot establish when an imported review was made.
export function validReviewTime(value){
  if(typeof value!=='string'||!value.trim())return null;
  const time=Date.parse(value);
  return Number.isFinite(time)?new Date(time).toISOString():null;
}
export function auditEventTime(event){
  if(event?.action==='import')return {};
  const reviewedAt=validReviewTime(event?.reviewedAt);
  if(reviewedAt)return {reviewedAt,timeSource:'review'};
  const accountTime=validReviewTime(event?.accountSavedAt);
  return accountTime?{reviewedAt:accountTime,timeSource:'account'}:{};
}
export function withAccountReviewTime(event,createdDate){
  // Base44's UTC entity timestamps may omit the zone. The backtrack must
  // replay after earlier approvals on every device, regardless of locale.
  const source=['nameLaterBatch','heteronymLaterBatch','clearLaterBatch'].includes(event.action)&&typeof createdDate==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(createdDate)?createdDate+'Z':createdDate;
  const accountSavedAt=validReviewTime(source);
  return accountSavedAt&&event.action!=='import'?{...event,accountSavedAt}:event;
}
export function reviewTimeValue(decision){
  const date=validReviewTime(decision?.reviewedAt);
  return date?Date.parse(date):null;
}
