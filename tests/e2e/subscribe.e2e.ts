import { expect, type Page, test } from "@playwright/test";

const site = `http://127.0.0.1:${Number(process.env.STATUS_E2E_PORT ?? 4321) + 1}`;

async function openDialog(page: Page) {
  await page.goto(`${site}/v/operational/`);
  await page.getByRole("button", { name: "Get updates" }).click();
  return page.getByRole("dialog");
}

test("a visitor signs up, sees where the link went, and can change the address", async ({
  page,
}) => {
  const sent: unknown[] = [];
  await page.route("**/api/v1/subscriptions", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 202, json: {} });
  });
  const dialog = await openDialog(page);
  const email = dialog.getByLabel("Email address");
  await expect(email).toBeFocused();

  await email.fill("not-an-address");
  await dialog.getByRole("button", { name: "Send me updates" }).click();
  await expect(dialog.getByRole("alert")).toContainText("you@company.com");
  expect(sent).toEqual([]);

  await email.fill("person@example.com");
  await email.press("Enter");
  await expect(dialog.getByRole("button", { name: /^Sending/ })).toBeDisabled();
  await expect(dialog.getByRole("heading", { name: "Check your inbox" })).toBeFocused();
  await expect(dialog).toContainText("We sent a link to person@example.com.");
  expect(sent).toEqual([{ email: "person@example.com" }]);

  await dialog.getByRole("button", { name: "Use a different address" }).click();
  await expect(email).toBeFocused();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
});

test("a failed sign-up keeps the address and says what to do", async ({ page }) => {
  await page.route("**/api/v1/subscriptions", (route) => route.fulfill({ status: 503 }));
  const dialog = await openDialog(page);
  await dialog.getByLabel("Email address").fill("person@example.com");
  await dialog.getByRole("button", { name: "Send me updates" }).click();
  await expect(dialog.getByRole("alert")).toContainText("try again");
  await expect(dialog.getByLabel("Email address")).toHaveValue("person@example.com");
  await expect(dialog.getByRole("button", { name: "Send me updates" })).toBeEnabled();
});
