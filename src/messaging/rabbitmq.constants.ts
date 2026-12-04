export const MAX_RETRIES = 3;
export const RETRY_DELAY_MS = 500;
export const PREFETCH_COUNT = 1;
export const DEAD_LETTER_SUFFIX = '.dlq';
export const FALLBACK_PATTERN = '#';
export const QUEUE_OPTIONS = { durable: true, arguments: { 'x-queue-type': 'quorum' } };
export const SOURCE_QUEUE_OPTIONS = {
  ...QUEUE_OPTIONS,
  arguments: { ...QUEUE_OPTIONS.arguments, 'x-delivery-limit': -1 },
};
export const RETRY_COUNT = 'retry-count';
export const ORIGINAL_ROUTING_KEY = 'original-routing-key';
export const FAILURE_REASON = 'failure-reason';
