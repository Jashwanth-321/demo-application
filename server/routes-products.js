const express = require('express');

const CATEGORIES = ['men', 'women', 'kids', 'accessories'];
const SORTS = {
  featured: 'featured DESC, id ASC',
  newest: 'id DESC',
  'price-asc': 'price_cents ASC',
  'price-desc': 'price_cents DESC',
  name: 'name ASC',
};

async function attachVariants(db, products) {
  if (products.length === 0) return products;
  const ids = products.map((p) => p.id);
  const variants = await db.all(
    `SELECT id, product_id, size, stock FROM product_variants
     WHERE product_id = ANY($1::int[]) ORDER BY id`,
    [ids]
  );

  const byProduct = new Map();
  for (const v of variants) {
    if (!byProduct.has(v.product_id)) byProduct.set(v.product_id, []);
    byProduct.get(v.product_id).push({ id: v.id, size: v.size, stock: v.stock });
  }
  return products.map((p) => {
    const sizes = byProduct.get(p.id) ?? [];
    return { ...formatProduct(p), variants: sizes, inStock: sizes.some((s) => s.stock > 0) };
  });
}

function formatProduct(p) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    category: p.category,
    fabric: p.fabric,
    price: p.price_cents / 100,
    colorHex: p.color_hex,
    featured: Boolean(p.featured),
  };
}

function createProductsRouter(db) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    const where = [];
    const params = [];

    const category = String(req.query.category ?? '');
    if (category) {
      if (!CATEGORIES.includes(category)) {
        return res.status(400).json({ error: 'Unknown category.' });
      }
      params.push(category);
      where.push(`category = $${params.length}`);
    }

    const q = String(req.query.q ?? '').trim();
    if (q) {
      params.push(`%${q}%`);
      where.push(`(name ILIKE $${params.length} OR description ILIKE $${params.length})`);
    }

    const orderBy = SORTS[String(req.query.sort ?? 'featured')] ?? SORTS.featured;
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const products = await db.all(`SELECT * FROM products ${whereSql} ORDER BY ${orderBy}`, params);

    res.json({ products: await attachVariants(db, products) });
  });

  router.get('/:slug', async (req, res) => {
    const product = await db.get('SELECT * FROM products WHERE slug = $1', [req.params.slug]);
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    res.json({ product: (await attachVariants(db, [product]))[0] });
  });

  return router;
}

module.exports = { createProductsRouter, CATEGORIES };
