import { LEGAL, type LegalBlock, type LegalId } from './legalText';

/** When privacy and terms take effect: the launch date, such as 'January 5, 2027'. A launch build stops until it's set (docs/SEO.md). */
export const EFFECTIVE: string | null = 'December 25, 2026';

/** A page's text, opening with the effective date on the two that take effect. */
export const blocksOf = (id: LegalId, effective: string | null = EFFECTIVE): LegalBlock[] =>
  effective && id !== 'contact' ? [`Effective ${effective}.`, ...LEGAL[id].blocks] : LEGAL[id].blocks;
