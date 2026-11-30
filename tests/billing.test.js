import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { formatINR, priceLine, buildBill } from '../js/domain/billing.js';

const items = JSON.parse(fs.readFileSync(new URL('../lexicon/items.json', import.meta.url), 'utf8'));

test('priceLine uses integer paise and unit conversion', () => {
  const total = priceLine({ itemId: 'paneer', qty: 500, unit: 'g', unitPricePaise: null, lineTotalPaise: null }, items);
  assert.equal(total, 20000); // 0.5 kg * 40000 paise/kg
  assert.equal(Number.isInteger(total), true);
});

test('buildBill returns complete:false when a line has missing or incompatible price', () => {
  const customItems = [{ id: 'mystery', names: { en: ['mystery'] }, defaultUnit: 'kg', defaultPricePaise: null }];
  const bill = buildBill([
    { itemId: 'paneer', qty: 2, unit: 'kg', unitPricePaise: null, lineTotalPaise: null },
    { itemId: 'mystery', qty: 1, unit: 'kg', unitPricePaise: null, lineTotalPaise: null }
  ], [...items, ...customItems], { gstPercent: 5 });

  assert.equal(bill.complete, false);
  assert.deepEqual(bill.missing, [1]);

  const incompat = buildBill([
    { itemId: 'paneer', qty: 2, unit: 'packet', unitPricePaise: null, lineTotalPaise: null }
  ], items);
  assert.equal(incompat.complete, false);
  assert.deepEqual(incompat.missing, [0]);
});

test('buildBill computes integer paise subtotal, GST, and total when complete', () => {
  const bill = buildBill([
    { itemId: 'paneer', qty: 2, unit: 'kg', unitPricePaise: 40000, lineTotalPaise: null },
    { itemId: 'milk', qty: 1, unit: 'l', unitPricePaise: null, lineTotalPaise: 6400 }
  ], items, { gstPercent: 5 });

  assert.equal(bill.complete, true);
  assert.equal(bill.subtotalPaise, 86400);
  assert.equal(bill.gstPaise, 4320);
  assert.equal(bill.totalPaise, 90720);
  assert.match(formatINR(bill.totalPaise), /907\.20/);
});
