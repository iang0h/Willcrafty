import test from "node:test";
import assert from "node:assert/strict";
import {translate} from "../languages.js";

test("navigation and numbered repeater labels use the selected interface language", () => {
  assert.equal(translate("  Save draft ", "ms"),"  Simpan draf ");
  assert.equal(translate("Step 3", "zh"),"步骤 3");
  assert.equal(translate("Beneficiary 12", "ms"),"Benefisiari 12");
  assert.equal(translate("Executor", "zh"),"遗嘱执行人");
});

test("English, unsupported locales and unfamiliar content pass through", () => {
  for (const lang of ["en","fr",""]) assert.equal(translate("Executor", lang),"Executor");
  assert.equal(translate("Example text", "ms"),"Example text");
});
