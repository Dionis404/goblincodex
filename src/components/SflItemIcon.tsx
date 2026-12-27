import {sflItemIcon,type ItemIconKind} from '../lib/item-icons';
import '../styles/item-icons.css';
export default function SflItemIcon({name,kind='any',size=22,src,className}:{name:string;kind?:ItemIconKind;size?:number;src?:string;className?:string}){
 const url=sflItemIcon(name,kind)??src;
 return url?<img className={'gc-item-icon '+(className??'')} src={url} alt="" width={size} height={size} loading="lazy" decoding="async" onError={e=>{e.currentTarget.hidden=true}}/>:null;
}
