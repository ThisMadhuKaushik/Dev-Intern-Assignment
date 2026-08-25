import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VOLT_STATUS_TOKENS } from '../libraries/volt/tokens/status';
import { buildSemanticTokens } from '../tokens/brand';
import type { BrandDefinition, GrayTint } from '../tokens/brand';
import { COMPONENT_TOKENS } from '../tokens/component';
import { GLOBAL_TOKENS } from '../tokens/global';
import { ThemeProvider } from './ThemeProvider';
import { useTheme } from './useTheme';

/**
 * Regression cover for issue #1 — "Gray tint does nothing".
 *
 * The gray ramp is defined twice: the global layer ships a fixed neutral ramp
 * and the brand layer generates a tinted one from `brand.grayTint`.
 * `mergeEmitted` is last-wins, so the ORDER in which ThemeProvider composes its
 * layers decides which ramp survives. Composed as [semantic, global] the
 * untinted primitives overwrite the tinted brand ramp and all six tints
 * collapse onto identical neutrals.
 *
 * These assert through ThemeProvider itself rather than calling `mergeEmitted`
 * with a hand-built array: the defect is the provider's ordering, so a test
 * that supplies its own order verifies `mergeEmitted` and passes while the bug
 * is live.
 */

const TINTS: GrayTint[] = ['gray', 'mauve', 'slate', 'sage', 'olive', 'sand'];

const brandWith = (grayTint: GrayTint): BrandDefinition => ({
  name: 'Test',
  accentHex: '#00c16a',
  grayTint,
  radius: 'large',
  scaling: 1,
  fontFamily: 'system-ui, sans-serif',
  panelStyle: 'translucent',
});

/**
 * Renders the provider and returns the variables it published on context.
 * Gray steps are declared with `modes`, so `emitLayer` routes them to
 * light/dark rather than base.
 */
function emittedLightFor(grayTint: GrayTint): Record<string, string> {
  let captured: Record<string, string> | undefined;

  function Probe() {
    captured = useTheme().emitted.light;
    return null;
  }

  renderToStaticMarkup(
    <ThemeProvider
      globalTokens={GLOBAL_TOKENS}
      buildSemantic={(brand) => buildSemanticTokens(brand, VOLT_STATUS_TOKENS)}
      defaultPreset={brandWith(grayTint)}
      storageKey={`prism-ui-theme:__test__:${grayTint}`}
      extraLayers={[COMPONENT_TOKENS]}
    >
      <Probe />
    </ThemeProvider>,
  );

  if (!captured) {
    throw new Error('ThemeProvider published no emitted variables');
  }
  return captured;
}

describe('ThemeProvider layer composition', () => {
  it('gives every gray tint its own ramp', () => {
    const byTint = new Map(
      TINTS.map((tint) => [tint, emittedLightFor(tint)['--ev-gray-9']]),
    );

    for (const [tint, value] of byTint) {
      expect(value, `${tint} emitted no --ev-gray-9`).toBeTruthy();
    }

    // Six tints, six ramps. With the layers composed the wrong way round this
    // set collapses to a single value.
    expect(new Set(byTint.values()).size).toBe(TINTS.length);
  });

  it('lets the brand layer override a primitive the global layer also defines', () => {
    // Precondition: without an overlapping definition there is nothing for the
    // ordering to get wrong, and the test above would pass for the wrong reason.
    expect(
      GLOBAL_TOKENS.tokens.some((t) => t.path === 'gray.9'),
      'the global layer must also define gray.9 for this ordering to matter',
    ).toBe(true);

    expect(emittedLightFor('mauve')['--ev-gray-9']).not.toBe(
      emittedLightFor('gray')['--ev-gray-9'],
    );
  });
});