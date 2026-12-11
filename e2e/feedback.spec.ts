import { test, expect } from "@playwright/test";

test("feedback dialog is keyboard accessible and retains input on failure", async ({ page }) => {
  await page.route("**/api/feedback", (route) => route.fulfill({ status: 503, json: { error: "Please try again." } }));
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Open navigation menu" });
  if (await menu.isVisible()) await menu.click();
  const trigger = page.getByRole("button", { name: "Got Something? Report It Here!!" }).filter({ visible: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Name", { exact: true }).fill("Ada");
  await dialog.getByLabel("Email", { exact: true }).fill("ada@example.com");
  await dialog.getByLabel("Subject", { exact: true }).fill("Hello");
  await dialog.getByLabel("Category").selectOption({ label: "General feedback" });
  await dialog.getByLabel("Detailed message").fill("Message");
  await dialog.getByRole("button", { name: "Send feedback" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Please try again.");
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Ada");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
