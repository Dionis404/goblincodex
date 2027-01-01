import 'dotenv/config';
import pg from 'pg';
import { chapterFish } from './item-origins';

const { Pool } = pg;

let pool: InstanceType<typeof Pool> | null = null;

function getPool(): InstanceType<typeof Pool> {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    // Explicit cap (matches the pg driver default) so the limit is visible
    // here rather than implicit — this is the whole site's concurrency
    // budget against Postgres, shared across every page/route.
    pool = new Pool({
      connectionString: url,
      max: 10,
      // По умолчанию pg ждёт соединения бесконечно — при недоступной БД
      // (пакеты дропаются) SSR-страницы просто висели бы.
      connectionTimeoutMillis: 5000,
      statement_timeout: 15000,
    });
    // Ошибка простаивающего клиента (рестарт Postgres, обрыв сети)
    // эмитится на пуле; без обработчика это uncaught 'error' и падение
    // всего Node-процесса. Сам пул выбросит битый клиент и создаст новый.
    pool.on('error', (err) => {
      console.error('[db] idle client error:', err);
    });
  }
  return pool;
}

interface SflBuff {
  id: number;
  labelType: 'info' | 'success' | 'vibrant' | 'danger';
  shortDescription: string;
  shortDescriptionRu: string;
  boostType: string | null;
  isDebuff: boolean;
  numericValue: number | null;
  valueType: string | null;
  affectedStat: string | null;
}

interface SflItem {
  name: string;
  type: 'collectible' | 'wearable' | 'fish';
  category: string | null;
  sprite: string | null;
  tags: string[];
  boosts: SflBuff[];
}

export async function getCatalogItems(): Promise<SflItem[]> {
  const pool = getPool();
  const { rows } = await pool.query<{
    name: string;
    type: string;
    category: string | null;
    sprite: string | null;
    tags: string[] | null;
    boosts: SflBuff[];
  }>(`
    SELECT
      i.id AS name,
      i.type,
      i.category,
      i.sprite,
      i.tags,
      COALESCE(
        json_agg(
          json_build_object(
            'id',                 b.id,
            'labelType',          b.label_type,
            'shortDescription',   b.short_description,
            'shortDescriptionRu', COALESCE(b.short_description_ru, b.short_description),
            'boostType',          b.boost_type,
            'isDebuff',           b.is_debuff,
            'numericValue',       b.numeric_value,
            'valueType',          b.value_type,
            'affectedStat',       b.affected_stat
          ) ORDER BY b.id
        ) FILTER (WHERE b.id IS NOT NULL AND b.is_active),
        '[]'
      ) AS boosts
    FROM sfl_items i
    LEFT JOIN sfl_buffs b ON b.item_id = i.id AND b.item_type = i.type
    WHERE (i.type IN ('collectible', 'wearable') OR (
      i.type = 'fish' AND i.id = ANY($1::text[]) AND NOT EXISTS (
        SELECT 1 FROM sfl_items c WHERE c.id = i.id AND c.type = 'collectible' AND c.is_active
      )
    ))
      AND i.is_active = TRUE
    GROUP BY i.id, i.type, i.category, i.sprite, i.tags
    ORDER BY i.type, i.id
  `, [chapterFish]);

  return rows.map(r => ({
    name: r.name,
    type: r.type as SflItem['type'],
    category: r.category,
    sprite: r.sprite,
    tags: r.tags ?? [],
    boosts: r.boosts ?? [],
  }));
}

/**
 * Достаёт из short_description строки вида "10% chance...", "1/10 chance..."
 * или "+20% Chance of..." числовой % шанса (0-100). Возвращает null, если
 * в тексте нет распознаваемой формулировки шанса.
 */
function parseChancePercent(text: string): number | null {
  const fraction = text.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*chance/i);
  if (fraction) {
    return (100 * Number(fraction[1])) / Number(fraction[2]);
  }
  const percentBeforeChance = text.match(/(\d+(?:\.\d+)?)\s*%\s*chance/i);
  if (percentBeforeChance) return Number(percentBeforeChance[1]);

  const percentNearChance = text.match(/chance[^%\d]{0,20}(\d+(?:\.\d+)?)\s*%/i);
  if (percentNearChance) return Number(percentNearChance[1]);

  return null;
}

/**
 * Вытаскивает % шанса срабатывания для набора имён criticalHitName
 * (скиллы/предметы/постройки) из sfl_buffs — той же БД, что наполняется
 * скриптом sfl:populate из исходников игры. Так процент не рассинхронизируется
 * с реальными значениями при апдейтах игры вместо ручных констант в коде.
 */
export async function getPrngChances(names: string[]): Promise<Record<string, number>> {
  if (names.length === 0) return {};
  const pool = getPool();
  const { rows } = await pool.query<{ id: string; short_description: string }>(
    `SELECT i.id, b.short_description
     FROM sfl_buffs b
     JOIN sfl_items i ON i.id = b.item_id AND i.type = b.item_type
     WHERE i.id = ANY($1) AND b.is_active AND b.short_description ILIKE '%chance%'`,
    [names]
  );

  const result: Record<string, number> = {};
  for (const row of rows) {
    const percent = parseChancePercent(row.short_description);
    if (percent !== null) result[row.id] = percent;
  }
  return result;
}

export interface TelegramPost {
  id: number;
  date: Date;
  text: string;
  imageUrl: string | null;
}

export async function saveTelegramPost(post: TelegramPost): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO telegram_posts (id, message_date, text, image_url)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE SET
       message_date = EXCLUDED.message_date,
       text         = EXCLUDED.text,
       image_url    = EXCLUDED.image_url`,
    [post.id, post.date, post.text, post.imageUrl]
  );
}

export async function getTelegramPosts(limit: number): Promise<TelegramPost[]> {
  const pool = getPool();
  const { rows } = await pool.query<{
    id: string;
    message_date: Date;
    text: string;
    image_url: string | null;
  }>(
    `SELECT id, message_date, text, image_url
     FROM telegram_posts
     ORDER BY message_date DESC
     LIMIT $1`,
    [limit]
  );

  return rows.map(r => ({
    id: Number(r.id),
    date: r.message_date,
    text: r.text,
    imageUrl: r.image_url,
  }));
}

/** Один пост по id — для /api/telegram-posts/[id].json (модалка на /news). */
export async function getTelegramPostById(id: number): Promise<TelegramPost | null> {
  const pool = getPool();
  const { rows } = await pool.query<{
    id: string;
    message_date: Date;
    text: string;
    image_url: string | null;
  }>(
    `SELECT id, message_date, text, image_url
     FROM telegram_posts
     WHERE id = $1`,
    [id]
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: Number(r.id),
    date: r.message_date,
    text: r.text,
    imageUrl: r.image_url,
  };
}

export async function saveTelegramSubscriberCount(channel: string, memberCount: number): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO telegram_stats (channel, subscribers, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (channel) DO UPDATE SET
       subscribers = EXCLUDED.subscribers,
       updated_at  = now()`,
    [channel, memberCount]
  );
}

