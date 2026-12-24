import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { detectFormat, mtAmount, mtDate, parseMessage, sha256Of } from '../../src/utils/tradeMessages.js';

// plan.txt lot L2, D6 (2026-12-24): the key fields of the bank messages imported (MT700, MT707, MT760, MT767, pacs.008).
export const MT700 = `{1:F01BEXADZALXXXX0000000000}{2:O7001200270115CAIXESBBXXXX00000000002701151200N}{4:
:27:1/1
:40A:IRREVOCABLE
:20:LC-ALG-2027-0042
:31C:270115
:31D:270630VALENCIA
:50:SARL IMPORT ORAN
:59:INDUSTRIAS VALENCIA SL
:32B:EUR10000,00
:39A:05/05
:44C:270531
:48:21 DAYS
-}`;

export const PACS008 = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08"><FIToFICstmrCdtTrf>
<GrpHdr><MsgId>PACS-2027-0099</MsgId></GrpHdr>
<CdtTrfTxInf><PmtId><EndToEndId>E2E-77</EndToEndId><UETR>3f2504e0-4f89-41d3-9a0c-0305e82c3301</UETR></PmtId>
<IntrBkSttlmAmt Ccy="EUR">10000.00</IntrBkSttlmAmt><IntrBkSttlmDt>2027-03-15</IntrBkSttlmDt>
<Dbtr><Nm>Industrias Valencia SL</Nm></Dbtr><Cdtr><Nm>SARL Export Oran</Nm></Cdtr></CdtTrfTxInf>
</FIToFICstmrCdtTrf></Document>`;

describe('bank messages', () => {
  test('formats detected from block 2 or the ISO namespace', () => {
    assert.equal(detectFormat(MT700), 'MT700');
    assert.equal(detectFormat(PACS008), 'pacs.008');
    assert.equal(detectFormat('{2:O1030000}{4:\n:20:X\n-}'), 'other');
    assert.equal(detectFormat('{2:O4000000}'), 'MT4xx');
    assert.equal(detectFormat('texte libre'), null);
  });
  test('MT amounts and dates', () => {
    assert.deepEqual(mtAmount('EUR10000,50'), { currency: 'EUR', amount: 1_000_050 });
    assert.equal(mtDate('270630VALENCIA'), '2027-06-30');
  });
  test('MT700: reference, amount, tolerance, dates, parties', () => {
    const p = parseMessage('MT700', MT700);
    assert.equal(p.reference, 'LC-ALG-2027-0042');
    assert.equal(p.amount, 1_000_000);
    assert.equal(p.currency, 'EUR');
    assert.equal(p.tolerancePct, 0.05);
    assert.equal(p.expiresAt, '2027-06-30');
    assert.equal(p.latestShipment, '2027-05-31');
    assert.equal(p.presentationDays, 21);
    assert.equal(p.beneficiary, 'INDUSTRIAS VALENCIA SL');
  });
  test('MT707 and MT767: the amendment number and the new expiry', () => {
    const p = parseMessage('MT707', '{2:O707}{4:\n:20:LC-ALG-2027-0042\n:21:REF-B\n:26E:1\n:31E:270731\n-}');
    assert.deepEqual([p.amendment, p.expiresAt, p.related], [1, '2027-07-31', 'REF-B']);
    assert.equal(parseMessage('MT767', '{2:O767}{4:\n:20:GAR-1\n:26E:2\n:32B:EUR500,00\n-}').amount, 50_000);
  });
  test('pacs.008: the transfer, its UETR and its value date', () => {
    const p = parseMessage('pacs.008', PACS008);
    assert.deepEqual([p.reference, p.uetr, p.amount, p.currency, p.valueDate], ['PACS-2027-0099', '3f2504e0-4f89-41d3-9a0c-0305e82c3301', 1_000_000, 'EUR', '2027-03-15']);
  });
  test('a message read by hand has no fields; the hash ignores the line endings', () => {
    assert.deepEqual(parseMessage('MT754', MT700), {});
    assert.equal(sha256Of('a\r\nb'), sha256Of('a\nb'));
  });
});
