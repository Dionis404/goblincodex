import { type YkLang, useYkLang, yk } from './useYkLang';
import { LangToggle } from './ui';
import CropCards from './CropCards';
import GatherCards from './GatherCards';
import type { FarmWorkSkill, WorkMilestone } from './farm-work';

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
  workMilestones: WorkMilestone[];
  typeLabels: Record<string, { en: string; ru: string | null }>;
}

export default function FarmTables(props: FarmProps) {
  const { resources, cropMutations, cropSpeedSkills, gatherSkills, regenerationSkills, excavationSkills, workshopRecipes, workMilestones, typeLabels } = props;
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
      <CropCards crops={resources.crops} mutations={cropMutations} typeLabels={typeLabels}
        skills={cropSpeedSkills} lang={lang} />
      <GatherCards nodes={resources.resourceNodes} labels={resources.labels} typeLabels={typeLabels}
        skills={gatherSkills} regenerationSkills={regenerationSkills} excavationSkills={excavationSkills}
        workMilestones={workMilestones} lang={lang} />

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