export async function getTelegramSubscriberCount(channel: string): Promise<number | null> {
  const pool = getPool();
  const { rows } = await pool.query<{ subscribers: number }>(
    `SELECT subscribers FROM telegram_stats WHERE channel = $1`,
    [channel]
  );
  return rows[0]?.subscribers ?? null;
}

// ─── Buds ───────────────────────────────────────────────────────────────────

export interface BudTrait {
  name: string;
  traitGroup: 'type' | 'stem' | 'aura';
  sprite: string | null;
  descriptionEn: string | null;
  descriptionRu: string | null;
  labelType: string | null;
  boostType: string | null;
  isDebuff: boolean;
}

export async function getBudTraits(): Promise<BudTrait[]> {
  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT id AS name, trait_group, sprite, description_en, description_ru, label_type, boost_type, is_debuff
    FROM sfl_buds
    WHERE is_active = TRUE
    ORDER BY trait_group, id
  `);
  return rows.map(r => ({
    name: r.name,
    traitGroup: r.trait_group,
    sprite: r.sprite,
    descriptionEn: r.description_en,
    descriptionRu: r.description_ru,
    labelType: r.label_type,
    boostType: r.boost_type,
    isDebuff: r.is_debuff,
  }));
}

export interface BudInstance {
  budId: number;
  type: string;
  colour: string;
  stem: string;
  aura: string;
  ears: string;
  imageUrl: string;
}

export async function getBudInstance(budId: number): Promise<BudInstance | null> {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT bud_id, type, colour, stem, aura, ears, image_url
     FROM sfl_bud_instances
     WHERE bud_id = $1 AND is_active = TRUE`,
    [budId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    budId: r.bud_id,
    type: r.type,
    colour: r.colour,
    stem: r.stem,
    aura: r.aura,
    ears: r.ears,
    imageUrl: r.image_url,
  };
}

export async function getBudInstances(): Promise<BudInstance[]> {
  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT bud_id, type, colour, stem, aura, ears, image_url
    FROM sfl_bud_instances
    WHERE is_active = TRUE
    ORDER BY bud_id
  `);
  return rows.map(r => ({
    budId: r.bud_id,
    type: r.type,
    colour: r.colour,
    stem: r.stem,
    aura: r.aura,
    ears: r.ears,
    imageUrl: r.image_url,
  }));
}

/** Батч-версия для страницы истории цен: картинки конкретных Bud'ов по id. */
export async function getBudInstancesByIds(ids: number[]): Promise<BudInstance[]> {
  if (ids.length === 0) return [];
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT bud_id, type, colour, stem, aura, ears, image_url
     FROM sfl_bud_instances
     WHERE bud_id = ANY($1) AND is_active = TRUE
     ORDER BY bud_id`,
    [ids],
  );
  return rows.map(r => ({
    budId: r.bud_id,
    type: r.type,
    colour: r.colour,
    stem: r.stem,
    aura: r.aura,
    ears: r.ears,
    imageUrl: r.image_url,
  }));
}

export interface BudFilterOptions {
  types: string[];
  colours: string[];
  stems: string[];
  auras: string[];
  ears: string[];
}

/**
 * Distinct trait values actually present across the 5000 minted Buds — not
 * every trait value has a buff (e.g. several stems and "No Aura"/"No Ears"
 * carry none), so this can't be derived from sfl_buds alone; it must reflect
 * what's really in sfl_bud_instances so filter dropdowns cover every Bud.
 */
export async function getBudFilterOptions(): Promise<BudFilterOptions> {
  const pool = getPool();
  const [types, colours, stems, auras, ears] = await Promise.all(
    (['type', 'colour', 'stem', 'aura', 'ears'] as const).map(col =>
      pool.query(`SELECT DISTINCT ${col} AS v FROM sfl_bud_instances WHERE is_active = TRUE ORDER BY ${col}`),
    ),
  );
  return {
    types: types.rows.map(r => r.v),
    colours: colours.rows.map(r => r.v),
    stems: stems.rows.map(r => r.v),
    auras: auras.rows.map(r => r.v),
    ears: ears.rows.map(r => r.v),
  };
}

export interface BudFilter {
  budId?: number;
  type?: string;
  colour?: string;
  stem?: string;
  aura?: string;
  ears?: string;
}

const BUD_FILTER_COLUMNS: Record<Exclude<keyof BudFilter, 'budId'>, string> = {
  type: 'type',
  colour: 'colour',
  stem: 'stem',
  aura: 'aura',
  ears: 'ears',
};

export async function searchBudInstances(
  filter: BudFilter,
  limit: number,
  offset: number,
): Promise<{ rows: BudInstance[]; total: number }> {
  const pool = getPool();
  const conditions = ['is_active = TRUE'];
  const params: unknown[] = [];

  if (filter.budId) {
    params.push(filter.budId);
    conditions.push(`bud_id = $${params.length}`);
  }

  for (const [key, column] of Object.entries(BUD_FILTER_COLUMNS) as [Exclude<keyof BudFilter, 'budId'>, string][]) {
    const value = filter[key];
    if (value) {
      params.push(value);
      conditions.push(`${column} = $${params.length}`);
    }
  }

  const where = conditions.join(' AND ');

  const countResult = await pool.query(`SELECT count(*) FROM sfl_bud_instances WHERE ${where}`, params);
  const total = Number(countResult.rows[0].count);

  const rowsParams = [...params, limit, offset];
  const { rows } = await pool.query(
    `SELECT bud_id, type, colour, stem, aura, ears, image_url
     FROM sfl_bud_instances
     WHERE ${where}
     ORDER BY bud_id
     LIMIT $${rowsParams.length - 1} OFFSET $${rowsParams.length}`,
    rowsParams,
  );

  return {
    total,
    rows: rows.map(r => ({
      budId: r.bud_id,
      type: r.type,
      colour: r.colour,
      stem: r.stem,
      aura: r.aura,
      ears: r.ears,
      imageUrl: r.image_url,
    })),
  };
}

