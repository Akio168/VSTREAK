import type { EstimateFailure } from '@/modules/food/estimate';

export const ESTIMATE_MESSAGES: Record<EstimateFailure, string> = {
  invalid_request: 'These photos could not be used. Try another photo.',
  unauthorized: 'Sign in again to get an estimate.',
  no_food: 'No food was found in the photo. Try another photo or enter it yourself.',
  limit_reached: "You have used today's estimates. You can still enter meals yourself.",
  unavailable: 'The estimate did not work. Try again or enter it yourself.',
};
export const OFFLINE_MESSAGE = 'You are offline. Enter the numbers yourself.';

export const NOTICE_TITLE = 'Photos are sent to DeepSeek';
export const NOTICE =
  'To estimate a meal, its photos and your note are sent to DeepSeek, an AI provider in China. Location data is removed first. Avoid photos that show people or documents. The results are estimates and can be wrong.';

export const SUGGESTION_NOTE = 'A rough starting point for keeping your weight. Not medical advice.';
export const CAMERA_DENIED_TITLE = 'Camera access is off';
export const CAMERA_DENIED_HELP = 'Turn it on in Settings, or choose a photo instead.';
export const CAMERA_DENIED = `${CAMERA_DENIED_TITLE}. ${CAMERA_DENIED_HELP}`;
export const NOT_ESTIMATED = 'This photo has not been estimated.';
export const PICK_FAILED = 'That photo could not be added. Try again or choose another one.';
export const SAVE_FAILED = 'The meal could not be saved. Try again.';
