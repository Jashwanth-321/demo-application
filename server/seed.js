const { openDatabase } = require('./db');

const SIZES_APPAREL = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SIZES_KIDS = ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'];
const SIZES_ONE = ['One Size'];

// Prices are stored in paise (1 INR = 100 paise).
const PRODUCTS = [
  {
    slug: 'classic-white-oxford-shirt',
    name: 'Classic White Oxford Shirt',
    description: 'A timeless button-down in breathable cotton oxford. Tailored fit that works for the office and weekends alike.',
    category: 'men',
    fabric: '100% Cotton',
    price: 1799,
    color: '#f5f5f0',
    featured: 1,
    sizes: SIZES_APPAREL,
  },
  {
    slug: 'slim-fit-denim-jeans',
    name: 'Slim Fit Denim Jeans',
    description: 'Mid-rise slim jeans with a hint of stretch for all-day comfort. Classic five-pocket styling.',
    category: 'men',
    fabric: '98% Cotton, 2% Elastane',
    price: 2499,
    color: '#3b5b7a',
    featured: 1,
    sizes: ['28', '30', '32', '34', '36'],
  },
  {
    slug: 'essential-crew-tee',
    name: 'Essential Crew Neck Tee',
    description: 'Soft, midweight jersey tee with a relaxed fit. A wardrobe staple in a range of colours.',
    category: 'men',
    fabric: '100% Organic Cotton',
    price: 699,
    color: '#2e4a3f',
    featured: 0,
    sizes: SIZES_APPAREL,
  },
  {
    slug: 'lightweight-bomber-jacket',
    name: 'Lightweight Bomber Jacket',
    description: 'Water-resistant bomber with ribbed cuffs and a warm lining. Perfect for transitional weather.',
    category: 'men',
    fabric: 'Polyester Shell, Cotton Lining',
    price: 3299,
    color: '#4a4a4a',
    featured: 0,
    sizes: SIZES_APPAREL,
  },
  {
    slug: 'floral-midi-dress',
    name: 'Floral Midi Dress',
    description: 'Flowing midi dress with a delicate print, V-neckline and adjustable tie waist.',
    category: 'women',
    fabric: 'Viscose',
    price: 2799,
    color: '#e8a0b4',
    featured: 1,
    sizes: SIZES_APPAREL,
  },
  {
    slug: 'high-waist-straight-trousers',
    name: 'High-Waist Straight Trousers',
    description: 'Tailored trousers with a high rise and clean line. Pairs well with a tucked-in blouse.',
    category: 'women',
    fabric: 'Polyester Blend',
    price: 1999,
    color: '#8c7b6b',
    featured: 0,
    sizes: SIZES_APPAREL,
  },
  {
    slug: 'ribbed-knit-cardigan',
    name: 'Ribbed Knit Cardigan',
    description: 'Cosy open-front cardigan in a soft ribbed knit with patch pockets.',
    category: 'women',
    fabric: 'Cotton Acrylic Blend',
    price: 2199,
    color: '#c9b79c',
    featured: 1,
    sizes: SIZES_APPAREL,
  },
  {
    slug: 'linen-blend-shirt-dress',
    name: 'Linen Blend Shirt Dress',
    description: 'Breezy shirt dress with a button front, roll-up sleeves and a self-tie belt.',
    category: 'women',
    fabric: 'Linen Blend',
    price: 2399,
    color: '#dfe6d2',
    featured: 0,
    sizes: SIZES_APPAREL,
  },
  {
    slug: 'kids-dino-print-tee',
    name: 'Kids Dino Print Tee',
    description: 'Fun dinosaur graphic tee in super soft cotton. Machine washable and built for play.',
    category: 'kids',
    fabric: '100% Cotton',
    price: 499,
    color: '#7fb77e',
    featured: 0,
    sizes: SIZES_KIDS,
  },
  {
    slug: 'kids-hooded-sweatshirt',
    name: 'Kids Hooded Sweatshirt',
    description: 'Warm fleece-lined hoodie with a kangaroo pocket and drawstring hood.',
    category: 'kids',
    fabric: 'Cotton Fleece',
    price: 1199,
    color: '#f2b880',
    featured: 0,
    sizes: SIZES_KIDS,
  },
  {
    slug: 'leather-belt',
    name: 'Full-Grain Leather Belt',
    description: 'Hand-finished full-grain leather belt with a brushed metal buckle.',
    category: 'accessories',
    fabric: 'Genuine Leather',
    price: 999,
    color: '#6b4a2f',
    featured: 0,
    sizes: ['S/M', 'L/XL'],
  },
  {
    slug: 'knit-beanie',
    name: 'Merino Knit Beanie',
    description: 'Warm, lightweight merino beanie with a fold-up cuff. Fits most head sizes.',
    category: 'accessories',
    fabric: '100% Merino Wool',
    price: 849,
    color: '#34495e',
    featured: 0,
    sizes: SIZES_ONE,
  },
  {
    slug: 'canvas-tote-bag',
    name: 'Canvas Tote Bag',
    description: 'Sturdy heavyweight canvas tote with an inner zip pocket. Roomy enough for daily essentials.',
    category: 'accessories',
    fabric: 'Heavy Canvas',
    price: 1299,
    color: '#d8c3a5',
    featured: 1,
    sizes: SIZES_ONE,
  },
];

function stockFor() {
  return Math.floor(Math.random() * 15) + 1;
}

function seedProducts(db) {
  const count = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
  if (count > 0) return false;

  const insertProduct = db.prepare(`
    INSERT INTO products (slug, name, description, category, fabric, price_cents, color_hex, featured)
    VALUES (@slug, @name, @description, @category, @fabric, @price_cents, @color_hex, @featured)
  `);
  const insertVariant = db.prepare(
    'INSERT INTO product_variants (product_id, size, stock) VALUES (?, ?, ?)'
  );

  const run = db.transaction(() => {
    for (const p of PRODUCTS) {
      const info = insertProduct.run({
        slug: p.slug,
        name: p.name,
        description: p.description,
        category: p.category,
        fabric: p.fabric,
        price_cents: p.price * 100,
        color_hex: p.color,
        featured: p.featured,
      });
      for (const size of p.sizes) {
        insertVariant.run(info.lastInsertRowid, size, stockFor());
      }
    }
  });
  run();
  return true;
}

if (require.main === module) {
  const db = openDatabase();
  const seeded = seedProducts(db);
  console.log(seeded ? `Seeded ${PRODUCTS.length} products.` : 'Products already exist; nothing to seed.');
  db.close();
}

module.exports = { seedProducts, PRODUCTS };
