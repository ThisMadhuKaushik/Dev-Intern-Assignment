
## 1. What I changed
### #1 Gray tint does nothing

The problem was in `src/theme/ThemeProvider.tsx:89`.

The token layers were merged in this order:

`[semantic, globalTokens, ...extraLayers]`

`mergeEmitted()` uses `Object.assign()`, so the last layer can overwrite the previous layer.

Because `globalTokens` was after `semantic`, its gray values were overwriting the gray scale generated from the selected `grayTint`.

I checked `buildSemanticTokens()` with two different gray tints and its output was different for both. This showed that the gray tint generation itself was working. The problem was happening later when the layers were merged.

I changed the order to:

`[globalTokens, semantic, ...extraLayers]`

Now the semantic gray values are applied after the global values, so changing the gray tint works correctly.


### #2 Station cards lost their selected state

The problem was in `src/components/molecules/molecules.css:66`.

There were two issues in the selected card CSS.

First, the CSS variable was written as:

`--ev-card-selected-boder`

but the correct variable is:

`--ev-card-selected-border`

The `r` was missing from `border`, so the variable did not exist and the selected card's border/shadow was not applied correctly.

Second, the selected card did not have the `transform: translateY(-2px)` that the hover state uses, so it did not have the expected raised appearance.

I fixed the variable name and added the transform to the selected state.

I also added `src/components/molecules/molecules.css` to the `cssFiles` list in `src/libraries/volt/index.ts`. This was important because the CSS contract test only checks the CSS files listed there. Since `molecules.css` was missing from the list, the test did not catch the wrong variable name.


### #3 Exported JSX will not compile

The problem was in `src/composer/codegen.ts:~170`.

The code was emitting all fixtures as one import and was using the module of the first fixture:

`pack.fixtures[fixtureNames[0]]`

This worked when all fixtures came from the same module, but Station Detail uses fixtures from two different modules.

Most Volt fixtures are in:

`../components/data`

but `SAMPLE_TARIFF_NOTES` is in:

`../components/tariffs`

So when Station Detail was exported, `SAMPLE_TARIFF_NOTES` was imported from the wrong module and the generated JSX did not compile.

I changed the code to group the fixtures by their source module and generate one import for each module.

Now `SAMPLE_PRICE_BANDS` is imported from `../components/data` and `SAMPLE_TARIFF_NOTES` is imported from `../components/tariffs`, so the generated Station Detail JSX compiles correctly.


### #4 Theme settings leak across UI libraries

I could not reproduce the reported issue.

I tested accent, gray tint, radius, scaling and light/dark mode in the playground and composer while switching between Volt, Atlas Web and Atlas Charge. The settings stayed separate.

I also checked `src/main.tsx` and `src/composer/main.tsx`. Both use a storage key based on `library.id`:

`prism-ui-theme:${library.id}`

So each library has its own theme storage.

In `LibraryProvider.tsx`, switching libraries calls `setLibrary(null)` while the new pack loads. This unmounts `ThemeProvider`, so it mounts again for the new library.

Since I could not reproduce the leak, I did not make a code change for #4.

### Additional fix — Row.wrap

I found another issue in `src/composer/primitives.tsx:172` while compiling the exported JSX.

`Row.wrap` was required, but `flag()` omits the prop when it is false. This caused `TS2741` for exported rows without `wrap`.

I made `Row.wrap` optional with a default of `false`, matching `Group.wrap`.


## 2. Evidence I used

| File or command | What I learned |
|---|---|
| `src/tokens/emit.ts` — `mergeEmitted` | Uses `Object.assign()` for each layer, so the last layer wins. This explained the layer-order problem in #1. |
| `src/tokens/css-contract.test.ts:62` | Only scans the files in `lib.cssFiles`. A CSS file missing from that list is not checked. |
| `src/libraries/volt/index.ts` — `cssFiles` | `molecules.css` was missing, so its CSS variables were not checked by the contract test. This allowed #2 through. |
| `src/libraries/volt/composer/codegen.ts:38` | `SAMPLE_TARIFF_NOTES` comes from `../components/tariffs`, while the other fixtures come from `../components/data`. |
| `src/libraries/volt/composer/seed.ts:90` | Station Detail uses `PricingTable` with `notes: true`, which is why it exposed #3. |
| `npx tsc --noEmit` | Confirmed the exported JSX problem and also found the separate `Row.wrap` issue. |
| DevTools / CDP | Used the running app to check the actual computed styles and CSS variables. |

