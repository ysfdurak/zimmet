// Kurumun saat dilimi (ZIMMET_SAAT_DILIMI, 27 Aralık 2026): belge ve periyodik kontrol günü kurumun takvimine göre sayılır.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { ayEkle, belgeDurumu, gunBasi, gunFark, gunOku, tarihYaz } from '../src/cekirdek/kurallar.js';
import { kurulumAni, kurulumGunu, kurulumYerel, saatDilimiKur } from '../src/cekirdek/saat-dilimi.js';
import { vardiyaOf } from '../src/cekirdek/uretici.js';
import { loadConfig } from '../server/config.js';

afterEach(() => saatDilimiKur(''));
const t = (s) => Date.parse(s);

test('gün farkı ve belge bitişi kurumun günüyle sayılır', () => {
  const bitis = '2027-01-15';
  // Türkiye 16 Ocak 00:30 = New York 15 Ocak 16:30: Türkiye'de belge dolmuş, New York'ta son günü
  const an = t('2027-01-15T21:30:00Z');
  assert.equal(belgeDurumu({ bitis: gunOku(bitis) }, an).durum, 'doldu');
  saatDilimiKur('America/New_York');
  assert.equal(gunOku(bitis), t('2027-01-15T17:00:00Z'));
  assert.equal(belgeDurumu({ bitis: gunOku(bitis) }, an).kalanGun, 0);
  assert.equal(gunBasi(an), t('2027-01-15T05:00:00Z'));
  assert.equal(tarihYaz(an), '15.01.2027');
  assert.ok(Number.isNaN(gunOku('2027-02-30')));
});
test('yaz saati: ay ekleme saati, gün farkı takvimi korur', () => {
  saatDilimiKur('Europe/London');
  assert.equal(ayEkle(t('2027-01-31T12:00:00Z'), 1), t('2027-02-28T12:00:00Z'));
  assert.equal(ayEkle(t('2027-03-15T12:00:00Z'), 1), t('2027-04-15T11:00:00Z'), 'yine 12.00');
  assert.equal(gunFark(t('2027-03-28T23:30:00Z'), t('2027-03-27T23:30:00Z')), 2, '29 Mart 00.30 ile 27 Mart 23.30');
});
test('saatin değiştiği gün: her anın bir vardiyası var, vardiya duvar saatinde başlar', () => {
  saatDilimiKur('America/New_York');
  for (const [bas, bit] of [['2027-03-13T00:00:00Z', '2027-03-16T00:00:00Z'], ['2027-11-06T00:00:00Z', '2027-11-09T00:00:00Z']]) {
    for (let x = t(bas); x < t(bit); x += 7 * 60_000) {
      const v = vardiyaOf(x);
      assert.ok(v.bas <= x && x < v.bit);
      assert.match(kurulumYerel(v.bas), /T(00|08|16):00$/);
      assert.equal(gunBasi(x), kurulumAni(kurulumGunu(x)));
    }
  }
  // 25 saatlik günün son saati: eskiden "Vardiya bulunamadı"
  assert.equal(vardiyaOf(t('2027-11-08T04:30:00Z')).no, 2);
});
test('Türkiye: eski hesapla aynı', () => {
  const eskiBas = (x) => Math.floor((x + 108e5) / 864e5) * 864e5 - 108e5;
  for (let x = t('2026-01-01T00:00:00Z'), i = 0; i < 3000; i++, x += 97 * 60_013) {
    assert.equal(gunBasi(x), eskiBas(x));
    assert.equal(gunFark(x, x - i * 36e5), Math.round((eskiBas(x) - eskiBas(x - i * 36e5)) / 864e5));
  }
});
test('tanınmayan ad sunucuyu durdurur', () => {
  assert.match(loadConfig({ ZIMMET_SAAT_DILIMI: 'Londra' }).errors.join(), /ZIMMET_SAAT_DILIMI tanınmadı: Londra/);
});
