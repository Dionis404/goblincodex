import { useEffect, useState } from 'react';
import ChapterAuctions from './ChapterAuctions';
import AuctionTiers from './AuctionTiers';
import AuctionForecast from './AuctionForecast';
import './ChapterAuctionTabs.css';

type Tab = 'schedule' | 'history' | 'tiers' | 'forecast';

const TABS: { id: Tab; label: string }[] = [
  { id: 'schedule', label: 'Расписание' },
  { id: 'tiers', label: 'Тиры' },
  { id: 'history', label: 'История' },
  { id: 'forecast', label: 'Аналитика' },
];

const VALID = new Set<Tab>(TABS.map((t) => t.id));

/**
 * Центр аукционов главы: расписание, история, тиры и аналитика — четыре вкладки в одном
 * блоке. Каждая вкладка тянет свои данные клиентом только при открытии
 * (ChapterAuctions самозагружается, AuctionTiers тоже), поэтому неактивные
 * вкладки ничего не весят и не грузят API. Выбранная вкладка отражается в
 * query-параметре ?auktab= — можно дать прямую ссылку на историю или тиры.
 */
export default function ChapterAuctionTabs({ chapterName }: { chapterName: string }) {
  const [tab, setTab] = useState<Tab>('schedule');
  const [urlReady, setUrlReady] = useState(false);
  // SSR и первый рендер всегда показывают расписание; параметр из URL
  // применяем после монтирования — иначе будет hydration mismatch.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('auktab');
    if (fromUrl && VALID.has(fromUrl as Tab) && fromUrl !== 'schedule') {
      setTab(fromUrl as Tab);
    }
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const params = new URLSearchParams(window.location.search);
    if (tab === 'schedule') params.delete('auktab');
    else params.set('auktab', tab);
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }, [tab, urlReady]);

  return (
    <div className="cat-root">
      <div className="cat-tabs" data-sfl-glide="" role="group" aria-label="Аукционы главы">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`cat-tab${tab === t.id ? ' active' : ''}`}
            aria-pressed={tab === t.id}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'schedule' && (
        <ChapterAuctions chapterName={chapterName} maxInitialGroups={3} />
      )}
      {tab === 'history' && (
        <ChapterAuctions
          compactHistory
          dataUrl="/api/auctions/history.json"
          defaultStatusFilter="ended"
          showStatusFilter={false}
          maxInitialGroups={5}
        />
      )}
      {tab === 'tiers' && <AuctionTiers />}
      {tab === 'forecast' && <AuctionForecast />}
    </div>
  );
}
