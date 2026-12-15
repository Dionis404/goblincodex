import type { AuctionWin } from '../lib/ticketsLeaderboard';
import './ChapterTicketLeaderboard.css';

// Иконки валют — те же спрайты игры, что в ChapterAuctions.
const CURRENCY_ICON: Record<string, string> = {
  flower: '/sprites/icons/flower_token.webp',
  gems: '/sprites/icons/gem.webp',
};

const CURRENCY_LABEL: Record<string, string> = {
  flower: 'Flower',
  gems: 'гемы',
  tickets: 'тикеты',
};

function formatAmount(n: number): string {
  return n % 1 === 0 ? String(n) : n.toFixed(1);
}

export default function AuctionWinBadges({ wins }: { wins: AuctionWin[] }) {
  if (wins.length === 0) return null;
  // Один предмет мог быть выигран в нескольких дропах — схлопываем по имени.
  const byItem = new Map<string, { count: number; currencies: Set<string>; title: string[] }>();
  wins.forEach((w) => {
    const agg = byItem.get(w.item_name) ?? { count: 0, currencies: new Set<string>(), title: [] };
    agg.count += 1;
    agg.currencies.add(w.currency);
    agg.title.push(`${w.item_name} — ${formatAmount(w.amount)} ${CURRENCY_LABEL[w.currency] ?? w.currency}`);
    byItem.set(w.item_name, agg);
  });
  return (
    <span className="ctl-wins">
      {[...byItem.entries()].map(([item, agg]) => {
        const icon = CURRENCY_ICON[[...agg.currencies][0]];
        return (
          <span key={item} className="ctl-win" title={agg.title.join('\n')}>
            {icon && <img src={icon} alt="" className="ctl-win-icon" />}
            {item}{agg.count > 1 ? ` ×${agg.count}` : ''}
          </span>
        );
      })}
    </span>
  );
}
