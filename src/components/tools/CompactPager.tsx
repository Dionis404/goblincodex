import {useEffect,useState} from 'react';

/** Bounded pages instead of ever-growing "show more" lists. */
export function useCompactPage<T>(items:readonly T[],desktop=5,mobile=3){
 const [small,setSmall]=useState(false);
 const [requested,setPage]=useState(0);
 useEffect(()=>{
  const media=window.matchMedia('(max-width:680px)');
  const sync=()=>setSmall(media.matches);
  sync();media.addEventListener('change',sync);
  return()=>media.removeEventListener('change',sync);
 },[]);
 const size=small?mobile:desktop;
 const pages=Math.max(1,Math.ceil(items.length/size));
 const page=Math.min(requested,pages-1);
 return {items:items.slice(page*size,(page+1)*size),page,pages,total:items.length,size,setPage};
}

export function CompactPager({page,pages,total,size,setPage}:{page:number;pages:number;total:number;size:number;setPage:(page:number)=>void}){
 if(pages<=1)return null;
 return <nav className="fo-pager" aria-label="Страницы результатов">
  <button className="gc-btn-secondary" type="button" onClick={()=>setPage(page-1)} disabled={page===0}>Назад</button>
  <span>{page*size+1}–{Math.min((page+1)*size,total)} из {total}</span>
  <button className="gc-btn-secondary" type="button" onClick={()=>setPage(page+1)} disabled={page+1===pages}>Далее</button>
 </nav>;
}
