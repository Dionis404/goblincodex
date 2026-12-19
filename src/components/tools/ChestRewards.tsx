import { useState } from 'react';
import { getChestRewards } from '../../lib/chest-rewards';
import { chestIcons } from '../../lib/chest-icons';
import './ChestRewards.css';

const percent = new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 2 });
const labels: Record<string, string> = { Coins: 'Монеты', 'VIP (days)': 'Дни VIP' };
const aliases: Record<string, string> = { Gem: 'гемы', 'Prize Ticket': 'билет', 'Love Charm': 'сердца' };
const rarities = {
  Basic: 'Обычные',
  Bronze: 'Бронзовые',
  Silver: 'Серебряные',
  Gold: 'Золотые',
};

function sprite(name: string, size: number) {
  return <img src={'/sprites/' + chestIcons[name]} width={size} height={size} alt="" />;
}

export default function ChestRewards() {
  const [chests] = useState(getChestRewards);
  const [boxes, setBoxes] = useState(false);
  const [chest, setChest] = useState('Basic');
  const [box, setBox] = useState('Basic Love Box');
  const selected = boxes ? box : chest;
  const setSelected = boxes ? setBox : setChest;
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const groupOf = (name: string) => name.endsWith(' Box') ? name.split(' ')[0] : 'chests';
  const group = groupOf(selected);
  const options = chests.filter(c => groupOf(c.name) === group);
  const results = term ? chests.map(chest => ({
    ...chest,
    rewards: chest.rewards.filter(({ items }) => Object.keys(items).some(item =>
      [item, labels[item], aliases[item]].some(label => label?.toLowerCase().includes(term))
    )),
  })).filter(c => c.rewards.length) : options.filter(c => c.name === selected);

  return (
    <section className="loot">
      <div className="loot-toolbar">
        <div className="loot-groups" role="group" aria-label="Источник наград">
          <button type="button" aria-pressed={!term && !boxes} onClick={() => { setQuery(''); setBoxes(false); }}>
            <img src="/sprites/icons/chest.png" width="23" height="23" alt="" />Сундуки
          </button>
          <button type="button" aria-pressed={!term && boxes} onClick={() => { setQuery(''); setBoxes(true); }}>
            {sprite('Gold Love Box', 23)}Коробки
          </button>
        </div>
        <input type="search" aria-label="Найти награду во всех сундуках и коробках" placeholder="Поиск по всем наградам" value={query} onChange={e => setQuery(e.target.value)} />
      </div>
      {!term && boxes && (
        <div className="loot-rarity" role="group" aria-label="Редкость коробки">
          <span>Редкость коробки</span>
          {Object.entries(rarities).map(([id, label]) => (
            <button type="button" key={id} aria-pressed={group === id} onClick={() => {
              const next = box.replace(/^\w+/, id);
              setBox(chests.some(c => c.name === next) ? next : id + ' Love Box');
            }}>{label}</button>
          ))}
        </div>
      )}
      {term ? (
        <p className="loot-status" role="status">
          {results.length ? 'Найдено сундуков и коробок — ' + results.length : 'Ничего не найдено. Попробуйте название из игры.'}
          <button type="button" onClick={() => setQuery('')}>Сбросить поиск</button>
        </p>
      ) : (
        <div className="loot-options" role="group" aria-label="Выберите сундук или коробку">
          {options.map(({ name, key }) => (
            <button type="button" key={name} aria-pressed={selected === name} onClick={() => setSelected(name)}>
              {sprite(key || name, 44)}
              <span>{name.replace(/^\w+ (?=\w+ Box$)/, '')}{key && <small>{key}</small>}</span>
            </button>
          ))}
        </div>
      )}
      {results.map(({ name, key, rewards }) => (
        <article className="loot-panel" key={name}>
          <header>
            {sprite(key || name, 36)}
            <h3>{name}{key && <small> · {key}</small>}</h3>
            <span>Шанс за открытие</span>
          </header>
          <ul>
            {rewards.map(({ items, chance }) => (
              <li key={JSON.stringify(items)}>
                <div>{Object.entries(items).map(([item, amount]) => (
                  <div className="loot-item" key={item}>
                    {sprite(item, 28)}
                    <span>{labels[item] || item}{item === 'Fish Trap' && <small>Только в Cave Dwellers</small>}</span>
                    <b>×{amount.toLocaleString('ru-RU')}</b>
                  </div>
                ))}</div>
                <strong>{percent.format(chance)}</strong>
              </li>
            ))}
          </ul>
        </article>
      ))}
      {!!results.length && <p className="loot-note">За одно открытие выпадает один вариант. Предметы в одной ячейке выдаются вместе. Шансы рассчитаны по весам наград и округлены.</p>}
    </section>
  );
}
