import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const origin=process.env.WILLCRAFTY_URL || "http://127.0.0.1:4173";
test("private planning tools and Malaysian guidance",async({page})=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin+"/#create");
  const choose=(name,value)=>page.locator('[name="testator.'+name+'"]').selectOption(value);
  await choose("jurisdiction","Malaysia");
  await choose("region","sarawak");
  await choose("route","muslim");
  await expect(page.locator("#localRules p")).toContainText("Syariah");
  await page.locator(".workbench [data-tools]").click();
  const tool=page.locator(".toolkit");
  const press=name=>tool.getByRole("button",{name,exact:true}).click();
  await press("Estate");
  await press("Add item");
  await tool.getByLabel("Value (RM)").fill("12345");
  await expect(tool.locator(".tool-estate")).toContainText("12,345");
  await press("Letter");
  await tool.locator("textarea").fill("Private example");
  await press("Done");
  await page.locator('[data-step-target="2"]').click();
  await page.locator("#addBeneficiary").click();
  await page.locator("#pair input").press("ArrowRight");
  await page.locator("#pair button").click();
  await expect(page.locator('[name="beneficiaries.0.share"]')).toHaveValue("51");
  await page.locator('[data-step-target="5"]').click();
  await expect(page.locator("#willPreview")).not.toContainText("Private example");
  await expect(page.locator("#downloadText")).toBeDisabled();
  expect(errors).toEqual([]);
});
test("language changes and accessibility",async({page})=>{
  await page.goto(origin);
  for(const locale of ["ms","zh","en"]){
    await page.locator("#language").selectOption(locale);
    for(const width of [320,390,768,1024,1360]){
      await page.setViewportSize({width,height:840});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
  const {violations}=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa"]).analyze();
  console.log(violations.map(v=>[v.id,v.nodes.map(n=>n.target.join(" ")).slice(0,5)]));
  expect(violations.filter(v=>v.impact==="critical")).toEqual([]);
});
