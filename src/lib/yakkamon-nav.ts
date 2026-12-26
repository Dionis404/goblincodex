// Section registry for the Yakkamon справочник.
//
// One place defines the nav, so the section root, the sidebar and each page's
// breadcrumb stay in sync. Add a page by adding an entry here plus the matching
// src/pages/yakkamon/<slug>.astro file.
//
// Icons are stored by name (not as components) so this module stays plain data
// and can be imported from .astro files without pulling JSX through them;
// the page renders <YkIcon name={s.icon} /> itself.

import type { YkIconName } from '../components/yakkamon/icons';

export interface YkSection {
  slug: string;
  title: string;
  /** Short line used under the title on the section cards. */
  blurb: string;
  icon: YkIconName;
}

export const SECTIONS: YkSection[] = [
  { slug: 'navyki', title: 'Навыки', blurb: '375 навыков: боевые и рабочие, с механикой и пулами', icon: 'skills' },
  { slug: 'stikhii', title: 'Стихии и бой', blurb: 'Матрица эффективности 13×13, автоатаки, параметры боя', icon: 'types' },
  { slug: 'komanda', title: 'Отряд', blurb: 'Состав команды и покрытие стихий', icon: 'battle' },
  { slug: 'ideal', title: 'Идеальная особь', blurb: 'Сравнение характеристик и допустимых наборов навыков', icon: 'star' },
  { slug: 'zaly', title: 'Залы и башни', blurb: 'Противники, этажи и награды, связанные встречи', icon: 'battle' },
  { slug: 'ohota', title: 'Охота', blurb: 'Спавны по зонам, сафари, приманки и приручение', icon: 'hunting' },
  { slug: 'sobytiya', title: 'События', blurb: 'Особые появления, рейды и архив результатов', icon: 'clock' },
  { slug: 'proizvodstvo', title: 'План фермы', blurb: 'Рецепты, хранилища и расчёт запасов', icon: 'farm' },
  { slug: 'ferma', title: 'Ферма', blurb: 'Ресурсы, культуры, корм, крафт и кормушки', icon: 'farm' },
  { slug: 'prokachka', title: 'Прокачка', blurb: 'Уровни бойцов и фермеров, стоимость прокачки и добыча амулетов', icon: 'star' },
  { slug: 'progressiya', title: 'Прогрессия', blurb: 'Уровень игрока и расширения фермы', icon: 'progress' },
  { slug: 'rynok', title: 'Оценка покупки', blurb: 'Сравнить две особи и цену предложения', icon: 'coin' },
  { slug: 'kontrakty', title: 'Контракты', blurb: '219 заказов: что просят и сколько платят', icon: 'contracts' },
];

export const sectionBySlug = (slug: string) => SECTIONS.find((s) => s.slug === slug) ?? null;