## 3. A suggestion I rejected or narrowed

**I did not add a fix for #4 because I could not reproduce the reported theme leak.**

The first idea came from my own first instinct. I thought `ThemeProvider` was keeping the old library's theme because its `useState` initializer only runs when the component mounts. I thought adding `key={library.id}` would force it to mount again.

Before making that change, I checked `LibraryProvider.tsx:78`. While the new library is loading, it returns `<div className="lib-loading" />`, and `switchLibrary` calls `setLibrary(null)`. This removes the old subtree, so `ThemeProvider` already unmounts and mounts again when the library changes.

So adding `key={library.id}` would not fix a cause I had not proven.

I then tested #4 in six ways: both libraries with saved themes, a new target library, the composer, the real theme panel, Volt → Atlas Charge, and a full round-trip.

The full round-trip also kept the themes separate:

| Step | Volt | Atlas Web | Rendered accent |
|---|---|---|---|
| Volt → Amp + dark | `Amp / dark` | — | `#e93d82` |
| Switch → Atlas Web | `Amp / dark` | `Atlas / light` | `#ff5310` |
| Atlas Web → Atlas Ink | `Amp / dark` | `Atlas Ink / light` | `#1d1b1b` |
| Switch back → Volt | `Amp / dark` ✅ | `Atlas Ink / light` | `#e93d82` ✅ |
| Switch → Atlas Web again | `Amp / dark` ✅ | `Atlas Ink / light` ✅ | `#1d1b1b` ✅ |

Both `ThemeProvider` mount sites use a storage key based on `library.id`:

`prism-ui-theme:${library.id}`

So each library has its own theme storage. `panelStyle` is also part of `BrandDefinition`, so it is stored with the library's theme.

### What I did find

I found a separate issue in `applyVars` at `src/tokens/emit.ts:78`. It only calls `setProperty()` and never calls `removeProperty()`.

Because of this, switching libraries leaves old CSS variables on `<html>`. I measured 376 old variables after Volt → Atlas Web and 385 after Volt → Atlas Charge, but there were 0 differing values.

So this is an additive stale-variable problem, not the reported theme leak. This is why the theme settings still looked correct during my testing.

It can still be visible in some cases. For example, `themepanel.css:113` uses `--ev-status-faulted`, which Atlas Web does not emit. Its invalid-hex styling can therefore depend on which library was opened first.

I did not ship this as the #4 fix because it does not produce the reported symptom, and I could not honestly say that it was the cause of #4.

## 4. Verification

I also checked the regression tests by reverting each fix and making sure the test failed. A regression test is only useful if it actually fails when the code is broken.

- `ThemeProvider.tsx:89` back to `[semantic, globalTokens]`
  - The gray tint test failed with `expected 1 to be 6`.
  - It also showed `expected '#8d8d8d' not to be '#8d8d8d'`.
  - All six gray tints collapsed to the same neutral value.

- Reverted `src/composer/codegen.ts`
  - `SAMPLE_TARIFF_NOTES` was imported from the wrong module.
  - Expected `../components/tariffs`, but got `../components/data`.

- Restored the typo in `molecules.css` while keeping it in `cssFiles`
  - The contract test failed with:
    `references unknown vars: ['--ev-card-selected-boder']`

- Restored the typo and removed `molecules.css` from `cssFiles`
  - The contract test passed.
  - This confirmed that leaving `molecules.css` out of `cssFiles` was what allowed #2 to pass.

I also verified #3 through the actual UI, not only with a test. I opened the composer, exported Station detail and downloaded the JSX. It produced the two imports from the correct modules.

Discovery and Active session stayed byte-identical. I also toggled the `Tariff footnotes` option and confirmed that the `../components/tariffs` import appeared and disappeared with the option.


