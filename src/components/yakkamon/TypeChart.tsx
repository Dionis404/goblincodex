import { useState } from 'react';
import { duelTypeMultiplier, type DuelRules } from '../../lib/yakkamon-duel';
import { type YkLang, useYkLang, yk } from './useYkLang';
import { LangToggle, TypeIcon } from './ui';

interface Props {
  types: string[];
  matrix: Record<string, Record<string, number>>;
  rules: Pick<DuelRules, 'superPct' | 'resistPct'>;
  labels: Record<string, { en: string; ru: string | null }>;
}

export default function TypeChart({ types, matrix, rules, labels }: Props) {
  const lang = useYkLang();
  const ru = lang === 'ru';
  const [picked, setPicked] = useState('');
  const [hover, setHover] = useState<{ attack: string; defence: string } | null>(null);

  const label = (id: string) => yk(lang, labels[id]?.ru, labels[id]?.en ?? id);
  const percent = (attack: string, defence: string) => Math.round(100 * duelTypeMultiplier(matrix[attack][defence], rules));
  const toggle = (id: string) => setPicked((current) => current === id ? '' : id);
  const caption = (attack: string, defence: string) =>
    `${label(attack)} → ${label(defence)} · ${percent(attack, defence)}%`;
  const typeName = (id: string) => (
    <>
      <TypeIcon type={id} />
      <span className="yk-headtxt">{label(id)}</span>
    </>
  );
  const selectedGroups = picked ? [
    { title: ru ? 'Силен против' : 'Strong against', values: types.filter((id) => matrix[picked][id] > 1) },
    { title: ru ? 'Сопротивляется' : 'Resists', values: types.filter((id) => matrix[id][picked] < 1) },
    { title: ru ? 'Уязвим к' : 'Weak to', values: types.filter((id) => matrix[id][picked] > 1) },
  ] : [];

  return (
    <div className="yk-types">
      <div className="yk-toolbar">
        <div className="yk-legend">
          <span className="yk-eff yk-eff--up">{rules.superPct}%</span><span>{ru ? 'преимущество' : 'strong'}</span>
          <span className="yk-eff yk-eff--flat">100%</span><span>{ru ? 'нейтрально' : 'neutral'}</span>
          <span className="yk-eff yk-eff--down">{rules.resistPct}%</span><span>{ru ? 'сопротивление' : 'resisted'}</span>
        </div>
        <LangToggle lang={lang} onPick={pickLang} />
      </div>
      <p className="yk-ty-status" role="status">
        {hover ? (
          <span className="yk-type-label">
            <TypeIcon type={hover.attack} />{label(hover.attack)} →
            <TypeIcon type={hover.defence} />{label(hover.defence)} · {percent(hover.attack, hover.defence)}%
          </span>
        ) : picked ? <span className="yk-type-label">{typeName(picked)}</span>
          : (ru ? 'Строка — стихия удара, столбец — стихия цели. Нажмите на стихию для подсветки.'
            : 'Rows show the hit type and columns show the defender. Select a type to highlight it.')}
      </p>
      <div className="yk-tablewrap yk-chartwrap">
        <table className="yk-table yk-typetable">
          <caption className="yk-sr">{ru ? 'Множители урона по стихиям в дуэли' : 'Duel damage multipliers by type'}</caption>
          <thead>
            <tr>
              <th scope="col" className="yk-corner">{ru ? 'Удар ↓ / Цель →' : 'Hit ↓ / Target →'}</th>
              {types.map((id) => (
                <th key={id} scope="col" className={`yk-colhead${picked === id ? ' is-on' : ''}`}>
                  <button type="button" className="yk-headbtn" onClick={() => toggle(id)}
                    aria-label={label(id)} aria-pressed={picked === id} title={label(id)}>{typeName(id)}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {types.map((attack) => (
              <tr key={attack}>
                <th scope="row" className={`yk-rowhead${picked === attack ? ' is-on' : ''}`}>
                  <button type="button" className="yk-headbtn" onClick={() => toggle(attack)} aria-pressed={picked === attack}>{typeName(attack)}</button>
                </th>
                {types.map((defence) => {
                  const value = matrix[attack][defence];
                  const match = value > 1 ? 'up' : value < 1 ? 'down' : 'flat';
                  const selection = picked === attack && picked === defence ? ' is-cross'
                    : picked === attack ? ' is-row' : picked === defence ? ' is-col' : '';
                  return (
                    <td key={defence} className={`yk-cell yk-eff--${match}${selection}`}
                      title={caption(attack, defence)}
                      onMouseEnter={() => setHover({ attack, defence })} onMouseLeave={() => setHover(null)}>
                      {percent(attack, defence)}%
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {picked && (
        <div className="yk-type-matchups">
          {selectedGroups.map(({ title, values }) => (
            <div key={title}>
              <h3>{title}</h3>
              {values.length > 0 ? <ul>{values.map((id) => <li key={id}>{typeName(id)}</li>)}</ul> : <p>—</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function pickLang(lang: YkLang) {
  window.localStorage.setItem('gc-yk-lang', lang);
  window.dispatchEvent(new CustomEvent('gc:yk-lang-change', { detail: lang }));
}