// ─── NFT pets ───────────────────────────────────────────────────────────────

export interface PetNftBreed {
  name: string;
  sprite: string | null;
  /** CDN image of one minted example of this breed — "sprite" (blank-{breed}.webp) is just an empty card background, not breed art. */
  sampleImageUrl: string | null;
  descriptionEn: string | null;
  descriptionRu: string | null;
}

export async function getPetNftBreeds(): Promise<PetNftBreed[]> {
  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT
      b.id AS name,
      b.sprite,
      b.description_en,
      b.description_ru,
      (
        SELECT i.image_url FROM sfl_pet_nft_instances i
        WHERE i.type = b.id AND i.is_active = TRUE
        ORDER BY i.pet_id
        LIMIT 1
      ) AS sample_image_url
    FROM sfl_pets_nft b
    WHERE b.is_active = TRUE
    ORDER BY b.id
  `);
  return rows.map(r => ({
    name: r.name,
    sprite: r.sprite,
    sampleImageUrl: r.sample_image_url,
    descriptionEn: r.description_en,
    descriptionRu: r.description_ru,
  }));
}

export interface PetNftTrait {
  name: string;
  traitGroup: 'aura' | 'bib';
  sprite: string | null;
  descriptionEn: string | null;
  descriptionRu: string | null;
  labelType: string | null;
  boostType: string | null;
  isDebuff: boolean;
}

export async function getPetNftTraits(): Promise<PetNftTrait[]> {
  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT id AS name, trait_group, sprite, description_en, description_ru, label_type, boost_type, is_debuff
    FROM sfl_pets_nft_traits
    WHERE is_active = TRUE
    ORDER BY trait_group, id
  `);
  return rows.map(r => ({
    name: r.name,
    traitGroup: r.trait_group,
    sprite: r.sprite,
    descriptionEn: r.description_en,
    descriptionRu: r.description_ru,
    labelType: r.label_type,
    boostType: r.boost_type,
    isDebuff: r.is_debuff,
  }));
}

export interface PetNftInstance {
  petId: number;
  type: string;
  fur: string;
  accessory: string;
  bib: string;
  aura: string;
  imageUrl: string;
}

export async function getPetNftInstance(petId: number): Promise<PetNftInstance | null> {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT pet_id, type, fur, accessory, bib, aura, image_url
     FROM sfl_pet_nft_instances
     WHERE pet_id = $1 AND is_active = TRUE`,
    [petId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    petId: r.pet_id,
    type: r.type,
    fur: r.fur,
    accessory: r.accessory,
    bib: r.bib,
    aura: r.aura,
    imageUrl: r.image_url,
  };
}

export async function getPetNftInstances(): Promise<PetNftInstance[]> {
  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT pet_id, type, fur, accessory, bib, aura, image_url
    FROM sfl_pet_nft_instances
    WHERE is_active = TRUE
    ORDER BY pet_id
  `);
  return rows.map(r => ({
    petId: r.pet_id,
    type: r.type,
    fur: r.fur,
    accessory: r.accessory,
    bib: r.bib,
    aura: r.aura,
    imageUrl: r.image_url,
  }));
}

/** Батч-версия для страницы истории цен: картинки конкретных питомцев по id. */
export async function getPetNftInstancesByIds(ids: number[]): Promise<PetNftInstance[]> {
  if (ids.length === 0) return [];
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT pet_id, type, fur, accessory, bib, aura, image_url
     FROM sfl_pet_nft_instances
     WHERE pet_id = ANY($1) AND is_active = TRUE
     ORDER BY pet_id`,
    [ids],
  );
  return rows.map(r => ({
    petId: r.pet_id,
    type: r.type,
    fur: r.fur,
    accessory: r.accessory,
    bib: r.bib,
    aura: r.aura,
    imageUrl: r.image_url,
  }));
}

export interface PetNftFilterOptions {
  types: string[];
  furs: string[];
  accessories: string[];
  bibs: string[];
  auras: string[];
}

/** Distinct trait values actually present across minted Pet NFTs (same rationale as getBudFilterOptions). */
export async function getPetNftFilterOptions(): Promise<PetNftFilterOptions> {
  const pool = getPool();
  const [types, furs, accessories, bibs, auras] = await Promise.all(
    (['type', 'fur', 'accessory', 'bib', 'aura'] as const).map(col =>
      pool.query(`SELECT DISTINCT ${col} AS v FROM sfl_pet_nft_instances WHERE is_active = TRUE ORDER BY ${col}`),
    ),
  );
  return {
    types: types.rows.map(r => r.v),
    furs: furs.rows.map(r => r.v),
    accessories: accessories.rows.map(r => r.v),
    bibs: bibs.rows.map(r => r.v),
    auras: auras.rows.map(r => r.v),
  };
}

export interface PetNftFilter {
  petId?: number;
  type?: string;
  fur?: string;
  accessory?: string;
  bib?: string;
  aura?: string;
}

const PET_NFT_FILTER_COLUMNS: Record<Exclude<keyof PetNftFilter, 'petId'>, string> = {
  type: 'type',
  fur: 'fur',
  accessory: 'accessory',
  bib: 'bib',
  aura: 'aura',
};

export async function searchPetNftInstances(
  filter: PetNftFilter,
  limit: number,
  offset: number,
): Promise<{ rows: PetNftInstance[]; total: number }> {
  const pool = getPool();
  const conditions = ['is_active = TRUE'];
  const params: unknown[] = [];

  if (filter.petId) {
    params.push(filter.petId);
    conditions.push(`pet_id = $${params.length}`);
  }

  for (const [key, column] of Object.entries(PET_NFT_FILTER_COLUMNS) as [Exclude<keyof PetNftFilter, 'petId'>, string][]) {
    const value = filter[key];
    if (value) {
      params.push(value);
      conditions.push(`${column} = $${params.length}`);
    }
  }

  const where = conditions.join(' AND ');

  const countResult = await pool.query(`SELECT count(*) FROM sfl_pet_nft_instances WHERE ${where}`, params);
  const total = Number(countResult.rows[0].count);

  const rowsParams = [...params, limit, offset];
  const { rows } = await pool.query(
    `SELECT pet_id, type, fur, accessory, bib, aura, image_url
     FROM sfl_pet_nft_instances
     WHERE ${where}
     ORDER BY pet_id
     LIMIT $${rowsParams.length - 1} OFFSET $${rowsParams.length}`,
    rowsParams,
  );

  return {
    total,
    rows: rows.map(r => ({
      petId: r.pet_id,
      type: r.type,
      fur: r.fur,
      accessory: r.accessory,
      bib: r.bib,
      aura: r.aura,
      imageUrl: r.image_url,
    })),
  };
}

// ─── Common (non-NFT) pets ──────────────────────────────────────────────────

export interface PetCommon {
  name: string;
  breed: string;
  sprite: string | null;
  descriptionEn: string | null;
  descriptionRu: string | null;
}

export async function getPetsCommon(): Promise<PetCommon[]> {
  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT id AS name, breed, sprite, description_en, description_ru
    FROM sfl_pets_common
    WHERE is_active = TRUE
    ORDER BY breed, id
  `);
  return rows.map(r => ({
    name: r.name,
    breed: r.breed,
    sprite: r.sprite,
    descriptionEn: r.description_en,
    descriptionRu: r.description_ru,
  }));
}

