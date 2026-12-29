/** Public, anonymous outfit token format used by the official SFL image renderer.
 * This module is safe to use in the browser: only fixed numeric slots are accepted.
 * https://github.com/sunflower-land/sunflower-land/blob/main/src/lib/utils/tokenUriBuilder.ts
 */
export const BUMPKIN_AVATAR_SLOTS=['background','body','hair','shirt','pants','shoes','tool','hat','necklace','secondaryTool','coat','onesie','suit','wings','dress','beard','aura','eyes','mouth'] as const;
export function isBumpkinAvatarToken(token:unknown):token is string {
 if(typeof token!=='string'||!/^0_[1-9]\d{0,4}(?:_(?:0|[1-9]\d{0,4})){0,17}$/.test(token))return false;
 // Background is deliberately omitted. The body must be known.
 return token.split('_').length<=BUMPKIN_AVATAR_SLOTS.length;
}
export function bumpkinAvatarImage(token:unknown):string|null {
 return isBumpkinAvatarToken(token)?`https://animations.sunflower-land.com/bumpkin_image/0_v1_${token}/100`:null;
}