## 5. Remaining risk


`npm test` is red on a clean checkout. The `library manifest > pack: volt` test and the Volt `css-contract` test take around 8 seconds, while Vitest has a 5000 ms default timeout.

I confirmed this is pre-existing by stashing my changes and running the tests on the clean `main` branch. I got the same result: 276 passed and 2 failed.

`ISSUE.md` says that `npm test` is green on the starter repository, but that was not true on my machine. The result seems to depend on how quickly the Volt pack's dynamic import finishes.

I did not change the timeout because `TASK.md` says not to weaken the tests.

For #4, the next thing I would check is whether a library switched into from another library actually renders differently from a freshly loaded version. I would compare screenshots of both states instead of only comparing the CSS variables. That would give stronger evidence about whether the reported issue exists.


## 6. How I directed the investigation

The turning point for #2 was when I checked the selected card in the browser. I first thought it was a CSS cascade problem and was going to change the cascade.

Instead, the live element showed `box-shadow: none`. This meant the shadow declaration itself was invalid, which pointed me to the undefined CSS variable. I found the typo in `--ev-card-selected-boder`.

I also compared the selected rule with the `:hover` rule and found that `transform: translateY(-2px)` was missing from the selected state.

Another thing that helped was re-breaking each fix and checking that the regression test failed.

This caught a problem in my first test for #1. My first test called `mergeEmitted` with a hardcoded `[GLOBAL_TOKENS, semantic]` order. Because I was giving the test the correct order myself, it passed even when `ThemeProvider` still had the wrong order.

I changed the test to render `ThemeProvider` and read `emitted` from the context. This tests the actual layer order used by the provider instead of testing a hardcoded order.


## 7. Test-suite audit

Answer the four questions in Part 2 of `TASK.md`.

**7a. How many of the 278 tests would fail if the thing they test were broken?**

About **153 of the original 278 tests** would fail. After my 4 new tests, this is **157 of 282**.

I used the Vitest JSON report and checked what each test actually asserts. **125 tests** only check `expect(html.length).toBeGreaterThan(0)`, so they only prove that rendering did not throw.

I also changed `StationListCard` so all variants rendered with the same class. **282/282 tests still passed**, showing that these tests would not catch that kind of behavior break.

So roughly **45% of the original suite cannot fail for the behavior they are meant to test**.

**7b. Which tests would you not trust, and why?**

- The **125 `renders ...` smoke tests**. They prove that rendering does not crash, which is useful, but they do not check what was actually rendered. They are still counted as component coverage.

- `css-contract.test.ts`. The assertions themselves are strong, but the test only checks the files in the manually maintained `cssFiles` array for each library. If a stylesheet is missing from that list, it is silently skipped. `README.md` says the test fails on "any CSS variable that no token emits", but the #2 investigation showed that this is only true for the CSS files it actually scans. The same typo failed when `molecules.css` was listed and passed when it was not.

- The **two timing-dependent tests** from Section 5. Their result depends on how quickly the Volt pack loads, so they can be green or red depending on machine speed.

**7c. Would the suite have caught each of the four bugs?** 

**#1 — No.** The tests used the correct layer order themselves, so they did not test the wrong order in `ThemeProvider`.

**#2 — No.** `molecules.css` was missing from `cssFiles`, so the CSS contract test never checked it. The smoke tests also did not check the selected card styling.

**#3 — No.** The codegen tests did not cover a screen where fixtures came from two different modules.

**#4 — No.** There was no test for switching between libraries, so cross-library theme state was not covered.

All four bugs passed the original green test suite.

**7d. One day to make this suite honest — what do you change first?**

First, I would make `cssFiles` automatic instead of maintaining the list manually. This would make sure new CSS files are included in the contract test and would prevent the type of problem we saw in #2.

Then I would improve the 125 smoke tests. Instead of only checking that rendering does not crash, I would check the rendered classes or use snapshots so the tests can detect when a component renders the wrong state.

I would not remove the smoke tests because checking that a component does not crash is still useful. But they should not be counted as full coverage if they cannot tell the difference between states like `selected` and `default`.