// ─── Shared pet mechanics (span NFT + common pets) ─────────────────────────

export interface PetResource {
  resourceName: string;
  energyYield: number | null;
}

export interface PetFetch {
  petType: string;
  isNft: boolean;
  resourceName: string;
  unlockLevel: number;
}

export async function getPetResources(): Promise<PetResource[]> {
  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT resource_name, energy_yield
    FROM sfl_pet_resources
    WHERE is_active = TRUE
    ORDER BY resource_name
  `);
  return rows.map(r => ({ resourceName: r.resource_name, energyYield: r.energy_yield }));
}

export async function getPetFetches(): Promise<PetFetch[]> {
  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT pet_type, is_nft, resource_name, unlock_level
    FROM sfl_pet_fetches
    WHERE is_active = TRUE
    ORDER BY is_nft, pet_type, unlock_level
  `);
  return rows.map(r => ({
    petType: r.pet_type,
    isNft: r.is_nft,
    resourceName: r.resource_name,
    unlockLevel: r.unlock_level,
  }));
}

// ─── Semantic search (guides + mechanics embeddings via routerai.ru) ──────
// Schema lives in scripts/migrate-add-search-embeddings.sql (requires the
// pgvector extension on the server — not auto-created here since CREATE
// EXTENSION needs superuser and the .so may not be installed on every host).

export interface SearchResult {
  collection: 'guides' | 'mechanics' | 'reference' | 'news' | 'yakkamon';
  entryId: string;
  title: string;
  distance: number;
}

export async function upsertSearchEmbedding(
  collection: 'guides' | 'mechanics' | 'reference' | 'news' | 'yakkamon',
  entryId: string,
  title: string,
  embedding: number[],
): Promise<void> {
  const pool = getPool();
  const vectorLiteral = `[${embedding.join(',')}]`;
  await pool.query(
    `
    INSERT INTO search_embeddings (collection, entry_id, title, embedding, updated_at)
    VALUES ($1, $2, $3, $4, now())
    ON CONFLICT (collection, entry_id)
    DO UPDATE SET title = EXCLUDED.title, embedding = EXCLUDED.embedding, updated_at = now()
    `,
    [collection, entryId, title, vectorLiteral],
  );
}

export async function searchByEmbedding(embedding: number[], limit = 8): Promise<SearchResult[]> {
  const pool = getPool();
  const vectorLiteral = `[${embedding.join(',')}]`;
  const { rows } = await pool.query(
    `
    SELECT collection, entry_id, title, embedding <=> $1 AS distance
    FROM search_embeddings
    ORDER BY embedding <=> $1
    LIMIT $2
    `,
    [vectorLiteral, limit],
  );
  return rows.map(r => ({
    collection: r.collection,
    entryId: r.entry_id,
    title: r.title,
    distance: Number(r.distance),
  }));
}

