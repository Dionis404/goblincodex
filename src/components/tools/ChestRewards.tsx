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
  const rarity = box.split(' ')[0];
  const boxType = box.slice(rarity.length + 1);
  const byType = new Map<string, typeof chests>();
  for (const entry of chests) {
    if (!entry.name.endsWith(' Box')) continue;
    const type = entry.name.slice(entry.name.indexOf(' ') + 1);
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type)!.push(entry);
  }
  const options = boxes
    ? Array.from(byType.values(), variants => variants.find(v => v.name.startsWith(rarity + ' ')) ?? variants[0])
    : chests.filter(c => !c.name.endsWith(' Box'));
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
      {!term && boxes && (
        <div className="loot-rarity" role="group" aria-label="Редкость коробки">
          <span>Редкость</span>
          {byType.get(boxType)?.map(({ name }) => (
            <button type="button" key={name} aria-pressed={box === name} onClick={() => setBox(name)}>
              {rarities[name.split(' ')[0] as keyof typeof rarities]}
            </button>
          ))}
        </div>
      )}
      {results.map(({ name, key, rewards }) => (
        <article className="loot-panel" key={name}>
          <header>
            {sprite(key || name, 36)}
            <h3>{name}{key && <small> · {key}</small>}</h3>
          </header>
          <table aria-label={name}>
            <thead><tr><th>Награда</th><th>Количество</th><th aria-sort="descending">Шанс ↓</th></tr></thead>
            {rewards.map(({ items, chance }) => {
              const bundle = Object.entries(items);
              return (
                <tbody key={JSON.stringify(items)}>
                  {bundle.map(([item, amount], index) => (
                    <tr key={item}>
                      <td><div className="loot-item">
                        {sprite(item, 24)}
                        <span>{labels[item] || item}{item === 'Fish Trap' && <small>Только в Cave Dwellers</small>}</span>
                      </div></td>
                      <td>{amount.toLocaleString('ru-RU')}</td>
                      {index === 0 && <td rowSpan={bundle.length}><strong>{percent.format(chance)}</strong></td>}
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        </article>
      ))}
      {!!results.length && <p className="loot-note">За одно открытие выпадает один вариант. Предметы с общей ячейкой шанса выдаются вместе. Шансы рассчитаны по весам наград и округлены.</p>}
    </section>
  );
}
