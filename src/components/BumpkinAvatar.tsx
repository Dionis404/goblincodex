import {useState} from 'react';
import {bumpkinAvatarImage} from '../lib/bumpkin-avatar-token';

const FALLBACK='/sprites/icons/player.png';
/** The renderer is owned by Sunflower Land. No farm identifier or referrer
 * is sent. Its immutable-by-outfit URL can be cached by the browser/CDN. */
export default function BumpkinAvatar({token,className='',size=56}:{token?:string|null;className?:string;size?:number}){
 const url=bumpkinAvatarImage(token);
 const [failedFor,setFailedFor]=useState<string|null>(null);
 const src=url&&failedFor!==url?url:FALLBACK;
 return <img className={`gc-bumpkin-avatar ${src===FALLBACK?'gc-bumpkin-fallback':'gc-bumpkin-render'} ${className}`} src={src} width={size} height={size} alt="" decoding="async" referrerPolicy="no-referrer" onError={()=>{if(url)setFailedFor(url)}}/>;
}
