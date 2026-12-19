import { useState } from 'react';
import ProfileModal from './ProfileModal.tsx';
import HowToJoinModal from './HowToJoinModal.jsx';
import './CommunityPage.css';

const COMMUNITIES = [
  { title: 'Telegram', hint: 'Новости и общение', url: 'https://t.me/URGSFL', art: 'community-letter.svg' },
  { title: 'YouTube', hint: 'Видео и гайды', url: 'https://www.youtube.com/@usual.routine.goblin', art: 'community-camera.svg' },
];

const fold = (value) => String(value ?? '').toLocaleLowerCase('ru').replaceAll('ё', 'е');
const farmerName = (farmer) => farmer.game_username?.trim() || `Ферма #${farmer.farm_id}`;
const PAGE_SIZE = 24;
const nameOrder = new Intl.Collator('ru', { sensitivity: 'base', numeric: true });

/**
 * @param {{
 *   farmers?: { farm_id: number; game_username?: string; xp: number; balance: number; coins: number; farm_url: string }[];
 *   guidesByUser?: import('./ProfileCard').GuidesByUser;
 *   unavailable?: boolean;
 * }} props
 */
export default function CommunityPage({ farmers = [], guidesByUser = {}, unavailable = false }) {
  const [picked, setPicked] = useState(null);
  const [showHowTo, setShowHowTo] = useState(false);
  const [query, setQuery] = useState('');
  const [onlyContributors, setOnlyContributors] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const guideCount = (farmer) => {
    const match = guidesByUser[farmer.game_username?.trim().toLowerCase()];
    return (match?.authored.length ?? 0) + (match?.contributed.length ?? 0);
  };
  const filter = fold(query.trim()).replace(/^#\s*/, '');
  const matching = farmers.filter(farmer =>
    (!onlyContributors || guideCount(farmer) > 0) &&
    (!filter || fold(farmerName(farmer)).includes(filter) || String(farmer.farm_id).includes(filter))
  ).sort((a, b) =>
    (b.xp ?? 0) - (a.xp ?? 0) ||
    nameOrder.compare(farmerName(a), farmerName(b)) ||
    Number(a.farm_id) - Number(b.farm_id)
  );
  const hasContributors = farmers.some(farmer => guideCount(farmer) > 0);

  return (
    <div className="urg-community">
      <header className="urg-community-hero">
        <div className="urg-community-hero-copy">
          <p className="urg-community-kicker">USUAL ROUTINE GOBLIN · SUNFLOWER LAND</p>
          <h2>Сообщество фермеров</h2>
          <p>Здесь собраны фермы подписчиков, которые привязали свой аккаунт через нашего Telegram-бота.</p>
          <button type="button" className="urg-community-join" onClick={() => setShowHowTo(true)}>
            <img src="/sprites/crops/sunflower/crop.png" width="23" height="23" alt="" />
            Добавить свою ферму
          </button>
        </div>
        <div className="urg-community-hero-art" aria-hidden="true">
          <img src="/images/brand/sunflower-land.webp" alt="" />
        </div>
      </header>

      <nav className="urg-community-channels" aria-label="Каналы сообщества URG">
        {COMMUNITIES.map(channel => <a key={channel.title} href={channel.url} target="_blank" rel="noopener noreferrer">
          <img src={`/images/brand/${channel.art}`} width="40" height="40" alt="" />
          <span><strong>{channel.title}</strong><small>{channel.hint}</small></span>
        </a>)}
      </nav>

      <section className="urg-community-directory" aria-labelledby="urg-community-farms">
        <div className="urg-community-directory-top">
          <div>
            <h3 id="urg-community-farms">Фермы участников</h3>
            {!unavailable && <p className="urg-community-count" role="status">{filter || onlyContributors
              ? `Найдено: ${matching.length} из ${farmers.length}`
              : `Привязано ферм: ${farmers.length}`}</p>}
          </div>
          {farmers.length > 0 && <div className="urg-community-search">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.5" />
              <path d="M11 11L14.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input type="search" aria-label="Поиск фермы по нику или ID" placeholder="Ник или ID фермы"
              value={query} onChange={(event) => { setQuery(event.target.value); setLimit(PAGE_SIZE); }} />
          </div>}
        </div>

        {hasContributors && <div className="urg-community-filters" data-sfl-glide="" role="group" aria-label="Участники сообщества">
          <button type="button" aria-pressed={!onlyContributors} onClick={() => { setOnlyContributors(false); setLimit(PAGE_SIZE); }}>Все участники</button>
          <button type="button" aria-pressed={onlyContributors} onClick={() => { setOnlyContributors(true); setLimit(PAGE_SIZE); }}>Участники гайдов</button>
        </div>}

        {matching.length > 0 ? (
          <ul className="urg-community-grid">
            {matching.slice(0, limit).map(farmer => {
              const name = farmerName(farmer);
              const guides = guideCount(farmer);
              return <li key={farmer.farm_id}>
                <button type="button" className="urg-community-farm" aria-haspopup="dialog" onClick={() => setPicked(farmer)}>
                  <span className="urg-community-avatar" data-avatar-tone={Math.abs(Number(farmer.farm_id) || 0) % 4} aria-hidden="true">{Array.from(name)[0]?.toLocaleUpperCase('ru')}</span>
                  <span className="urg-community-farm-text"><strong>{name}</strong><small>Ферма #{farmer.farm_id}</small>
                    {guides > 0 && <span className="urg-community-guide-mark"><img src="/sprites/icons/scroll.webp" alt="" width="15" height="15" /> Вклад в гайды</span>}
                  </span>
                </button>
              </li>;
            })}
          </ul>
        ) : <p className="urg-community-empty">{unavailable ? 'Список ферм временно недоступен. Попробуй позже.'
          : farmers.length ? 'Никого не нашли. Проверь ник или ID фермы.'
          : 'Пока никто не привязал ферму. Добавь свою через Telegram-бота.'}</p>}

        {matching.length > limit && <button className="gc-btn-secondary urg-community-more" type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>Показать ещё</button>}
      </section>

      {picked && <ProfileModal username={picked.game_username?.trim() || farmerName(picked)} farmer={picked} guidesByUser={guidesByUser} onClose={() => setPicked(null)} />}
      {showHowTo && <HowToJoinModal onClose={() => setShowHowTo(false)} />}
    </div>
  );
}
