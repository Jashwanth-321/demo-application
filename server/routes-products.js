const express = require('express');

const CATEGORIES = ['men', 'women', 'kids', 'accessories'];
const SORTS = {
  featured: 'featured DESC, id ASC',
  newest: 'id DESC',
  'price-asc': 'price_cents ASC',
  'price-desc': 'price_cents DESC',
  name: 'name ASC',
};

function attachVariants(db, products) {
  if (products.length === 0) return products;
  const ids = products.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  const variants = db
    .prepare(
      `SELECT id, product_id, size, stock FROM product_variants
       WHERE product_id IN (${placeholders}) ORDER BY id`
    )
    .all(...ids);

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

  router.get('/', (req, res) => {
    const where = [];
    const params = [];

    const category = String(req.query.category ?? '');
    if (category) {
      if (!CATEGORIES.includes(category)) {
        return res.status(400).json({ error: 'Unknown category.' });
      }
      where.push('category = ?');
      params.push(category);
    }

    const q = String(req.query.q ?? '').trim();
    if (q) {
      where.push('(name LIKE ? OR description LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }

    const orderBy = SORTS[String(req.query.sort ?? 'featured')] ?? SORTS.featured;
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const products = db
      .prepare(`SELECT * FROM products ${whereSql} ORDER BY ${orderBy}`)
      .all(...params);

    res.json({ products: attachVariants(db, products) });
  });

  router.get('/:slug', (req, res) => {
    const product = db.prepare('SELECT * FROM products WHERE slug = ?').get(req.params.slug);
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    res.json({ product: attachVariants(db, [product])[0] });
  });

  return router;
}

module.exports = { createProductsRouter, CATEGORIES };
