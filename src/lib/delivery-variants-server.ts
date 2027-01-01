import {getTicketVariantRows} from './db';
import {getCurrentChapter} from './chapters';
import {ticketVariantDays,type TicketVariantStats} from './delivery-variants';
const WINDOW=30;
export async function ticketVariantStats():Promise<TicketVariantStats>{
 const chapter=getCurrentChapter(),ticket=chapter?.ticket??null;
 if(!ticket)return {ticket:null,days:WINDOW,since:null,latest:null,daysCovered:0,variants:[]};
 const rows=(await getTicketVariantRows()).filter(r=>r.at.getTime()>=Date.parse(chapter!.startDate));
 const variants=ticketVariantDays(rows),dates=[...new Set(variants.flatMap(r=>r.dates.map(d=>d.day)))].sort();
 return {ticket,days:WINDOW,since:dates[0]??null,latest:dates.at(-1)??null,daysCovered:dates.length,variants};
}
