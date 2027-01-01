# Changelog

## [11.1.0](https://github.com/fasenderos/nodejs-order-book/compare/v11.0.0...v11.1.0) (2027-01-01)

### Bug Fixes

* keep the volume of a price level exact above 2^53 ([df6306e](https://github.com/fasenderos/nodejs-order-book/commit/df6306e1fac9bbabb0f53028af6e3226267294d1))
* reject invalid snapshot prices and avoid slow paths of Map ([9c5aa9f](https://github.com/fasenderos/nodejs-order-book/commit/9c5aa9f668f28625cdca21810cbdfdccca348440))

### Documentation

* update the throughput stated in the README ([3b0bb67](https://github.com/fasenderos/nodejs-order-book/commit/3b0bb67abe60e467f21fff4ee0fdb7136497707b))

### Performance Improvement

* make order removal constant time and cut allocations ([3e85865](https://github.com/fasenderos/nodejs-order-book/commit/3e85865fd87084aeccc6b42899b2ca117b95168d))

### Test

* add a simulation of realistic order flow ([7f38033](https://github.com/fasenderos/nodejs-order-book/commit/7f38033eb052c8b3927b4b51e25036f95b69f91a))
* count fills and rejected stops exactly in the simulation ([8e2f845](https://github.com/fasenderos/nodejs-order-book/commit/8e2f845be89c4b9c8d85793cd300232c32ab2475))

## [11.0.0](https://github.com/fasenderos/nodejs-order-book/compare/v10.2.3...v11.0.0) (2026-12-30)

### ⚠ BREAKING CHANGES

* Node.js 20 or later is required.
* sizes must be positive safe integers, in the smallest unit of
  the base currency.
* stop orders run after the submitted order, partial belongs to
  the submitted order, and order IDs are required and unique. Do not replay a
  journal written by an older version. See "Upgrading to v11" in the README.

### Features

* cancel pending stop orders by ID ([0fb3928](https://github.com/fasenderos/nodejs-order-book/commit/0fb392836c3f3440ab21cb2190b77123186f8f03))
* require integer sizes and Node.js 20 ([931b9ec](https://github.com/fasenderos/nodejs-order-book/commit/931b9ecaad704cfcb6200332114bab647856167a))

### Bug Fixes

* handle leftover OCO stops and reused IDs in old snapshots ([aa6605e](https://github.com/fasenderos/nodejs-order-book/commit/aa6605e2c4915051fb392cb2e917efd2bb80d853))
* journal every change to the book and restore lastOp on replay ([854d641](https://github.com/fasenderos/nodejs-order-book/commit/854d641af11b7345f0dde08e2dc1a8c7b611dc65))
* keep OCO legs consistent on entry, expiry and STP ([cb96b61](https://github.com/fasenderos/nodejs-order-book/commit/cb96b61f65a76b19658174540f3f35bc11d11a57))
* make modify atomic and keep accountId and the OCO link ([f971f71](https://github.com/fasenderos/nodejs-order-book/commit/f971f712f0080f8ba1349edfd9b12f2c8e449b64))
* rebuild the OCO link when restoring a snapshot ([a53d541](https://github.com/fasenderos/nodejs-order-book/commit/a53d541c3af6889c5d8b36588b752dde33db0aac))
* reject snapshots with two stops with the same ID ([ec807c5](https://github.com/fasenderos/nodejs-order-book/commit/ec807c580877545baac21013f4497780459969bd))
* require unique order IDs across resting and stop orders ([2e84701](https://github.com/fasenderos/nodejs-order-book/commit/2e84701e6f53985c298acfb03e1400ac84556c28))
* run triggered stops after the order and report each result ([b5d6192](https://github.com/fasenderos/nodejs-order-book/commit/b5d6192be5aeb7173046bdcdb21a5e3451559e6f))
* validate stpMode, stop-limit postOnly and OCO stop leg options ([ff8a3b5](https://github.com/fasenderos/nodejs-order-book/commit/ff8a3b5403196a716b79f5345e60c83b6ce7eae3))

### Documentation

* add design for order book bug fixes ([7e2f49e](https://github.com/fasenderos/nodejs-order-book/commit/7e2f49ebf5a214170039ef408f3f3f9bb81923f9))
* add implementation plan for order book bug fixes ([1f76ccb](https://github.com/fasenderos/nodejs-order-book/commit/1f76ccb4088461255abd14472e48bcd0a00e1a42))
* correct the upgrade and stop order notes ([dd58ff9](https://github.com/fasenderos/nodejs-order-book/commit/dd58ff926ea73c0e4c6477fe0345fbff15174ee6))
* document integer sizes, stop results and upgrade steps ([88a6830](https://github.com/fasenderos/nodejs-order-book/commit/88a6830e6d03db1e614b3606b4c8da84f2573466))
* explain which duplicate stops a restored snapshot keeps ([0c8baf2](https://github.com/fasenderos/nodejs-order-book/commit/0c8baf2cfd54413570a594f8b58c6ccf4c554490))
* remove the design and implementation plan ([b9d1ecf](https://github.com/fasenderos/nodejs-order-book/commit/b9d1ecf83baa5ba1fc5a52cdc6512f84ed608f04))

### Refactoring

* remove the unused StopQueue.removeFromHead ([7913e84](https://github.com/fasenderos/nodejs-order-book/commit/7913e84ce4718f6441ff17e8c9dca5226eaed537))

### Performance Improvement

* copy the options for the log only when journaling ([5e521e1](https://github.com/fasenderos/nodejs-order-book/commit/5e521e11b304c9b7349b4c542e933af76c06ee4a))
* make the ID map of a price level smaller ([e174725](https://github.com/fasenderos/nodejs-order-book/commit/e1747255aa0c7b46c73d617752a98ba7e3b1e6cd))

### Test

* add the mirror cases for stop direction and post-only modify ([b39af95](https://github.com/fasenderos/nodejs-order-book/commit/b39af9519353f5148bc0252a5c1614870a75d499))
* check order book invariants on random sequences ([3cd4873](https://github.com/fasenderos/nodejs-order-book/commit/3cd487388f878adce38dc92721184b635512dba1))
* count only completed events in the random sequences ([93d7f1a](https://github.com/fasenderos/nodejs-order-book/commit/93d7f1a72d70030a2930f46f992ece65594fd0f4))
* harden the random sequence checks ([dc19899](https://github.com/fasenderos/nodejs-order-book/commit/dc19899f4312f2af674d4f94f0ff2e15b2f17fe5))

## [10.2.3](https://github.com/fasenderos/nodejs-order-book/compare/v10.2.2...v10.2.3) (2026-12-30)

### Chore

* drop the engines field until v11 ([456db4b](https://github.com/fasenderos/nodejs-order-book/commit/456db4b37be874514751422f9d5e8a0e81386bab))
* remove the unused eslint tsconfig and state the Node.js versions for development ([ac05a78](https://github.com/fasenderos/nodejs-order-book/commit/ac05a7845a51c01514a32d93e1733731459368a6))
* update dev dependencies and Node.js versions ([f97fe85](https://github.com/fasenderos/nodejs-order-book/commit/f97fe851d7395ae64aebb69c6edf3a3c34439f37))

## [10.2.2](https://github.com/fasenderos/nodejs-order-book/compare/v10.2.1...v10.2.2) (2026-12-30)

### Bug Fixes

* cancel IOC remainder when its trade triggers a stop order ([1774d5a](https://github.com/fasenderos/nodejs-order-book/commit/1774d5a77ea889ad58d35419eab1b1ad69384a82)), closes [#607](https://github.com/fasenderos/nodejs-order-book/issues/607)

### Documentation

* credit reporter of the non-finite validation fix ([4783cca](https://github.com/fasenderos/nodejs-order-book/commit/4783cca916b2f734ed3ca532bfd0bce1e3ed00e4))

## [10.2.1](https://github.com/fasenderos/nodejs-order-book/compare/v10.1.1...v10.2.1) (2026-11-03)

### Security

* reject non-finite (`NaN`, `±Infinity`) prices, sizes and stop prices. Reported by M.Fahmi Pratama (https://github.com/FoGroup7)

### Bug Fixes

* keep FOK atomic when STP blocks the fill ([4486c52](https://github.com/fasenderos/nodejs-order-book/commit/4486c52aecdcaa1ebf80eaab2bb91b5ee3cd238a))
* keep OCO link and postOnly when restoring a snapshot ([498d965](https://github.com/fasenderos/nodejs-order-book/commit/498d96579056fe505f443df72e6d55881bfae795))
* persist marketPrice in snapshots ([e5945d2](https://github.com/fasenderos/nodejs-order-book/commit/e5945d2e525cd3a2a96aabca75086ada85e0821c))
* reject non-finite OCO stop price ([6a5c320](https://github.com/fasenderos/nodejs-order-book/commit/6a5c320f675268ef81be6252c9d53f560ec6254e))
* reject non-finite price, size and stop prices ([78c9ed6](https://github.com/fasenderos/nodejs-order-book/commit/78c9ed6e37f635f3081289c04ded1e96efcc7996))
* reject non-positive stop prices and ignore caller ocoStopPrice ([35d7a35](https://github.com/fasenderos/nodejs-order-book/commit/35d7a35643bb2ae456c315e4d1468037f018f80c))
* report unfilled quantityLeft when STP triggers mid-queue ([7f72a38](https://github.com/fasenderos/nodejs-order-book/commit/7f72a38bda04bb914a8f09a7bebd9c3b9a1ceba0))
* use truthiness in the FOK self-trade guard ([e3a2089](https://github.com/fasenderos/nodejs-order-book/commit/e3a20891a9fbf54c49f164fff6331a87e0827d4f))

### Chore

* remove dependabot ([1759968](https://github.com/fasenderos/nodejs-order-book/commit/17599685610342af8f4f6e5f493fd38e4ebb0d48))
* sync 10.2.0 release metadata to main ([da21c2f](https://github.com/fasenderos/nodejs-order-book/commit/da21c2ffa2a061bb170e818c64596b94ca1df1e9))

### Documentation

* add comprehensive explanation of order results ([d358973](https://github.com/fasenderos/nodejs-order-book/commit/d358973412900170aa8ceb3cb608e89513fd281a))
* improve readme ([083c64a](https://github.com/fasenderos/nodejs-order-book/commit/083c64a1c51c6d2323a4a89245475249d4cfd35f))
* remove wrong references ([53915dd](https://github.com/fasenderos/nodejs-order-book/commit/53915dd61dcf855d9748bbbf9ebe91a346c83145))

## [10.2.0](https://github.com/fasenderos/nodejs-order-book/compare/v10.1.1...v10.2.0) (2026-09-28)

### Bug Fixes

* keep FOK atomic when STP blocks the fill ([4486c52](https://github.com/fasenderos/nodejs-order-book/commit/4486c52aecdcaa1ebf80eaab2bb91b5ee3cd238a))
* report unfilled quantityLeft when STP triggers mid-queue ([7f72a38](https://github.com/fasenderos/nodejs-order-book/commit/7f72a38bda04bb914a8f09a7bebd9c3b9a1ceba0))
* use truthiness in the FOK self-trade guard ([e3a2089](https://github.com/fasenderos/nodejs-order-book/commit/e3a20891a9fbf54c49f164fff6331a87e0827d4f))

### Chore

* remove dependabot ([1759968](https://github.com/fasenderos/nodejs-order-book/commit/17599685610342af8f4f6e5f493fd38e4ebb0d48))

### Documentation

* add comprehensive explanation of order results ([d358973](https://github.com/fasenderos/nodejs-order-book/commit/d358973412900170aa8ceb3cb608e89513fd281a))
* improve readme ([083c64a](https://github.com/fasenderos/nodejs-order-book/commit/083c64a1c51c6d2323a4a89245475249d4cfd35f))
* remove wrong references ([53915dd](https://github.com/fasenderos/nodejs-order-book/commit/53915dd61dcf855d9748bbbf9ebe91a346c83145))

## [10.1.1](https://github.com/fasenderos/nodejs-order-book/compare/v10.1.0...v10.1.1) (2026-06-27)

## [10.1.0](https://github.com/fasenderos/nodejs-order-book/compare/v10.0.1...v10.1.0) (2026-06-27)

### Features

* add self trade prevention ([c745d06](https://github.com/fasenderos/nodejs-order-book/commit/c745d0651b1abec6db5b4cc239bdd8b4ccf769be))

### Chore

* **deps-dev:** bump @biomejs/biome from 2.3.1 to 2.3.2 ([db28011](https://github.com/fasenderos/nodejs-order-book/commit/db280112612cb4eb36e3de8482a7315d97d1d803))
* **deps-dev:** bump @biomejs/biome from 2.3.2 to 2.3.3 ([d5b2e1a](https://github.com/fasenderos/nodejs-order-book/commit/d5b2e1aa13f28922097eaa4bb8a918ee37103cc9))
* **deps-dev:** bump @biomejs/biome from 2.3.3 to 2.3.4 ([cbb37fa](https://github.com/fasenderos/nodejs-order-book/commit/cbb37faeddb5ed17efec4fc19a9193ace5160f49))
* **deps-dev:** bump @biomejs/biome from 2.3.4 to 2.3.5 ([1063c74](https://github.com/fasenderos/nodejs-order-book/commit/1063c7417c33de371dde29c6f14809a8c54c67f3))
* **deps-dev:** bump @biomejs/biome from 2.3.5 to 2.3.6 ([8f58121](https://github.com/fasenderos/nodejs-order-book/commit/8f58121152fbb6f35b91e793d883e1c34f66e8a9))
* **deps-dev:** bump @biomejs/biome from 2.3.6 to 2.3.7 ([e7466b2](https://github.com/fasenderos/nodejs-order-book/commit/e7466b2cb40d8c22bb2d37063e8cd5f4b53e9eff))
* **deps-dev:** bump @release-it/conventional-changelog ([65b7e39](https://github.com/fasenderos/nodejs-order-book/commit/65b7e3946d531a9399754f009143a32b471f6cd4))
* **deps-dev:** bump js-yaml from 4.1.0 to 4.1.1 ([c39e34d](https://github.com/fasenderos/nodejs-order-book/commit/c39e34d264df1efae568ceb671f74b5201cb50bc))
* **deps-dev:** bump release-it from 19.0.5 to 19.0.6 ([31be1c3](https://github.com/fasenderos/nodejs-order-book/commit/31be1c36042aaf440e63237ecf5372f461f51c4f))
* init opencode ([5e241ea](https://github.com/fasenderos/nodejs-order-book/commit/5e241eaec03b71541002071d3541d0d80a99dac5))
* update all dev dependencies ([888ff86](https://github.com/fasenderos/nodejs-order-book/commit/888ff867d36e8d34cb86dc84a83896243f6a6488))

### Documentation

* add missing link to STP on  README ([a3de4f8](https://github.com/fasenderos/nodejs-order-book/commit/a3de4f8333fe600f687f5fece6f8bc35ac5ae698))
* reorder README info ([dbc1b5c](https://github.com/fasenderos/nodejs-order-book/commit/dbc1b5c7274caeef0fe0d65f23e58a366a60a86d))

## <small>10.0.1 (2025-10-28)</small>

* style: export IOrder closes #536 ([691473a](https://github.com/fasenderos/nodejs-order-book/commit/691473a)), closes [#536](https://github.com/fasenderos/nodejs-order-book/issues/536)
* style: improve readme readability ([535fefc](https://github.com/fasenderos/nodejs-order-book/commit/535fefc))
* style: update biome and lint all project ([a0887fa](https://github.com/fasenderos/nodejs-order-book/commit/a0887fa))
* chore(deps-dev): bump @biomejs/biome from 2.1.2 to 2.1.3 ([1ca10e0](https://github.com/fasenderos/nodejs-order-book/commit/1ca10e0))
* chore(deps-dev): bump @biomejs/biome from 2.1.3 to 2.1.4 ([ae88956](https://github.com/fasenderos/nodejs-order-book/commit/ae88956))
* chore(deps-dev): bump @biomejs/biome from 2.1.4 to 2.2.0 ([3441264](https://github.com/fasenderos/nodejs-order-book/commit/3441264))
* chore(deps-dev): bump @biomejs/biome from 2.2.0 to 2.2.2 ([27ce7ab](https://github.com/fasenderos/nodejs-order-book/commit/27ce7ab))
* chore(deps-dev): bump @biomejs/biome from 2.2.2 to 2.2.3 ([ee927e5](https://github.com/fasenderos/nodejs-order-book/commit/ee927e5))
* chore(deps-dev): bump @biomejs/biome from 2.2.3 to 2.2.4 ([82c4a82](https://github.com/fasenderos/nodejs-order-book/commit/82c4a82))
* chore(deps-dev): bump @biomejs/biome from 2.2.4 to 2.2.5 ([7b5f206](https://github.com/fasenderos/nodejs-order-book/commit/7b5f206))
* chore(deps-dev): bump @biomejs/biome from 2.2.5 to 2.2.6 ([8108117](https://github.com/fasenderos/nodejs-order-book/commit/8108117))
* chore(deps-dev): bump @biomejs/biome from 2.2.6 to 2.2.7 ([d01e96f](https://github.com/fasenderos/nodejs-order-book/commit/d01e96f))
* chore(deps-dev): bump @biomejs/biome from 2.2.7 to 2.3.0 ([3bb3245](https://github.com/fasenderos/nodejs-order-book/commit/3bb3245))
* chore(deps-dev): bump @biomejs/biome from 2.3.0 to 2.3.1 ([9d8603d](https://github.com/fasenderos/nodejs-order-book/commit/9d8603d))
* chore(deps-dev): bump release-it from 19.0.4 to 19.0.5 ([8de1669](https://github.com/fasenderos/nodejs-order-book/commit/8de1669))
* chore(deps-dev): bump tsx from 4.20.3 to 4.20.4 ([36ffaf4](https://github.com/fasenderos/nodejs-order-book/commit/36ffaf4))
* chore(deps-dev): bump tsx from 4.20.4 to 4.20.5 ([fcbd5e3](https://github.com/fasenderos/nodejs-order-book/commit/fcbd5e3))
* chore(deps-dev): bump tsx from 4.20.5 to 4.20.6 ([0a4773f](https://github.com/fasenderos/nodejs-order-book/commit/0a4773f))

## 10.0.0 (2025-07-18)

* feat: remove experimental conditional orders flag ([96d864f](https://github.com/fasenderos/nodejs-order-book/commit/96d864f))

## <small>9.1.1 (2025-07-17)</small>

* chore: remove browser build ([a607627](https://github.com/fasenderos/nodejs-order-book/commit/a607627))
* chore: remove browser build ([f439f69](https://github.com/fasenderos/nodejs-order-book/commit/f439f69))
* chore(deps-dev): bump @biomejs/biome from 1.9.4 to 2.1.2 ([47151d7](https://github.com/fasenderos/nodejs-order-book/commit/47151d7))
* chore(deps-dev): bump @commitlint/cli from 19.6.1 to 19.7.1 ([e020b8d](https://github.com/fasenderos/nodejs-order-book/commit/e020b8d))
* chore(deps-dev): bump @commitlint/cli from 19.7.1 to 19.8.0 ([56c512f](https://github.com/fasenderos/nodejs-order-book/commit/56c512f))
* chore(deps-dev): bump @commitlint/cli from 19.8.0 to 19.8.1 ([41eb497](https://github.com/fasenderos/nodejs-order-book/commit/41eb497))
* chore(deps-dev): bump @commitlint/config-conventional ([30ec858](https://github.com/fasenderos/nodejs-order-book/commit/30ec858))
* chore(deps-dev): bump @commitlint/config-conventional ([8c2600c](https://github.com/fasenderos/nodejs-order-book/commit/8c2600c))
* chore(deps-dev): bump @commitlint/config-conventional ([460936d](https://github.com/fasenderos/nodejs-order-book/commit/460936d))
* chore(deps-dev): bump @release-it/conventional-changelog ([8740136](https://github.com/fasenderos/nodejs-order-book/commit/8740136))
* chore(deps-dev): bump elliptic from 6.6.0 to 6.6.1 ([8c98aee](https://github.com/fasenderos/nodejs-order-book/commit/8c98aee))
* chore(deps-dev): bump release-it and @release-it/conventional-changelog ([c64ba5e](https://github.com/fasenderos/nodejs-order-book/commit/c64ba5e))
* chore(deps-dev): bump release-it from 17.11.0 to 19.0.2 ([97b7208](https://github.com/fasenderos/nodejs-order-book/commit/97b7208))
* chore(deps-dev): bump release-it from 19.0.2 to 19.0.4 ([9320e49](https://github.com/fasenderos/nodejs-order-book/commit/9320e49))
* chore(deps-dev): bump ts-loader from 9.5.1 to 9.5.2 ([0739f6c](https://github.com/fasenderos/nodejs-order-book/commit/0739f6c))
* chore(deps-dev): bump tsx from 4.19.2 to 4.19.3 ([e361b8c](https://github.com/fasenderos/nodejs-order-book/commit/e361b8c))
* chore(deps-dev): bump tsx from 4.19.3 to 4.19.4 ([01532a5](https://github.com/fasenderos/nodejs-order-book/commit/01532a5))
* chore(deps-dev): bump tsx from 4.19.4 to 4.20.3 ([84dd5df](https://github.com/fasenderos/nodejs-order-book/commit/84dd5df))
* chore(deps-dev): bump typescript from 5.7.2 to 5.7.3 ([c0464fe](https://github.com/fasenderos/nodejs-order-book/commit/c0464fe))
* chore(deps-dev): bump typescript from 5.7.3 to 5.8.2 ([79e9c93](https://github.com/fasenderos/nodejs-order-book/commit/79e9c93))
* chore(deps-dev): bump typescript from 5.8.2 to 5.8.3 ([3eb30be](https://github.com/fasenderos/nodejs-order-book/commit/3eb30be))
* chore(deps-dev): bump webpack from 5.97.1 to 5.98.0 ([d48f446](https://github.com/fasenderos/nodejs-order-book/commit/d48f446))
* chore(deps-dev): bump webpack from 5.98.0 to 5.99.0 ([b21f7c2](https://github.com/fasenderos/nodejs-order-book/commit/b21f7c2))
* chore(deps-dev): bump webpack from 5.99.0 to 5.99.3 ([ff9abaf](https://github.com/fasenderos/nodejs-order-book/commit/ff9abaf))
* chore(deps-dev): bump webpack from 5.99.3 to 5.99.5 ([d36787c](https://github.com/fasenderos/nodejs-order-book/commit/d36787c))
* chore(deps-dev): bump webpack from 5.99.5 to 5.99.6 ([d09eb21](https://github.com/fasenderos/nodejs-order-book/commit/d09eb21))
* chore(deps-dev): bump webpack from 5.99.6 to 5.99.7 ([dc91e8c](https://github.com/fasenderos/nodejs-order-book/commit/dc91e8c))
* chore(deps-dev): bump webpack from 5.99.7 to 5.99.8 ([8cf3e18](https://github.com/fasenderos/nodejs-order-book/commit/8cf3e18))
* chore(deps-dev): bump webpack-cli from 5.1.4 to 6.0.1 ([1dc0284](https://github.com/fasenderos/nodejs-order-book/commit/1dc0284))

## 9.1.0 (2025-01-07)

* docs: snapshot with stopbook ([c48ae23](https://github.com/fasenderos/nodejs-order-book/commit/c48ae23))
* test: stopbook in snapshot ([367d6fb](https://github.com/fasenderos/nodejs-order-book/commit/367d6fb))
* feat: add stopbook on snapshot ([176fa5e](https://github.com/fasenderos/nodejs-order-book/commit/176fa5e))

## 9.0.0 (2025-01-07)

* docs: center align project description [skip ci] ([5053024](https://github.com/fasenderos/nodejs-order-book/commit/5053024))
* docs: center align project description [skip ci] ([f6de4b0](https://github.com/fasenderos/nodejs-order-book/commit/f6de4b0))
* docs: fix table of contents title [skip ci] ([b4bb3b5](https://github.com/fasenderos/nodejs-order-book/commit/b4bb3b5))
* docs: restore go orderbook credit [skip ci] ([8ffe88c](https://github.com/fasenderos/nodejs-order-book/commit/8ffe88c))
* docs: update readme ([2e905e3](https://github.com/fasenderos/nodejs-order-book/commit/2e905e3))
* docs: update security policy ([1695979](https://github.com/fasenderos/nodejs-order-book/commit/1695979))
* feat: order now will be returned as object ([df68dd6](https://github.com/fasenderos/nodejs-order-book/commit/df68dd6))
* chore(deps-dev): bump @biomejs/biome from 1.8.3 to 1.9.0 ([97f07c3](https://github.com/fasenderos/nodejs-order-book/commit/97f07c3))
* chore(deps-dev): bump @biomejs/biome from 1.9.0 to 1.9.1 ([bf288ba](https://github.com/fasenderos/nodejs-order-book/commit/bf288ba))
* chore(deps-dev): bump @biomejs/biome from 1.9.1 to 1.9.2 ([88cae7f](https://github.com/fasenderos/nodejs-order-book/commit/88cae7f))
* chore(deps-dev): bump @biomejs/biome from 1.9.2 to 1.9.3 ([7ea7ca1](https://github.com/fasenderos/nodejs-order-book/commit/7ea7ca1))
* chore(deps-dev): bump @biomejs/biome from 1.9.3 to 1.9.4 ([25ba3ac](https://github.com/fasenderos/nodejs-order-book/commit/25ba3ac))
* chore(deps-dev): bump @commitlint/cli from 19.4.1 to 19.5.0 ([406baa3](https://github.com/fasenderos/nodejs-order-book/commit/406baa3))
* chore(deps-dev): bump @commitlint/cli from 19.5.0 to 19.6.0 ([fd82210](https://github.com/fasenderos/nodejs-order-book/commit/fd82210))
* chore(deps-dev): bump @commitlint/cli from 19.6.0 to 19.6.1 ([3bf1cad](https://github.com/fasenderos/nodejs-order-book/commit/3bf1cad))
* chore(deps-dev): bump @commitlint/config-conventional ([778a2bc](https://github.com/fasenderos/nodejs-order-book/commit/778a2bc))
* chore(deps-dev): bump @commitlint/config-conventional ([f4d1312](https://github.com/fasenderos/nodejs-order-book/commit/f4d1312))
* chore(deps-dev): bump @release-it/conventional-changelog ([50ddb5e](https://github.com/fasenderos/nodejs-order-book/commit/50ddb5e))
* chore(deps-dev): bump @release-it/conventional-changelog ([ed0731d](https://github.com/fasenderos/nodejs-order-book/commit/ed0731d))
* chore(deps-dev): bump @release-it/conventional-changelog ([ca08f88](https://github.com/fasenderos/nodejs-order-book/commit/ca08f88))
* chore(deps-dev): bump @release-it/conventional-changelog ([40de741](https://github.com/fasenderos/nodejs-order-book/commit/40de741))
* chore(deps-dev): bump @release-it/conventional-changelog ([a92e255](https://github.com/fasenderos/nodejs-order-book/commit/a92e255))
* chore(deps-dev): bump c8 from 10.1.2 to 10.1.3 ([756c0b4](https://github.com/fasenderos/nodejs-order-book/commit/756c0b4))
* chore(deps-dev): bump crypto-browserify from 3.12.0 to 3.12.1 ([19e785f](https://github.com/fasenderos/nodejs-order-book/commit/19e785f))
* chore(deps-dev): bump elliptic from 6.5.7 to 6.6.0 ([d314493](https://github.com/fasenderos/nodejs-order-book/commit/d314493))
* chore(deps-dev): bump husky from 9.1.5 to 9.1.6 ([3af1305](https://github.com/fasenderos/nodejs-order-book/commit/3af1305))
* chore(deps-dev): bump husky from 9.1.6 to 9.1.7 ([dcd9ac2](https://github.com/fasenderos/nodejs-order-book/commit/dcd9ac2))
* chore(deps-dev): bump release-it from 17.10.0 to 17.11.0 ([3ffe14e](https://github.com/fasenderos/nodejs-order-book/commit/3ffe14e))
* chore(deps-dev): bump release-it from 17.6.0 to 17.7.0 ([8883517](https://github.com/fasenderos/nodejs-order-book/commit/8883517))
* chore(deps-dev): bump release-it from 17.7.0 to 17.8.2 ([4d4d0b4](https://github.com/fasenderos/nodejs-order-book/commit/4d4d0b4))
* chore(deps-dev): bump release-it from 17.8.2 to 17.9.0 ([442499d](https://github.com/fasenderos/nodejs-order-book/commit/442499d))
* chore(deps-dev): bump release-it from 17.9.0 to 17.10.0 ([afc0033](https://github.com/fasenderos/nodejs-order-book/commit/afc0033))
* chore(deps-dev): bump tsx from 4.19.0 to 4.19.1 ([d82fae9](https://github.com/fasenderos/nodejs-order-book/commit/d82fae9))
* chore(deps-dev): bump tsx from 4.19.1 to 4.19.2 ([c4d5ffc](https://github.com/fasenderos/nodejs-order-book/commit/c4d5ffc))
* chore(deps-dev): bump typescript from 5.5.4 to 5.6.2 ([97a46d4](https://github.com/fasenderos/nodejs-order-book/commit/97a46d4))
* chore(deps-dev): bump typescript from 5.6.2 to 5.6.3 ([693a13d](https://github.com/fasenderos/nodejs-order-book/commit/693a13d))
* chore(deps-dev): bump typescript from 5.6.3 to 5.7.2 ([f4fe437](https://github.com/fasenderos/nodejs-order-book/commit/f4fe437))
* chore(deps-dev): bump webpack from 5.94.0 to 5.95.0 ([71948e9](https://github.com/fasenderos/nodejs-order-book/commit/71948e9))
* chore(deps-dev): bump webpack from 5.95.0 to 5.96.1 ([c30259c](https://github.com/fasenderos/nodejs-order-book/commit/c30259c))
* chore(deps-dev): bump webpack from 5.96.1 to 5.97.0 ([6117da6](https://github.com/fasenderos/nodejs-order-book/commit/6117da6))
* chore(deps-dev): bump webpack from 5.97.0 to 5.97.1 ([d4ac2bf](https://github.com/fasenderos/nodejs-order-book/commit/d4ac2bf))

## [8.1.0](https://github.com/fasenderos/nodejs-order-book/compare/v8.0.1...v8.1.0) (2024-08-31)


### Features

* add journal log for conditional orders ([ca140c1](https://github.com/fasenderos/nodejs-order-book/commit/ca140c1e70e3c5d59035248f727455fe168867d9))
* remove deprecated signatures ([2833a0f](https://github.com/fasenderos/nodejs-order-book/commit/2833a0f45777bdf434eb3f16b089f9c37fd9888b))


### Chore

* **deps-dev:** bump @commitlint/cli from 19.4.0 to 19.4.1 ([404d083](https://github.com/fasenderos/nodejs-order-book/commit/404d0835197eba5d985c9f11c3b19f998c1aac9d))
* **deps-dev:** bump @commitlint/config-conventional ([e862e60](https://github.com/fasenderos/nodejs-order-book/commit/e862e60fda490f963465fe4f39bb0b156db7d5f3))
* **deps-dev:** bump elliptic from 6.5.6 to 6.5.7 ([2bb9cbf](https://github.com/fasenderos/nodejs-order-book/commit/2bb9cbf3198c2e7e39adbbfeb8fdf1e53dda9bc9))
* **deps-dev:** bump husky from 9.1.4 to 9.1.5 ([7af8e01](https://github.com/fasenderos/nodejs-order-book/commit/7af8e01af725fa186dca007551f9d12c58b2f48f))
* **deps-dev:** bump tsx from 4.17.0 to 4.18.0 ([768ec99](https://github.com/fasenderos/nodejs-order-book/commit/768ec99584cb347d635c77f2c32a98afaacc7ddf))
* **deps-dev:** bump tsx from 4.18.0 to 4.19.0 ([cb1d529](https://github.com/fasenderos/nodejs-order-book/commit/cb1d529ad4e26962bd36d8b406a53bae086a28d1))
* **deps-dev:** bump webpack from 5.93.0 to 5.94.0 ([f1bbf28](https://github.com/fasenderos/nodejs-order-book/commit/f1bbf288855771dfa78951bd815a0228981703fc))


### Documentation

* add section "Table of Contents" ([e6ddd2a](https://github.com/fasenderos/nodejs-order-book/commit/e6ddd2a55f7b36b7d634d5a1048d26608eb96e59))
* fix coverage badge [skip ci] ([c224515](https://github.com/fasenderos/nodejs-order-book/commit/c224515c9b70374412727fbb7af95ecfb5d59af8))
* fix coverage badge [skip ci] ([41eb9c2](https://github.com/fasenderos/nodejs-order-book/commit/41eb9c24675bf0a11b4a6035560727ba668cbe55))
* update author [skip ci] ([1ec4ff2](https://github.com/fasenderos/nodejs-order-book/commit/1ec4ff2aeb58278dce19ff6943c3b1ab02df9722))
* update package keywords [skip ci] ([f5b50e6](https://github.com/fasenderos/nodejs-order-book/commit/f5b50e63a9ebb698d4b37f261bde5769e3c71d0c))


### Performance Improvement

* refactor market and limit journaling ([9fc263a](https://github.com/fasenderos/nodejs-order-book/commit/9fc263a0828caf0221432167e9347f4d46a25887))

## [8.0.1](https://github.com/fasenderos/nodejs-order-book/compare/v8.0.0...v8.0.1) (2024-08-08)


### Documentation

* package name ([7d7e5d1](https://github.com/fasenderos/nodejs-order-book/commit/7d7e5d184219aa6f5f99b557c74a319de35a7f3e))

## [8.0.0](https://github.com/fasenderos/nodejs-order-book/compare/v7.0.2...v8.0.0) (2024-08-08)


### ⚠ BREAKING CHANGES

* new package name `nodejs-order-book`

### Chore

* **deps-dev:** bump @commitlint/cli from 19.3.0 to 19.4.0 ([32803c0](https://github.com/fasenderos/nodejs-order-book/commit/32803c07537d491686386b538bdf49482cc655e1))
* **deps-dev:** bump tsx from 4.16.5 to 4.17.0 ([bd04e06](https://github.com/fasenderos/nodejs-order-book/commit/bd04e063b318d3c8f716eab1c0511926bfbe0bcb))
* rename package ([0d6a5da](https://github.com/fasenderos/nodejs-order-book/commit/0d6a5da63467ffcb696aeab660b8180772bbecfc))


### Documentation

* add pnpm installation ([54f5a57](https://github.com/fasenderos/nodejs-order-book/commit/54f5a5762f120819eb647074500fdc161194e5fd))
* udpate project description ([59a984f](https://github.com/fasenderos/nodejs-order-book/commit/59a984f2265d1be677a053140ebe05365eeb7006))
* udpate project description ([ec02069](https://github.com/fasenderos/nodejs-order-book/commit/ec02069aea873e832f1015372c13bb11ae9e1956))


### Test

* c8 coverage reportern ([0abb8b4](https://github.com/fasenderos/nodejs-order-book/commit/0abb8b4a7d30afdee49bec5a26561f02bda8ac28))
* fix codecov lcov.info path ([7dc1d13](https://github.com/fasenderos/nodejs-order-book/commit/7dc1d137d7df0085ca325c77dc71d843959d745d))

## [7.0.2](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v7.0.1...v7.0.2) (2024-08-06)


### Test

* remove matrix on windows ([f81ddd8](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/f81ddd836ed2aa2eaaf3e912098805e29625667f))
* replace tap with the built-in node test runner ([a61baad](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/a61baad242151a9cbc3f4eb9785274ffa63e9028))

## [7.0.1](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v7.0.0...v7.0.1) (2024-08-02)


### Features

* add error codes ([5a538d5](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/5a538d59160e608cb7bffb245295a5543a8aacb3))
* add postOnly option on deprecated createOrder signature ([e1b5825](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/e1b5825e6f061e7cfc5c99800f564879cb84862e))


### Documentation

* improve post-only documentation ([1383eef](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/1383eef5a7b8797f3c0998bff01b5f870508c642))

## [7.0.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v6.1.1...v7.0.0) (2024-08-02)


### ⚠ BREAKING CHANGES

* - The `isMaker` property has been removed from the limit order object.
- New properties `takerQty` and `makerQty` have been added to the limit order objecct.

### Features

* add postOnly limit order option ([4dd8d69](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/4dd8d693c84cd6ebb5285f8f5be84864bcb8f001))
* taker and maker support + fix origSize on limit order ([74f5907](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/74f59077913a25c7ff742c0a0e3a1f87f3799191))


### Documentation

* add postOnly documentation ([a9758cf](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/a9758cf66c0520b42ce4ea612838a3b3b10b1d91))
* fix link in readme ([def26de](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/def26dedc4f8c33bf4629fe7bdcac3496836fb7b))
* fix link in readme ([663f9b2](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/663f9b2f2e513b48d119e6fb3c0eb652b4a08417))
* fix link in readme ([c32bed1](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/c32bed12594e5e3ed691de8b78f4d74fb0379885))


### Refactoring

* custom error factory ([e99766e](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/e99766e79c372276adbca90db37a36a87a47bcd7))

## [6.1.1](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v6.1.0...v6.1.1) (2024-08-01)


### Chore

* **deps-dev:** bump @commitlint/config-conventional ([ef84160](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/ef84160c64203943f383d20b8b43b81342731a02))
* **deps-dev:** bump tap from 19.2.5 to 21.0.0 ([d759984](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/d759984f18827b617320341e4d0373d4aa6df2bd))


### Documentation

* improved visibility of experimental features ([6a7efb8](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/6a7efb82d251994697ed1785732205216cb61185))

## [6.1.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v6.1.0-beta.1...v6.1.0) (2024-08-01)


### Features

* new experimentalConditionalOrders order book option ([55d3e11](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/55d3e11b4b486391c4f9f4647d90d14af3712623))


### Chore

* **deps-dev:** bump husky from 9.1.1 to 9.1.2 ([282843a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/282843ac5aa18f1875e0f0c3c189557910cfd0f8))
* **deps-dev:** bump husky from 9.1.2 to 9.1.3 ([5f82ba5](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/5f82ba5e732987ac05315822002291461ffb966b))
* **deps-dev:** bump husky from 9.1.3 to 9.1.4 ([5d5fbc5](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/5d5fbc5d30ec809b041580b02e2ed30b4ed6a219))
* **deps-dev:** bump typescript from 5.5.3 to 5.5.4 ([809a7ab](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/809a7abb3beef55ee034d1b07ba26e4ffdabf674))


### Documentation

* update readme ([95dcf42](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/95dcf429f05defcdf5ad45b2877fc10311fc7041))

## [6.1.0-beta.1](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v6.1.0-beta.0...v6.1.0-beta.1) (2024-07-28)


### Features

* add support for OCO orders ([5b19318](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/5b193185b5e32ba6d0ad9d0853876708e3c3e23c))


### Bug Fixes

* use new signatures in benchmark script ([313aefe](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/313aefe3cebef6dd9876e7b9828cdfc54db33f1a))


### Chore

* update husky script ([2e7dd67](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/2e7dd678975974a90ebb2921193b6c24b152d67e))


### Documentation

* add stop limit and stop market documentations ([41ef939](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/41ef939d172ea7f1a93e1e481f1dcffcbca55640))


### Refactoring

* improve code readability on cancelOrder ([9f062c4](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/9f062c44d9d490e872c4f8c16287a7140fd1481c))

## [6.1.0-beta.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v5.0.0...v6.1.0-beta.0) (2024-07-22)


### Features

* add getter for market price ([9f4b315](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/9f4b315fac7b94325fa4f13bc6eb7d30afee2058))
* add support for stop limit and stop market order ([92f9441](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/92f9441b18593073b146cbe1456d77f8d06e1e20))
* refactor limit and market options ([794c71a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/794c71ac4c3eda212cb11b36c32b5f9f60c99caa))


### Chore

* **deps-dev:** bump @commitlint/cli from 18.6.1 to 19.3.0 ([8695b5b](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/8695b5b4ec49d60d4fb1c00aa55968402ebc7ac2))
* **deps-dev:** bump husky from 9.0.11 to 9.1.0 ([c8da2e2](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/c8da2e202bd0782a656e430c02e0925b547e7f9d))
* **deps-dev:** bump husky from 9.1.0 to 9.1.1 ([47bb2f8](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/47bb2f8225fb66d01632f635b04165de06467713))
* **deps-dev:** bump release-it from 17.3.0 to 17.4.0 ([ec5349b](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/ec5349b6521a28e65026209a3e18f7cf72ceb92a))
* **deps-dev:** bump release-it from 17.4.0 to 17.4.1 ([beac954](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/beac954283422f539c13d1ec4735e13dd028b3bd))
* **deps-dev:** bump release-it from 17.4.1 to 17.4.2 ([ddad1df](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/ddad1df79fe300b44b8c350b1a8daa12fd8e1187))
* **deps-dev:** bump release-it from 17.4.2 to 17.5.0 ([4d8f10e](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/4d8f10e0fa30e85a50b93a4a2466a1e9e4441580))
* **deps-dev:** bump release-it from 17.5.0 to 17.6.0 ([a6f7ba3](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/a6f7ba3758150131b5a1f39fb9919ef380b7fb06))
* **deps-dev:** bump tap from 18.7.3 to 19.2.5 ([f09af63](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/f09af6399c83a7a6880802bc72514ad29364ba8b))
* **deps-dev:** bump typescript from 5.4.5 to 5.5.2 ([999dfca](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/999dfcaec02be747731b16c109b310269599cd23))
* **deps-dev:** bump typescript from 5.5.2 to 5.5.3 ([8402f83](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/8402f83b4f98924c26ed69f39aab75c625426529))
* **deps-dev:** bump webpack from 5.92.1 to 5.93.0 ([8468d06](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/8468d066a61201364fb4cb18723a2af1fc9b271e))
* **release:** hft-limit-nodejs-order-book@5.1.0-beta.0 ([770721b](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/770721b06d75c9255827e3bc06ce570c953986da))


### Documentation

* fix snapshot example ([073ca07](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/073ca075ce673959808932f4adc26629b9641535))
* improve snapshot and journal documentation ([3ba2d05](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/3ba2d057ed14f979a287508434e3f7c83725b119))
* new features snapshot and journaling ([442dc43](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/442dc4314e637632554369e8e4af0a425b591a82))
* update new signatures method + add stop limit and stop market ([96408a0](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/96408a05b988b8597168e1b2c99b5e45fc88204d))


### Test

* add test for stop limit and stop market order ([47e6f5e](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/47e6f5e9deaaf4ade4289955ef456884f53d506e))

## [5.0.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v4.0.0...v5.0.0) (2024-06-19)


### Features

* add enableJournaling option and replayJournal functionality ([f451c50](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/f451c5077df72fabbca4526f26bf750668348fdd))
* avoid restoring same order twice ([483eef9](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/483eef928a81d60eafdfa75961e709bb4ce7df0e))
* snapshot and restore functionality + add origSize to Order ([7d09059](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/7d0905976d3b118e35fba31e4923b6a6ea4d219a))


### Chore

* **deps-dev:** bump @commitlint/cli from 18.6.0 to 18.6.1 ([f8193db](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/f8193db3f50eec2d1a70a742b1e106c4dee9d6d2))
* **deps-dev:** bump @commitlint/config-conventional ([f4745e6](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/f4745e67b7766c10c31c271ae911777fe7b6c54b))
* **deps-dev:** bump @commitlint/config-conventional ([7972796](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/797279684b1af3799e01d8c25b5c9bd5c7572d36))
* **deps-dev:** bump braces from 3.0.2 to 3.0.3 ([7231418](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/72314189c4b067502f017a7b52c0bd1d5d0f3196))
* **deps-dev:** bump husky from 9.0.10 to 9.0.11 ([67041f9](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/67041f9d1cea29f2bca233cc5077a551f0170a14))
* **deps-dev:** bump husky from 9.0.6 to 9.0.7 ([31e04c6](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/31e04c631af549b68416decda39112d77f6215e9))
* **deps-dev:** bump husky from 9.0.7 to 9.0.10 ([3313c37](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/3313c37bd8c106673efe08a85dd6f696efed927d))
* **deps-dev:** bump ip from 2.0.0 to 2.0.1 ([1920277](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/192027787c5aef9b3b0419fdae4b364379d44178))
* **deps-dev:** bump release-it from 17.0.3 to 17.0.5 ([886630e](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/886630e29a65f2dd15d85c8ed87ccb9066431152))
* **deps-dev:** bump release-it from 17.0.5 to 17.1.1 ([5dd483a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/5dd483a2093dcd370567276e3c2650709dd32912))
* **deps-dev:** bump release-it from 17.1.1 to 17.2.0 ([fae5e69](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/fae5e69ecc9b9bfe6606f4a5ef7fd4591ec8fac4))
* **deps-dev:** bump release-it from 17.2.0 to 17.2.1 ([4a98f82](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/4a98f82494cca909cc8f512482d240b44700fdcf))
* **deps-dev:** bump release-it from 17.2.1 to 17.3.0 ([75a65f8](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/75a65f8329dc1a410d5c639e5a19f687d7d9c77a))
* **deps-dev:** bump tap from 18.7.0 to 18.7.1 ([03d1588](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/03d1588f89389300cd1e673d9efa246da7f71d01))
* **deps-dev:** bump tap from 18.7.1 to 18.7.2 ([dc871c0](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/dc871c090c2ce471b56da92b7b012f779db03860))
* **deps-dev:** bump tap from 18.7.2 to 18.7.3 ([b0ec86d](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/b0ec86d0ae31c4bc573a7ef9ab165c1481e2ee20))
* **deps-dev:** bump typescript from 5.3.3 to 5.4.2 ([4cec012](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/4cec012d271d6e429f67cb24e2ff983010cfa2b6))
* **deps-dev:** bump typescript from 5.4.2 to 5.4.3 ([075fd42](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/075fd421ab1641e1c13d9f6a5c98741f5939a30d))
* **deps-dev:** bump typescript from 5.4.3 to 5.4.4 ([9b2918a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/9b2918a1d93c8e5aaac1f0b14251f46a6fb08fa6))
* **deps-dev:** bump typescript from 5.4.4 to 5.4.5 ([a639640](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/a63964014cea3e5d8b6782d68de980135e111af8))
* **deps-dev:** bump webpack from 5.90.0 to 5.90.1 ([68efd0a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/68efd0a62483fd6b79f7b4ce64ce87f5ca188a44))
* **deps-dev:** bump webpack from 5.90.1 to 5.90.2 ([1387ff2](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/1387ff24315e9a67b6e3358f61aaaa2e385664e2))
* **deps-dev:** bump webpack from 5.90.2 to 5.90.3 ([0ce68d3](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/0ce68d3a084bf92ddda74ae8de29e09515a78752))
* **deps-dev:** bump webpack from 5.90.3 to 5.91.0 ([b3cbc36](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/b3cbc36ac38dc65976d8ebdb4fc5392c1f21d2ad))
* **deps-dev:** bump webpack from 5.91.0 to 5.92.0 ([7659d4a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/7659d4ad579b3c5499d0b3ce2d924d60e4024828))
* **deps-dev:** bump webpack from 5.92.0 to 5.92.1 ([f6018fa](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/f6018faf77c8a004fde5a8bffc8951b8787b25a7))
* **deps-dev:** bump ws from 8.17.0 to 8.17.1 ([a0cfe03](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/a0cfe03f225975b05625e27153403911264eb413))


### Documentation

* documented new journal and snapshot features ([60f9434](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/60f9434172395223ef745a3753c6527507cef1cc))
* improve documentation with better examples ([80bfbca](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/80bfbcacb95a86ad96b0c9a4ba487e8928f7aaef))

## [4.0.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v3.0.0...v4.0.0) (2024-01-27)


### Bug Fixes

* modify size under the price-time-priority ([32cfe04](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/32cfe047070bc4cfd8f3f6c2b8512866a90b7512)), closes [#336](https://github.com/fasenderos/hft-limit-nodejs-order-book/issues/336)


### Chore

* **deps-dev:** bump husky from 8.0.3 to 9.0.6 ([a39deda](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/a39deda622c7c6d9cee650c32ee053144a9d192c))
* **deps-dev:** bump tap from 18.6.1 to 18.7.0 ([b8eb10e](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/b8eb10edfa34760bd1bd45b19008d4dfb434af8f))


### Test

* modify order now return IProcessOrder ([838234b](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/838234b53f4f63510f84943735e09d891f15fdf1))

## [3.0.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.3.5...v3.0.0) (2024-01-26)


### ⚠ BREAKING CHANGES

* modify order price that cross the market price

### Bug Fixes

* modify order price that cross the market price ([32413ae](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/32413ae174f56edcaafa2263773f2a6cc66e66f9)), closes [#336](https://github.com/fasenderos/hft-limit-nodejs-order-book/issues/336)
* uinqueID -> uniqueID ([3868529](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/3868529ef070abb65376f7f69e48f1b9b0540c20))


### Chore

* **deps-dev:** bump @commitlint/cli from 17.7.1 to 17.7.2 ([d16ea04](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/d16ea04472664bc686335665f5932a0997051e58))
* **deps-dev:** bump @commitlint/cli from 17.7.2 to 17.8.0 ([e7b2058](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/e7b2058907369c5a193081c73c1280e68b79486a))
* **deps-dev:** bump @commitlint/cli from 17.8.0 to 18.5.0 ([1612715](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/161271589bea823bee063e18b6326902ff006142))
* **deps-dev:** bump @commitlint/cli from 18.5.0 to 18.6.0 ([cbda5fd](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/cbda5fdf30d85586b3ccb15e5bdb776ee881805e))
* **deps-dev:** bump @commitlint/config-conventional ([1bc900e](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/1bc900e070f5b7aef1187ff27b8107d07e95bf11))
* **deps-dev:** bump @commitlint/config-conventional ([860278a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/860278ab24a3c8b0cc873a2cc5cf70017024f4e6))
* **deps-dev:** bump @commitlint/config-conventional ([ab2a574](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/ab2a574e40831ef09efe6b6e80b8c9599cefd8b6))
* **deps-dev:** bump @release-it/conventional-changelog ([15225bd](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/15225bd0f47c16c61eaab6675d663ccf9a4a43f5))
* **deps-dev:** bump @release-it/conventional-changelog ([398e465](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/398e465b010711c8021213c8aedd1637e4d5e7e9))
* **deps-dev:** bump @types/functional-red-black-tree ([207416a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/207416a3ae5d12e8ee15b405c25815fb1289b04c))
* **deps-dev:** bump @types/functional-red-black-tree ([3ca4f99](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/3ca4f99cdead19663258ca8310ddf90055c262da))
* **deps-dev:** bump @types/tap from 15.0.8 to 15.0.9 ([07be7ba](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/07be7bacb8cfeddaab385b765d7234ef4268552d))
* **deps-dev:** bump release-it and @release-it/conventional-changelog ([00976a8](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/00976a8e09caf41a9fad1dcb65e5cf692b4ce6d0))
* **deps-dev:** bump release-it from 16.1.5 to 16.2.0 ([e31a216](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/e31a2168ff11555e7e89338b666cacdeb3aac041))
* **deps-dev:** bump release-it from 16.2.0 to 16.2.1 ([d6745d2](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/d6745d296fbc86cd557c4282c498120421f5ae1e))
* **deps-dev:** bump release-it from 16.2.1 to 16.3.0 ([952ceb9](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/952ceb925ab862fb5ec6d642d53516b3058157e4))
* **deps-dev:** bump ts-loader from 9.4.4 to 9.5.0 ([c43647f](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/c43647f99056ead8b34cf0e76b06ea5179ebae55))
* **deps-dev:** bump ts-loader from 9.5.0 to 9.5.1 ([bba4126](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/bba4126f009546b8dbc4ea461772caa3369c649a))
* **deps-dev:** bump ts-node from 10.9.1 to 10.9.2 ([654ed04](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/654ed0438a626ea4f5b9202c971c42bdaa73c44f))
* **deps-dev:** bump typescript from 5.1.6 to 5.2.2 ([2f9f4a8](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/2f9f4a83a2d8987f01727c57c6370fb595d7f5a7))
* **deps-dev:** bump typescript from 5.2.2 to 5.3.3 ([ed4e996](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/ed4e996bbc521fe9827126d6a859b627d5c7f3e5))
* **deps-dev:** bump webpack from 5.88.2 to 5.89.0 ([df98376](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/df98376e15975ac0650742152750ae0e82d21cce))
* **deps-dev:** bump webpack from 5.89.0 to 5.90.0 ([6783c66](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/6783c66ffd89f5a7cc15cdb531de68619e0e6a6a))
* **deps:** bump bignumber.js from 9.1.1 to 9.1.2 ([929acfb](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/929acfbd8ae889bc128e91bd7df23dec513ccc13))


### Documentation

* fix typo ([96f0caa](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/96f0caa022aa1e26f5758c967e5e2aeae08dcd27))
* update donations section on readme ([5e5387c](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/5e5387cf32c01d36575a9b4ea57a335c62b8acbb))


### Test

* lcov report for tap v18 ([da03e9a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/da03e9a4fc04c6e8f301b055a3a15220391b7b56))
* update tap to v18.6.1 ([da31da4](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/da31da41a28b139fc589df9d823ddcf16230b5d2))

## [2.3.5](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.3.4...v2.3.5) (2023-08-22)


### Chore

* disable npm publish by release-it ([739e88a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/739e88a782a3017b18cdad3092ca943bb9e2a03c))

## [2.3.4](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.3.3...v2.3.4) (2023-08-22)


### Chore

* **deps:** replace standard-version with release-it ([6368cab](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/6368cab5d35de229e7b322220370eeb9dc62ab89))
* optional size or price on order update ([148f050](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/148f050f8cd77a37033b7e7746d3a5c72b2aee2a))


### Documentation

* recreate changelog with release-it conventionalcommits ([5068e84](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/5068e84558820547dbd95b1a37ff52d4fd45def8))


### Test

* minimum coverage 95 ([7ac655d](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/7ac655d349f196d1379b1a7a51e5cf4d7ed0a02f))

## [2.3.3](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.3.2...v2.3.3) (2023-08-19)


### Performance Improvements

* improve order types and comment ([cd8e97a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/cd8e97a4bd91ba83993372f36006d6fb41e21b4c))

## [2.3.2](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.3.1...v2.3.2) (2023-07-16)


### Features

* use bignumber.js for size precision ([4449d68](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/4449d68ec8e854272da694a9f325cb8ab481b961))

## [2.3.1](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.3.0...v2.3.1) (2023-07-16)


### Performance Improvements

* remove useless check ([ed1c887](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/ed1c887a3493dc5191b41bcdb51b58df92d74a1f))

## [2.3.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.2.1...v2.3.0) (2023-05-09)


### Performance Improvements

* improve OrderSide performance by saving asks in ascending order and bids in descending order ([57b0e34](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/57b0e34a392af26fb80ed56cc141652da8c8e1b5))

## [2.2.1](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.2.0...v2.2.1) (2023-05-08)


### Bug Fixes

* check if sell FOK order can be filled ([2814b3e](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/2814b3eff4dea8fe8e4bd76107aec78f27993dad))

## [2.2.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.1.0...v2.2.0) (2023-05-06)


### Features

* add isMaker flag on response [#172](https://github.com/fasenderos/hft-limit-nodejs-order-book/issues/172) ([82d811b](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/82d811b45ce426c8179a3ca8fbf8f49205c6b0a2))

## [2.1.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.0.2...v2.1.0) (2023-03-29)


### Features

* add fill or kill time in force ([a146cfe](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/a146cfecee71d236111dafc792dbe0ac07fb841f))
* add immediate or cancel time in force ([aa671c6](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/aa671c616d08a00f4c55a55c3f8e0fe2590281e2))

## [2.0.2](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.0.1...v2.0.2) (2023-03-21)


### Bug Fixes

* incorrect size amount on partial processed order ([#156](https://github.com/fasenderos/hft-limit-nodejs-order-book/issues/156)) ([25cca3f](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/25cca3f3222c8d76a89cb1ecb28ecf43b62f6956))


### Performance Improvements

* avoid check best price ([f109feb](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/f109febdebe839a989aed59c98503dfa515382d2))
* check order side is valid ([66ad34a](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/66ad34a8681ea6e0aa3ee98de77bc0e64b20a5d7))

## [2.0.1](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v2.0.0...v2.0.1) (2022-11-20)


### Bug Fixes

* remove deprecated function ([1682ff5](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/1682ff52930a1019f3f3a22c9d43057770d997f4))

## [2.0.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v1.1.0...v2.0.0) (2022-11-20)

## [1.1.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v1.0.0...v1.1.0) (2022-08-16)


### Features

* add createOrder method and deprecated old function names ([8a12fc7](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/8a12fc73a25290bb26128bfc43882151e8690df7))

## [1.0.0](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v0.0.6...v1.0.0) (2022-08-16)


### Features

* support price and/or size updating of an order ([a0fba73](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/a0fba7342ac36d2dd03df07be5127f3fc59f9476))

## [0.0.6](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v0.0.5...v0.0.6) (2022-07-29)


### Features

* add benchmark ([6b52088](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/6b52088491fdc8ee913721bddf315bfae556ec04))


### Performance Improvements

* init benchmark ([78bc7f3](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/78bc7f3df00825d2b0a47106e1e50e0f816f7fa0))

## [0.0.5](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v0.0.4...v0.0.5) (2022-07-29)


### Features

* add code coverage ([7dc79ea](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/7dc79ea9c320c3cd8d937db4c5de1dc544aa80c3))
* add code security scanner ([2362528](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/236252859662158ca975a1824ec344315873623a))
* add codecov config ([672671d](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/672671dec8385d7c60950433b2bf08cec3fc5cd1))
* add dependabot ([1e46e08](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/1e46e089735442bb50bb7a695074ebf70ffef768))
* add dependebot auto-merge action ([4937a06](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/4937a06ceafccfccaa5746b2cbbb98a438bddd77))


### Bug Fixes

* circle ci coverage upload ([1114be2](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/1114be236e047645f3f9d8533ae58031852a9794))

## [0.0.4](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v0.0.3...v0.0.4) (2022-07-28)


### Bug Fixes

* fix update order and limit order when order already exist ([a9313cf](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/a9313cf65d6dc4da963fe22f3a5db615b957d2ff))

## [0.0.3](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v0.0.2...v0.0.3) (2022-07-28)


### Performance Improvements

* replace dbly-linked-list with denque ([f0c9b92](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/f0c9b92893f23497a4a3e338a9fe06a9e76aa117))

## [0.0.2](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/v0.0.1...v0.0.2) (2022-07-26)


### Bug Fixes

* add missing addscope script ([4c5098c](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/4c5098c86150b29ba28c6e59aac29af987791101))

## [0.0.1](https://github.com/fasenderos/hft-limit-nodejs-order-book/compare/1136a0e14392709161ff82a8937ce601e1277d03...v0.0.1) (2022-07-26)


### Features

* initial release ([1136a0e](https://github.com/fasenderos/hft-limit-nodejs-order-book/commit/1136a0e14392709161ff82a8937ce601e1277d03))
