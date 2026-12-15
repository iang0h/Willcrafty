import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 845 } });

test("split, autosave, reopen and export an encrypted local draft", async ({ page }) => {
  await page.goto((process.env.WILLCRAFTY_URL || "http://127.0.0.1:4173") + "/#create");
  const field = name => page.locator('[name="' + name + '"]');
  const step = index => page.locator('[data-step-target="' + index + '"]').click();
  const next = () => page.locator("#nextStep").click();
  await step(5);
  await expect(page.locator("#downloadText")).toBeDisabled();
  await page.locator("#overview button").first().click();
  await field("testator.fullName").fill("Test Sample");
  await field("testator.dateOfBirth").fill("1990-08-02");
  await field("testator.address").fill("Sample Road");
  await field("testator.jurisdiction").selectOption("Malaysia");
  await field("testator.region").selectOption("peninsula");
  await field("testator.route").selectOption("civil");
  await next();
  await field("executor.fullName").fill("Test Executor");
  await field("executor.relationship").fill("Friend");
  await next();
  for (let i = 0; i < 3; i++) {
    if (i) await page.locator("#addBeneficiary").click();
    await field("beneficiaries." + i + ".fullName").fill("Example " + i);
  }
  await page.locator("#divide").click();
  await expect(page.locator("#allocation")).toHaveText("100% allocated");
  await page.locator("[data-vault=save]").click();
  const passphrase = "Fictional browser test";
  const passwords = page.locator("dialog[open] input[type=password]:visible");
  for (const input of await passwords.all()) await input.fill(passphrase);
  await page.locator("#vault-auto input").check();
  await page.locator("dialog[open] [value=local]").click();
  await expect(page.getByText(/Encrypted draft saved/)).toBeVisible();
  await page.locator("dialog[open] .dialog-close").click();
  const last = field("beneficiaries.2.fullName");
  await last.fill("Changed Example");
  await expect(page.locator("[data-vault-status]")).toContainText("Autosaved");
  await page.reload();
  await page.locator(".resume").click();
  await passwords.fill(passphrase);
  await page.locator("dialog[open] [value=local]").click();
  await expect(last).toHaveValue("Changed Example", { timeout: 15000 });
  await step(5);
  await expect(page.locator("#downloadText")).toBeEnabled();
  await page.evaluate(() => { window.print = () => {}; });
  await page.locator("#downloadPdf").click();
  await expect(page.locator("#printDocument")).toContainText("Witness 2");
  const pdf = await page.pdf({preferCSSPageSize:true});
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length).toBeGreaterThanOrEqual(3);
  const download = page.waitForEvent("download");
  await page.locator("#downloadText").click();
  expect((await download).suggestedFilename()).toMatch(/\.txt$/);
});
