import { type YkLang, useYkLang, yk } from './useYkLang';
import { LangToggle } from './ui';
import CropCards from './CropCards';
import GatherCards from './GatherCards';
import type { FarmWorkSkill } from './farm-work';
import type { FarmerRarityLabels } from './FarmerGrowthFields';

export interface Crop {
  resource: string;
  noun: string;
  name: string;
  nameRu?: string | null;
  cycleMs: number;
  budget: Record<string, number>;
  yield: number;
  base?: string;
}

export interface ResourceNode {
  name: string;
  resource: string;
  regenMs: number | null;
  regrowAmount: number;
  regen?: { label: string };
  staminaCost: number;
  yield: number;
  tickMs: number;
  requiresType?: string;
  bottomless?: boolean;
  walkingTo?: string;
  drawsIn?: string;
}

export interface WorkshopRecipe {
  resource: string;
  amount: number;
  inputs: Record<string, number>;
  coins: number;
}

export interface FarmProps {
  resources: {
    crops: Record<string, Crop>;
    resourceNodes: Record<string, ResourceNode>;
    labels: Record<string, { en: string; ru: string | null }>;
  };
  cropMutations: Record<string, Record<string, string>>;
  cropSpeedSkills: FarmWorkSkill[];
  gatherSkills: FarmWorkSkill[];
  regenerationSkills: FarmWorkSkill[];
  excavationSkills: FarmWorkSkill[];
  workshopRecipes: WorkshopRecipe[];
  rarityLabels: FarmerRarityLabels;
  typeLabels: Record<string, { en: string; ru: string | null }>;
}

export default function FarmTables(props: FarmProps) {
  const { resources, cropMutations, cropSpeedSkills, gatherSkills, regenerationSkills, excavationSkills, workshopRecipes, rarityLabels, typeLabels } = props;
  const lang = useYkLang();

  const resLabel = (r: string) => yk(lang, resources.labels[r]?.ru, resources.labels[r]?.en ?? r);
  return (
    <div className="yk-farm">
      <nav className="yk-farm-nav" aria-label={lang === 'ru' ? 'Категории фермы' : 'Farm categories'}>
        {([
          ['crops', 'Культуры', 'Crops'],
          ['wood-and-berries', 'Добыча ресурсов', 'Gathering resources'],
          ['workshop-resources', 'Ресурсы мастерской', 'Workshop resources'],
        ] as const).map(([id, russian, english]) => (
          <a key={id} href={`#${id}`}>{yk(lang, russian, english)}</a>
        ))}
        <a href="/yakkamon/avtogotovka-i-goryachie-istochniki">
          {yk(lang, 'Автоготовка и источники', 'Auto-cooking and hot springs')}
        </a>
        <LangToggle lang={lang} onPick={pickLang} />
      </nav>
      <p className="yk-muted-p">
        {yk(lang,
          'Если для работы не хватает выносливости, фермер продолжает её на 25% обычной скорости. Сбор ягод выносливость не расходует.',
          'A farmer with too little stamina keeps working at 25% of its normal speed. Gathering berries costs no stamina.')}
      </p>
      <details className="yk-stat-compare" id="work-speed">
        <summary>{yk(lang, 'Как считается скорость работы', 'How work speed is calculated')}</summary>
        <p>{yk(lang,
          'Базовая скорость — 100%. На 1-м уровне прибавка за уровни равна нулю. Каждый следующий уровень добавляет столько же процентных пунктов, сколько указано в карточке фермера. Эта прибавка зависит от ранга, редкости вида и расцветки.',
          'Base speed is 100%. At level 1 there is no level bonus. Each later level adds the same number of percentage points shown in the farmer card. That amount depends on rank, species rarity and colour variant.')}</p>
        <p>{yk(lang,
          'Процентные бонусы подходящих навыков и аур сначала складываются. Множители уровня, навыков и сытости затем перемножаются. Сытость добавляет 5% за каждый заряд к своему множителю. Эффекты вида ×2 и бонусы от зелий применяются отдельно, если действуют на эту работу.',
          'Add the applicable percentage bonuses from skills and auras first. Then multiply the factors for levels, skills and Well Fed. Each Well Fed stack adds 5% to its factor. Effects such as ×2 and potion buffs apply separately when relevant.')}</p>
        <p>{yk(lang,
          'Пример. +18% за уровни, +20% от навыка и один заряд сытости дают 1,18 × 1,20 × 1,05 = 1,4868, то есть 148,68% скорости. Базовый рабочий шаг в 20 секунд займёт около 13,45 секунды: 20 ÷ 1,4868.',
          'For example, +18% from levels, +20% from a skill and one Well Fed stack give 1.18 × 1.20 × 1.05 = 1.4868, or 148.68% speed. A 20-second work step takes about 13.45 seconds because 20 is divided by 1.4868.')}</p>
      </details>
      <CropCards crops={resources.crops} mutations={cropMutations} typeLabels={typeLabels}
        skills={cropSpeedSkills} lang={lang} />
      <GatherCards nodes={resources.resourceNodes} labels={resources.labels} typeLabels={typeLabels}
        skills={gatherSkills} regenerationSkills={regenerationSkills} excavationSkills={excavationSkills}
        rarityLabels={rarityLabels} lang={lang} />

      <section id="workshop-resources" className="yk-production-section" aria-labelledby="yk-workshop-heading">
        <h2 id="yk-workshop-heading" className="yk-h3">{lang === 'ru' ? 'Ресурсы мастерской' : 'Workshop resources'}</h2>
        <p className="yk-muted-p">{lang === 'ru' ? 'Мастерская изготавливает эти материалы мгновенно.' : 'The workshop crafts these materials instantly.'}</p>
        <div className="yk-production-grid">
          {workshopRecipes.map(({ resource, amount, inputs, coins }) => (
            <article key={resource} className="yk-production-card yk-workshop-resource">
              <header>
                <span className="yk-production-art">
                  <img src={`/sprites/yakkamon/resources/${resource}.webp`} alt="" width={40} height={40} decoding="async" />
                </span>
                <div>
                  <h3>{resLabel(resource)}</h3>
                  <span>{lang === 'ru' ? 'Выход' : 'Output'} ×{amount}</span>
                </div>
              </header>
              <h4 className="yk-workshop-heading">{lang === 'ru' ? 'Ингредиенты' : 'Ingredients'}</h4>
              <ul className="yk-workshop-inputs">
                {Object.entries(inputs).map(([input, quantity]) => (
                  <li key={input}>
                    <img src={`/sprites/yakkamon/resources/${input}.webp`} alt="" width={18} height={18} decoding="async" />
                    {resLabel(input)} ×{quantity}
                  </li>
                ))}
              </ul>
              <dl className="yk-production-time">
                <div><dt>{lang === 'ru' ? 'Монеты' : 'Coins'}</dt><dd>{coins}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      </section>

    </div>
  );
}

// Shared with the other islands: the toggle writes localStorage and broadcasts,
// so every independently-hydrated island on the page follows the same choice.
function pickLang(l: YkLang) {
  window.localStorage.setItem('gc-yk-lang', l);
  window.dispatchEvent(new CustomEvent('gc:yk-lang-change', { detail: l }));
}