export async function recordSearchFeedback(
  query: string,
  collection: string,
  entryId: string,
  rating: 1 | -1,
): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO search_feedback (query, collection, entry_id, rating) VALUES ($1, $2, $3, $4)`,
    [query, collection, entryId, rating],
  );
}

/** Collector stores a change log rather than equally spaced price snapshots.
 * Carry forward each state only until its next observed change. Return median
 * weighted by observed time; gaps in successful polls contribute no weight. */
export async function getFarmPriceHistoryRows(keys: string[]) {
  if (!keys.length) return [];
  const { rows } = await getPool().query<{
    item_key: string; kind: 'sale' | 'floor'; price: number;
    seconds: number; samples: number; trade_days: number; end_at: Date;
  }>(`
    WITH clock AS (
      SELECT max(captured_at) AS end_at FROM flower_price_history
    ), bounds AS (
      SELECT end_at, end_at - interval '7 days' AS start_at
      FROM clock WHERE end_at >= now()-interval '24 hours' AND end_at <= now()+interval '5 minutes'
    ), heartbeat_intervals AS (
      SELECT h.captured_at,
        lead(h.captured_at) OVER(ORDER BY h.captured_at) AS next_at,
        b.start_at,b.end_at
      FROM flower_price_history h CROSS JOIN bounds b
      WHERE h.captured_at>=b.start_at-interval '15 minutes' AND h.captured_at<=b.end_at
    ), heartbeat_windows AS (
      SELECT greatest(captured_at,start_at) AS lo,
        least(coalesce(next_at,end_at),captured_at+interval '15 minutes',end_at) AS hi
      FROM heartbeat_intervals
    ), heartbeat_breaks AS (
      SELECT *, CASE WHEN lo>lag(hi) OVER(ORDER BY lo) THEN 1 ELSE 0 END AS gap
      FROM heartbeat_windows WHERE hi>lo
    ), heartbeat_ranges AS (
      SELECT min(lo) AS lo,max(hi) AS hi
      FROM (SELECT *,sum(gap) OVER(ORDER BY lo ROWS UNBOUNDED PRECEDING) AS grp FROM heartbeat_breaks) g
      GROUP BY grp
    ), requested AS (
      SELECT DISTINCT unnest($1::text[]) AS item_key
    ), anchor AS (
      SELECT p.item_key,p.captured_at,p.snapshot_date,p.floor,p.latest_sale,p.listing_count,p.trades,b.start_at,b.end_at
      FROM requested r CROSS JOIN bounds b
      CROSS JOIN LATERAL (
        SELECT item_key,captured_at,snapshot_date,floor,latest_sale,listing_count,trades
        FROM sfl_resource_prices WHERE item_key=r.item_key AND captured_at<b.start_at
        ORDER BY captured_at DESC LIMIT 1
      ) p
    ), changes AS (
      SELECT p.item_key,p.captured_at,p.snapshot_date,p.floor,p.latest_sale,p.listing_count,p.trades,b.start_at,b.end_at
      FROM requested r JOIN sfl_resource_prices p ON p.item_key=r.item_key CROSS JOIN bounds b
      WHERE p.captured_at>=b.start_at AND p.captured_at<=b.end_at
    ), points AS (
      SELECT * FROM anchor UNION ALL SELECT * FROM changes
    ), intervals AS (
      SELECT *, lag(trades) OVER(PARTITION BY item_key ORDER BY captured_at) AS prev_trades,
        greatest(captured_at,start_at) AS lo,
        least(coalesce(lead(captured_at) OVER(PARTITION BY item_key ORDER BY captured_at),end_at),end_at) AS hi
      FROM points
    ), segments AS (
      SELECT i.*, h.seconds FROM intervals i
      CROSS JOIN LATERAL (
        SELECT coalesce(sum(extract(epoch FROM least(i.hi,b.hi)-greatest(i.lo,b.lo))),0)::double precision AS seconds
        FROM heartbeat_ranges b WHERE b.lo<i.hi AND b.hi>i.lo
      ) h WHERE i.hi>i.lo AND h.seconds>0
    ), prices AS (
      SELECT item_key,'sale'::text AS kind,latest_sale::double precision AS price,seconds FROM segments
      WHERE latest_sale>0 AND latest_sale::text NOT IN ('NaN','Infinity','-Infinity')
      UNION ALL
      SELECT item_key,'floor',floor::double precision,seconds FROM segments
      WHERE floor>0 AND listing_count IS DISTINCT FROM 0 AND floor::text NOT IN ('NaN','Infinity','-Infinity')
    ), weighted AS (
      SELECT item_key,kind,price,
        sum(seconds) OVER(PARTITION BY item_key,kind) AS seconds,
        sum(seconds) OVER(PARTITION BY item_key,kind ORDER BY price ROWS UNBOUNDED PRECEDING) AS cumulative,
        count(*) OVER(PARTITION BY item_key,kind)::integer AS samples
      FROM prices
    ), medians AS (
      SELECT DISTINCT ON(item_key,kind) item_key,kind,price,seconds,samples
      FROM weighted WHERE cumulative>=seconds/2 ORDER BY item_key,kind,price
    ), trade_days AS (
      SELECT item_key,count(DISTINCT snapshot_date) FILTER(WHERE trades>prev_trades AND prev_trades>=0 AND latest_sale>0 AND captured_at>=start_at)::integer AS trade_days
      FROM intervals GROUP BY item_key
      HAVING NOT bool_or(trades<prev_trades)
    )
    SELECT m.item_key,m.kind,m.price,
      m.seconds,m.samples,
      coalesce(t.trade_days,0) AS trade_days,b.end_at
    FROM medians m CROSS JOIN bounds b LEFT JOIN trade_days t USING(item_key)
  `, [keys]);
  return rows;
}

/** One read-only query; do not make a per-item collector API request. */
export async function getMarketRankingRows(hours:import('./market-ranking').MarketRankingHours) {
  const { MARKET_RANKING_SQL } = await import('./market-ranking');
  const { rows } = await getPool().query<import('./market-ranking').MarketRankingRow>(MARKET_RANKING_SQL, [hours]);
  return rows;
}

/** One indexed item history plus the latest prior state. The collector's
 * successful poll heartbeat establishes the available observation window. */
export async function getMarketChartRows(itemKey:string,hours:number) {
  const { rows }=await getPool().query<import('./market-chart').MarketChartRow>(`
    WITH clock AS (
      SELECT max(captured_at) AS end_at FROM flower_price_history
    ), bounds AS (
      SELECT end_at,end_at-make_interval(hours=>$2::int) AS requested_at FROM clock
      WHERE end_at IS NOT NULL AND end_at<=now()+interval '5 minutes'
    ), covered AS (
      SELECT *,
        CASE WHEN EXISTS (SELECT 1 FROM flower_price_history h
          WHERE h.captured_at<=b.requested_at AND h.captured_at>=b.requested_at-interval '15 minutes')
        THEN requested_at ELSE (SELECT min(captured_at) FROM flower_price_history h
          WHERE h.captured_at>=b.requested_at AND h.captured_at<=b.end_at) END AS start_at
      FROM bounds b
    )
    SELECT b.requested_at,b.start_at,b.end_at,p.captured_at,
      p.floor::double precision,p.latest_sale::double precision,p.best_offer::double precision,
      p.listing_count::double precision,p.offer_count::double precision,
      p.trades::double precision,p.quantity::double precision,p.volume::double precision
    FROM covered b LEFT JOIN LATERAL (
      (SELECT captured_at,floor,latest_sale,best_offer,listing_count,offer_count,trades,quantity,volume
       FROM sfl_resource_prices WHERE item_key=$1 AND captured_at<=b.start_at
       ORDER BY captured_at DESC LIMIT 1)
      UNION ALL
      SELECT captured_at,floor,latest_sale,best_offer,listing_count,offer_count,trades,quantity,volume
      FROM sfl_resource_prices WHERE item_key=$1 AND captured_at>b.start_at AND captured_at<=b.end_at
    ) p ON true
    ORDER BY p.captured_at
  `,[itemKey,hours]);
  return rows;
}

/** One indexed lookup per boundary and resource, not a bulk scan of history.
 * The same heartbeat rule and quote fields as getMarketChartRows. */
export async function getMarketResourceSummaryRows(keys:string[],hours:number) {
  const {rows}=await getPool().query<import('./market-resource-summary').ResourceSummaryRow>(`
    WITH clock AS (
      SELECT max(captured_at) AS end_at FROM flower_price_history
    ), bounds AS (
      SELECT end_at,end_at-make_interval(hours=>$2::int) AS requested_at FROM clock
      WHERE end_at IS NOT NULL AND end_at<=now()+interval '5 minutes'
    ), covered AS (
      SELECT *,EXISTS (SELECT 1 FROM flower_price_history h
        WHERE h.captured_at<=b.requested_at AND h.captured_at>=b.requested_at-interval '15 minutes') AS complete
      FROM bounds b
    )
    SELECT k.item_key,b.requested_at,b.end_at,b.complete,
      a.floor::double precision AS start_floor,a.latest_sale::double precision AS start_sale,
      a.listing_count::double precision AS start_listing_count,
      z.floor::double precision AS end_floor,z.latest_sale::double precision AS end_sale,
      z.listing_count::double precision AS end_listing_count
    FROM covered b CROSS JOIN unnest($1::text[]) k(item_key)
    LEFT JOIN LATERAL (
      SELECT floor,latest_sale,listing_count FROM sfl_resource_prices
      WHERE item_key=k.item_key AND captured_at<=b.requested_at ORDER BY captured_at DESC LIMIT 1
    ) a ON b.complete
    LEFT JOIN LATERAL (
      SELECT floor,latest_sale,listing_count FROM sfl_resource_prices
      WHERE item_key=k.item_key AND captured_at<=b.end_at ORDER BY captured_at DESC LIMIT 1
    ) z ON TRUE
  `,[keys,hours]);
  return rows;
}

/** Read already-collected auctions only. Never call the game API on a modal click.
 * Pick a historical FX observation no farther than 24h from the end of the auction;
 * the absence of an observation must not be filled with today's exchange rate. */
export async function getNftAuctionArchive(type: 'collectible' | 'wearable', name: string) {
  const { rows } = await getPool().query<import('./nft-auction-history').AuctionArchiveRow>(`
    SELECT a.auction_id, a.start_at, a.end_at, a.supply, a.sfl_price, a.ingredients,
      r.my_status, r.supply AS result_supply, r.participant_count, r.leaderboard,
      fx.usd AS historical_usd
    FROM auctions a
    LEFT JOIN auction_results r ON r.auction_id = a.auction_id
    LEFT JOIN LATERAL (
      SELECT h.usd FROM flower_price_history h
      WHERE a.sfl_price > 0 AND h.usd > 0
        AND h.captured_at BETWEEN a.end_at - interval '24 hours' AND a.end_at + interval '24 hours'
      ORDER BY abs(extract(epoch FROM h.captured_at-a.end_at)), h.captured_at
      LIMIT 1
    ) fx ON true
    WHERE a.item_type = $1 AND a.item_name = $2 AND a.end_at <= now()
    ORDER BY a.start_at DESC, a.auction_id
    LIMIT 201`, [type, name]);
  return rows;
}

// An explicit interactive digging request; reads only the cached stamp and
// enqueues at most one snapshot under the same queue pressure rule as the bot.
export async function queueDiggingRefresh(id:string) {
  const {DIGGING_REFRESH_SQL,diggingRefreshParams}=await import('./digging-refresh-queue');
  const {rows}=await getPool().query<import('./digging-refresh-queue').DiggingQueueRow>(DIGGING_REFRESH_SQL,[...diggingRefreshParams(id)]);
  const row=rows[0];
  if(!row)throw Error('queue unavailable');
  const at=row.captured_at instanceof Date?row.captured_at.toISOString():row.captured_at;
  return {status:row.status,capturedAt:typeof at==='string'&&Number.isFinite(Date.parse(at))?at:null};
}

// One read-only snapshot of the collector's public auction metadata. No
// leaderboard/farm data and no extra calls to the game's Community API.
export async function getAuctionForecastInputs() {
  const { rows } = await getPool().query<{
    caps: import('./auction-forecast').SupplyCap[];
    lots: import('./auction-forecast').ForecastLot[];
  }>(`
    SELECT
      (SELECT coalesce(json_agg(json_build_object(
        'name',item_name,'total',total_supply,'updatedAt',updated_at
      ) ORDER BY item_name), '[]'::json) FROM item_total_supply) AS caps,
      (SELECT coalesce(json_agg(json_build_object(
        'id',auction_id,'name',item_name,'type',item_type,'supply',supply,
        'startAt',extract(epoch FROM start_at)*1000,
        'endAt',extract(epoch FROM end_at)*1000
      ) ORDER BY start_at,auction_id), '[]'::json) FROM auctions
      WHERE EXISTS (SELECT 1 FROM item_total_supply t WHERE t.item_name=auctions.item_name)) AS lots
  `);
  const result = rows[0];
  if (!result?.caps.length || !result?.lots.length) throw Error('auction collector data unavailable');
  return result;
}

// The hourly ticket collector already stores ascension for its top 500.
// Fetch only these public progression fields, never individual farm snapshots.
export async function getChapterLeaderboardProgress() {
  const { rows } = await getPool().query<import('./chapter-leaderboard-progress').TopPlayerProgress>(`
    SELECT farm_id, ascension, experience IS NOT NULL AS experience_known, updated_at
    FROM top_player_latest ORDER BY rank LIMIT 500
  `);
  return rows;
}

// Delivery analytics: all data is from existing collector snapshots and public
// aggregated cached orders. No game API calls, no player IDs or profile data.
export async function getTicketDeliveryRows(){
 const {rows}=await getPool().query<{npc:string;items:unknown;reward:number;count:number;at:Date;latest:boolean}>(`
  WITH recent AS (
    SELECT npc,items,base_tickets,votes,taken_at,(taken_at AT TIME ZONE 'UTC')::date AS utc_day
    FROM ticket_delivery_consensus WHERE taken_at>=now()-interval '31 days'
  ), daily AS (
    SELECT utc_day,max(taken_at) AS at FROM recent GROUP BY utc_day
  ), latest AS (SELECT max(at) AS at FROM daily)
  SELECT r.npc,r.items,r.base_tickets::float8 AS reward,r.votes::integer AS count,r.taken_at AS at,
    r.taken_at=(SELECT at FROM latest) AS latest
  FROM recent r JOIN daily d ON d.at=r.taken_at
  WHERE r.base_tickets>0 AND r.votes>0 ORDER BY r.taken_at DESC,r.npc
 `);
 return rows;
}
export async function getCachedMoneyDeliveryRows(){
 const {rows}=await getPool().query<import('./delivery-analytics').MoneySample>(`
  WITH recent AS (
   SELECT data FROM farm_cache WHERE updated_at>=now()-interval '24 hours'
   ORDER BY updated_at DESC LIMIT 500
  ), orders AS (
   SELECT o->>'from' AS npc,o->'items' AS items,o->'reward'->>'coins' AS coins,
    coalesce(o->'reward'->>'sfl',o->'reward'->>'flower') AS flower
   FROM recent CROSS JOIN LATERAL jsonb_array_elements(
     CASE WHEN jsonb_typeof(data->'farm'->'delivery'->'orders')='array'
     THEN data->'farm'->'delivery'->'orders' ELSE '[]'::jsonb END
   ) o WHERE coalesce(o->>'completedAt','0') IN ('0','') AND (o->'reward' ? 'coins' OR o->'reward' ? 'sfl' OR o->'reward' ? 'flower')
  )
  SELECT npc,items,coins,flower,count(*)::integer AS count FROM orders GROUP BY npc,items,coins,flower
 `);
 return rows;
}
export async function getLegacyMoneyDeliveryRows(kind:'coins'|'flower'){
 const {rows}=await getPool().query<{npc:string;day:string;count:number;reward:number;minReward:number;maxReward:number}>(`
  SELECT npc,dump_date::text AS day,sum(orders)::integer AS count,
   (sum(avg_reward*orders)/NULLIF(sum(orders),0))::float8 AS reward,
   min(min_reward)::float8 AS "minReward",max(max_reward)::float8 AS "maxReward"
  FROM delivery_stats_daily WHERE reward_type=$1 AND dump_date>=current_date-30
  GROUP BY dump_date,npc ORDER BY dump_date DESC,npc
 `,[kind]);return rows;
}
export async function getDetailedMoneyDeliveryRows(kind:'coins'|'flower'){
 const pool=getPool();
 const exists=await pool.query<{exists:boolean}>("SELECT to_regclass('delivery_order_variants_daily') IS NOT NULL AS exists");
 if(!exists.rows[0]?.exists)return [];
 const {rows}=await pool.query<{npc:string;items:unknown;at:Date;day:string;count:number;reward:number;minReward:number;maxReward:number}>(`
  SELECT npc,items,observed_at AS at,dump_date::text AS day,orders AS count,avg_reward::float8 AS reward,
   min_reward::float8 AS "minReward",max_reward::float8 AS "maxReward"
  FROM delivery_order_variants_daily WHERE reward_type=$1 AND dump_date>=current_date-30
  ORDER BY observed_at DESC,npc
 `,[kind]);return rows;
}
export async function getDeliveryObservedPrices(keys:string[],times:string[]){
 if(!keys.length||!times.length)return [];
 const {rows}=await getPool().query<{at:Date;item_key:string;floor:number|null;offer:number|null}>(`
  WITH observations AS (SELECT DISTINCT unnest($2::timestamptz[]) AS at),
  requested AS (SELECT DISTINCT unnest($1::text[]) AS item_key),
  covered AS (
   SELECT o.at FROM observations o WHERE EXISTS (
    SELECT 1 FROM flower_price_history h WHERE h.captured_at<=o.at AND h.captured_at>=o.at-interval '30 minutes'
   )
  )
  SELECT c.at,k.item_key,CASE WHEN p.floor>0 AND p.listing_count IS DISTINCT FROM 0 THEN p.floor::float8 END AS floor,
    CASE WHEN p.best_offer>0 AND p.offer_count IS DISTINCT FROM 0 THEN p.best_offer::float8 END AS offer
  FROM covered c CROSS JOIN requested k
  CROSS JOIN LATERAL (
    SELECT floor,listing_count,best_offer,offer_count FROM sfl_resource_prices
    WHERE item_key=k.item_key AND captured_at<=c.at ORDER BY captured_at DESC LIMIT 1
  ) p
 `,[keys,times]);return rows;
}

/** Only discovered recipe layouts, grouped independently of player identity. */
export async function getDeliveryCraftLayouts(names:string[]){
 if(!names.length)return [];
 const {rows}=await getPool().query<import('./delivery-production').CraftLayout>(`
  WITH recent AS (
    SELECT data FROM farm_cache WHERE updated_at>=now()-interval '24 hours'
    ORDER BY updated_at DESC LIMIT 500
  ), layouts AS (
    SELECT e.key AS name,e.value->'ingredients' AS ingredients
    FROM recent CROSS JOIN LATERAL jsonb_each(
      CASE WHEN jsonb_typeof(data->'farm'->'craftingBox'->'recipes')='object'
      THEN data->'farm'->'craftingBox'->'recipes' ELSE '{}'::jsonb END
    ) e
    WHERE e.key=ANY($1::text[]) AND jsonb_typeof(e.value->'ingredients')='array'
  )
  SELECT name,ingredients,count(*)::integer AS count FROM layouts
  GROUP BY name,ingredients
 `,[names]);return rows;
}

/** Current consensus candidates from recent cached public board snapshots.
 * Only bounty request lists are read; personal submission state never leaves server. */
export async function getCachedPoppyBoards(week:string){
 const {rows}=await getPool().query<{at:Date;bounties:unknown}>(`
  SELECT updated_at AS at,data->'farm'->'bounties' AS bounties FROM farm_cache
  WHERE updated_at >= $1::timestamptz AND updated_at >= now()-interval '24 hours'
   AND jsonb_typeof(data->'farm'->'bounties'->'requests')='array'
  ORDER BY updated_at DESC LIMIT 100
 `,[week]);return rows;
}
export async function getPoppyBoardHistory(){
 const {rows}=await getPool().query<{at:Date;requests:unknown}>(`
  SELECT b.first_seen AS at,jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'coins',r.coins,'items',r.items) ORDER BY r.name,r.id) AS requests
  FROM (SELECT * FROM bounty_board_snapshots WHERE first_seen>=now()-interval '84 days' ORDER BY first_seen DESC LIMIT 24) b
  JOIN bounty_requests r ON r.id=ANY(b.request_ids) WHERE r.category='poppy'
  GROUP BY b.id,b.first_seen ORDER BY b.first_seen DESC
 `);return rows;
}

/** Anonymous score histogram from already cached farm data; capped scan,
 * no per-player records returned and no upstream requests. */
export async function getPoppyPotionHistogram(){
 const {rows}=await getPool().query<{score:string;entries:number;farms:number}>(`
  WITH recent AS (SELECT data->'farm'->'potionHouse'->'history' AS h FROM farm_cache
    WHERE updated_at>=now()-interval '7 days' ORDER BY updated_at DESC LIMIT 1000)
  SELECT e.key AS score, sum(CASE WHEN e.value ~ '^[0-9]{1,9}$' THEN e.value::numeric ELSE 0 END)::float8 AS entries,
    count(*)::integer AS farms
  FROM recent CROSS JOIN LATERAL jsonb_each_text(CASE WHEN jsonb_typeof(h)='object' THEN h ELSE '{}'::jsonb END) e
  WHERE e.key ~ '^[0-9]{1,3}$' GROUP BY e.key
 `);return rows;
}

/** Collector already archives weekly NPC tasks. Only public task definitions
 * and base rewards, no farm identifiers or completion history. */
export async function getWeeklyChoreHistory(){
 const {rows}=await getPool().query<{npc:string;task:string;reward:unknown;started_at:Date;first_seen:Date}>(`
  SELECT npc,task,reward,started_at,first_seen FROM weekly_chores
  WHERE started_at>=now()-interval '84 days' ORDER BY started_at DESC,npc
 `);return rows;
}

// Isolated dev ledger. No trigger or mutation of the collector's shared cache.
// Production remains untouched until the feature is explicitly promoted.
export const PERSONAL_DELIVERY_SCHEMA=`
CREATE TABLE IF NOT EXISTS gc_dev_delivery_cursor (
 farm_id bigint PRIMARY KEY, captured_at timestamptz NOT NULL,
 first_seen timestamptz NOT NULL, last_viewed timestamptz NOT NULL,
 capture jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS gc_dev_delivery_events (
 farm_id bigint NOT NULL, event_key text NOT NULL, occurred_at timestamptz NOT NULL,
 source text NOT NULL, kind text, event jsonb NOT NULL,
 PRIMARY KEY(farm_id,event_key)
);
CREATE INDEX IF NOT EXISTS gc_dev_delivery_events_recent ON gc_dev_delivery_events(farm_id,occurred_at DESC);
`;
let personalDeliverySchema:Promise<unknown>|null=null;
async function ensurePersonalDeliverySchema(){
 if(!personalDeliverySchema)personalDeliverySchema=getPool().query(PERSONAL_DELIVERY_SCHEMA).catch(e=>{personalDeliverySchema=null;throw e;});
 await personalDeliverySchema;
}
export async function recordPersonalDeliveryCapture(id:string,capture:import('./personal-deliveries').DeliveryCapture,viewed:boolean){
 if(process.env.DEV_STAND!=='true')throw Error('dev delivery archive disabled');
 if(!capture.valid)throw Error('missing delivery orders in snapshot');
 await ensurePersonalDeliverySchema();
 const {deliveryEvents}=await import('./personal-deliveries');
 const client=await getPool().connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended('gc_dev_delivery:' || $1::text,0))",[id]);
  const prior=await client.query<{capture:import('./personal-deliveries').DeliveryCapture}>('SELECT capture FROM gc_dev_delivery_cursor WHERE farm_id=$1',[id]);
  const previous=prior.rows[0]?.capture??null;
  if(!previous&&!viewed){await client.query('ROLLBACK');return;}
  if(!previous||Date.parse(capture.at)>Date.parse(previous.at)){
   const events=deliveryEvents(previous,capture);
   for(const event of events)await client.query(`
    INSERT INTO gc_dev_delivery_events(farm_id,event_key,occurred_at,source,kind,event)
    VALUES($1,$2,$3,$4,$5,$6::jsonb)
    ON CONFLICT(farm_id,event_key) DO UPDATE SET occurred_at=EXCLUDED.occurred_at,source=EXCLUDED.source,kind=EXCLUDED.kind,event=EXCLUDED.event
    WHERE gc_dev_delivery_events.source='counter' AND EXCLUDED.source='completed'
   `,[id,event.key,event.at,event.source,event.kind,JSON.stringify(event)]);
   await client.query(`
    INSERT INTO gc_dev_delivery_cursor(farm_id,captured_at,first_seen,last_viewed,capture)
    VALUES($1,$2,$2,now(),$3::jsonb)
    ON CONFLICT(farm_id) DO UPDATE SET captured_at=EXCLUDED.captured_at,capture=EXCLUDED.capture,
      last_viewed=CASE WHEN $4::boolean THEN now() ELSE gc_dev_delivery_cursor.last_viewed END
   `,[id,capture.at,JSON.stringify(capture),viewed]);
  }else if(viewed)await client.query('UPDATE gc_dev_delivery_cursor SET last_viewed=now() WHERE farm_id=$1',[id]);
  await client.query('COMMIT');
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
}
export async function readPersonalDeliveryArchive(id:string,kind:import('./delivery-analytics').DeliveryKind){
 await ensurePersonalDeliverySchema();
 const [start,rows]=await Promise.all([
  getPool().query<{first_seen:Date}>('SELECT first_seen FROM gc_dev_delivery_cursor WHERE farm_id=$1',[id]),
  getPool().query<{event:import('./personal-deliveries').DeliveryEvent}>(`
   (SELECT event,occurred_at FROM gc_dev_delivery_events WHERE farm_id=$1 AND kind=$2 ORDER BY occurred_at DESC LIMIT 100)
   UNION ALL
   (SELECT event,occurred_at FROM gc_dev_delivery_events WHERE farm_id=$1 AND kind IS NULL ORDER BY occurred_at DESC LIMIT 30)
   ORDER BY occurred_at DESC
  `,[id,kind])
 ]);
 return {since:start.rows[0]?.first_seen?.toISOString()??null,events:rows.rows.map(r=>r.event)};
}
export async function getPendingPersonalDeliveryCaptures(){
 await ensurePersonalDeliverySchema();
 const {rows}=await getPool().query<{farm_id:string;at:Date;delivery:unknown;npcs:unknown}>(`
  SELECT c.farm_id::text,fc.updated_at AS at,fc.data->'farm'->'delivery' AS delivery,fc.data->'farm'->'npcs' AS npcs
  FROM gc_dev_delivery_cursor c JOIN farm_cache fc ON fc.farm_id=c.farm_id
  WHERE c.last_viewed>=now()-interval '30 days' AND fc.updated_at>c.captured_at
    AND jsonb_typeof(fc.data->'farm'->'delivery'->'orders')='array'
  ORDER BY c.captured_at LIMIT 20
 `);
 return rows;
}

/** Collector stores every observed basket, not just its most common one.
 * One row per hourly NPC consensus, without individual player data. */
export async function getTicketVariantRows(){
 const {rows}=await getPool().query<{npc:string;items:unknown;variants:unknown;reward:number;at:Date}>(`
  SELECT npc,items,variants,base_tickets::float8 AS reward,taken_at AS at
  FROM ticket_delivery_consensus
  WHERE taken_at>=now()-interval '30 days' AND base_tickets>0
  ORDER BY taken_at ASC,npc
 `);
 return rows;
}
