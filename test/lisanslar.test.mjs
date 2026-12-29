// Dağıtılan her kütüphanenin lisans metni public/lisanslar.txt'te bulunmalı (eksikse: node scripts/lisanslar.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { paketler } from '../scripts/lisanslar.mjs';

test('dağıtılan bütün paketlerin lisansı listede', () => {
  const m = fs.readFileSync(new URL('../public/lisanslar.txt', import.meta.url), 'utf8');
  assert.deepEqual(paketler().filter(p => !m.includes(`\n${p.ad} (${p.license})\n`)).map(p => p.ad), []);
});
