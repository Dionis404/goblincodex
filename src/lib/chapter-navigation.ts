export type ChapterNavLink = {id:string;label:string;icon:string};
export type ChapterNavGroup = ChapterNavLink & {key:string;children?:ChapterNavLink[]};
const link=(id:string,label:string,icon:string):ChapterNavLink=>({id,label,icon});
export function chapterNavigation(hasPass:boolean):ChapterNavGroup[]{
 return [
  {...link('chapter-overview','Обзор','icons/chapter_icon_3.webp'),key:'overview'},
  {...link('chapter-deliveries','Задания','icons/scroll.webp'),key:'tasks',children:[
   link('chapter-deliveries','Доставки','icons/scroll.webp'),
   link('chapter-poppy','Мега-борд','sfts/poppy.png'),
   link('chapter-chores','Chore','icons/scroll.webp'),
  ]},
  {...link('chapter-auctions','Аукционы','tools/hammer.png'),key:'auctions'},
  {...link('chapter-rewards','Награды','icons/chest.png'),key:'rewards',children:[
   link('chapter-rewards','Предметы главы','icons/gem.webp'),
   ...(hasPass?[link('chapter-pass','Пропуск','icons/gold-pass.png')]:[]),
  ]},
  {...link('chapter-ranking','Рейтинг','icons/trophy.png'),key:'ranking'},
 ];
}
export const chapterPanelId=(target:string)=>target==='chapter-holdings'?'chapter-rewards':target;
export function chapterGroupKey(target:string):string|undefined {
 const panel=chapterPanelId(target);
 return chapterNavigation(true).find(group=>group.id===panel||group.children?.some(child=>child.id===panel))?.key;
}
export function chapterHref(target:string):string {
 return '/codex?tab=chapter'+(target==='chapter-overview'?'':'#'+target);
}
